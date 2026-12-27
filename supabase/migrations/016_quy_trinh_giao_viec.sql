-- =========================================================
-- HACICO - Quy trình giao việc:
-- Giao việc → Nhận việc → Đang làm → Chờ duyệt → Hoàn thành, có nhánh Điều chỉnh
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- Cần chạy SQL 012 trước. Thiếu thì sẽ báo và không thay đổi gì.
-- =========================================================
do $$
begin
  if to_regclass('public.permission_groups') is null then
    raise exception 'Chưa chạy file SQL 012_nhom_quyen. Hãy chạy file đó trước rồi chạy lại file 016 này.';
  end if;
end $$;

-- Thêm hai trạng thái: accepted (Đã nhận), adjust (Điều chỉnh)
alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks add constraint tasks_status_check
  check (status in ('todo', 'accepted', 'adjust', 'doing', 'review', 'done'));
-- Nội dung người nhận đã điều chỉnh, hoặc lý do trả lại gần nhất
alter table public.tasks add column if not exists status_note text not null default '';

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
    or (approver and (new.status in ('todo', 'doing', 'review') or (new.status = 'done' and old.status = 'review')))
    -- giao lại cho chính mình thì không cần bước nhận
    or (approver and new.status = 'accepted' and new.assignee_ids = array[new.created_by])
  ) then
    raise exception 'Bạn không chuyển được việc sang bước này.' using errcode = '42501';
  end if;

  if not approver and (new.assignee_id, new.assignee_ids, new.created_by) is distinct from (old.assignee_id, old.assignee_ids, old.created_by) then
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

notify pgrst, 'reload schema';
