-- =========================================================
-- HACICO - Việc lặp lại hằng ngày, hằng tuần, hằng tháng
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu. Nếu chạy lại file 016 thì chạy lại file này.
-- Cần chạy SQL 016 trước. Thiếu thì sẽ báo và không thay đổi gì.
-- =========================================================
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'tasks' and column_name = 'reassigned_to') then
    raise exception 'Chưa chạy file SQL 016_quy_trinh_giao_viec. Hãy chạy file đó trước rồi chạy lại file 018 này.';
  end if;
end $$;

alter table public.tasks add column if not exists repeat_every text;
alter table public.tasks drop constraint if exists tasks_repeat_every_check;
alter table public.tasks add constraint tasks_repeat_every_check check (repeat_every in ('day', 'week', 'month'));

-- Giống hàm trong file 016, thêm repeat_every vào phần nội dung phiếu mà người nhận không tự sửa được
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
      new.start_date, new.due_date, new.priority, new.repeat_monthly, new.repeat_every, new.estimate_hours)
    is distinct from (old.title, old.description, old.project_id, old.department_id,
      old.start_date, old.due_date, old.priority, old.repeat_monthly, old.repeat_every, old.estimate_hours) then
    raise exception 'Chỉ người giao việc hoặc quản lý mới sửa được phiếu giao việc ở bước này.' using errcode = '42501';
  end if;
  return new;
end $$;

-- Các việc đang lặp hằng tháng giữ nguyên.
-- Tắt tạm trigger để không đổi ngày cập nhật của các việc cũ.
alter table public.tasks disable trigger user;
update public.tasks set repeat_every = 'month' where repeat_monthly and repeat_every is null;
alter table public.tasks enable trigger user;
notify pgrst, 'reload schema';
