-- =========================================================
-- HACICO - Quy trình giao việc:
-- Giao việc → Nhận việc → Đang làm → Chờ duyệt → Hoàn thành, có nhánh Điều chỉnh,
-- kết quả Không hoàn thành, và chấm điểm kèm ghi chú (chỉ Quản trị và trưởng phòng thấy)
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu. Đã chạy bản cũ của file này thì chạy lại bản này.
-- Cần chạy SQL 012 trước. Thiếu thì sẽ báo và không thay đổi gì.
-- =========================================================
do $$
begin
  if to_regclass('public.permission_groups') is null then
    raise exception 'Chưa chạy file SQL 012_nhom_quyen. Hãy chạy file đó trước rồi chạy lại file 016 này.';
  end if;
end $$;

-- Thêm trạng thái: accepted (Đã nhận), adjust (Điều chỉnh), failed (Không hoàn thành)
alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks add constraint tasks_status_check
  check (status in ('todo', 'accepted', 'adjust', 'doing', 'review', 'done', 'failed'));
-- Nội dung người nhận đã điều chỉnh, hoặc lý do trả lại gần nhất
alter table public.tasks add column if not exists status_note text not null default '';
-- Việc không hoàn thành đã giao cho người khác: trỏ tới việc mới
alter table public.tasks add column if not exists reassigned_to uuid references public.tasks(id) on delete set null;
create index if not exists tasks_reassigned_idx on public.tasks (reassigned_to) where reassigned_to is not null;

-- Ai được chuyển bước nào (khớp với lib/flow.ts trong app).
-- Người duyệt: Quản trị, người giao, hoặc người có quyền sửa việc mà không tự làm việc đó.
create or replace function public.check_task_flow() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  doer boolean;
  approver boolean;
begin
  if uid is null then return new; end if; -- máy chủ app tự chạy (bấm giờ, xóa tài khoản...)
  doer := uid = any(old.assignee_ids);
  approver := coalesce(public.my_role() = 'admin', false) or old.created_by is not distinct from uid
    or (public.has_perm('task.manage') and not doer);

  if new.status is distinct from old.status and not (
    (doer and (old.status, new.status) in (
      ('todo', 'accepted'), ('todo', 'adjust'), ('todo', 'doing'),
      ('accepted', 'adjust'), ('accepted', 'doing'), ('doing', 'review')))
    or (approver and (new.status in ('todo', 'doing', 'review') or (new.status = 'done' and old.status = 'review')
      or (new.status = 'failed' and old.status in ('doing', 'review'))))
    -- giao lại cho chính mình thì không cần bước nhận
    or (approver and new.status = 'accepted' and new.assignee_ids = array[new.created_by])
  ) then
    raise exception 'Bạn không chuyển được việc sang bước này.' using errcode = '42501';
  end if;

  if not approver and (new.assignee_id, new.assignee_ids, new.created_by, new.reassigned_to)
    is distinct from (old.assignee_id, old.assignee_ids, old.created_by, old.reassigned_to) then
    raise exception 'Chỉ người giao việc hoặc quản lý mới đổi được người phụ trách.' using errcode = '42501';
  end if;
  -- Người nhận chỉ sửa được nội dung phiếu cùng lúc với việc chuyển sang Điều chỉnh
  if not approver and not (new.status = 'adjust' and old.status in ('todo', 'accepted')) and (new.title, new.description, new.project_id, new.department_id,
      new.start_date, new.due_date, new.priority, new.repeat_monthly, new.estimate_hours)
    is distinct from (old.title, old.description, old.project_id, old.department_id,
      old.start_date, old.due_date, old.priority, old.repeat_monthly, old.estimate_hours) then
    raise exception 'Chỉ người giao việc hoặc quản lý mới sửa được phiếu giao việc ở bước này.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists tasks_flow on public.tasks;
create trigger tasks_flow before update on public.tasks
  for each row execute function public.check_task_flow();

-- Ngày đóng việc: tính cả khi Không hoàn thành (tiến độ giữ nguyên, không thành 100%)
create or replace function public.touch_task() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if new.status in ('done', 'failed') then
    if old.status is distinct from new.status then new.completed_at := now(); end if;
    if new.status = 'done' and old.status is distinct from 'done' then new.progress := 100; end if;
  else
    new.completed_at := null;
  end if;
  return new;
end $$;

-- Chấm điểm thang 10 và ghi chú: để ở bảng riêng vì nhân viên không được xem
create table if not exists public.task_scores (
  task_id uuid primary key references public.tasks(id) on delete cascade,
  score numeric(3,1) check (score between 0 and 10),
  note text not null default '',
  scored_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
-- Ai xem và chấm được: Quản trị; trưởng phòng với việc của phòng mình (việc ghi phòng đó, hoặc có người
-- phụ trách thuộc phòng đó), trừ việc chính trưởng phòng đó làm. Khớp với canScore trong lib/flow.ts.
create or replace function public.can_score(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles me
    where me.id = auth.uid() and me.active and (
      me.role = 'admin'
      or (me.role = 'manager' and me.department_id is not null and exists (
        select 1 from public.tasks t
        where t.id = tid and not (me.id = any(t.assignee_ids)) and (
          t.department_id = me.department_id
          or exists (select 1 from public.profiles p where p.id = any(t.assignee_ids) and p.department_id = me.department_id)
        )
      ))
    )
  )
$$;
grant execute on function public.can_score(uuid) to authenticated;
alter table public.task_scores enable row level security;
drop policy if exists w on public.task_scores;
create policy w on public.task_scores for all to authenticated
  using (public.can_score(task_id)) with check (public.can_score(task_id) and scored_by = auth.uid());
revoke all on public.task_scores from anon;
grant all on public.task_scores to authenticated, service_role;

notify pgrst, 'reload schema';
