-- =========================================================
-- HACICO - Một công việc giao được cho nhiều người phụ trách
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- Mọi người được giao đều thấy việc, sửa được việc và nhận thông báo như nhau.
-- =========================================================
alter table public.tasks add column if not exists assignee_ids uuid[] not null default '{}';
create index if not exists tasks_assignees_idx on public.tasks using gin (assignee_ids);

-- assignee_id (cột cũ) luôn là người đầu tiên trong assignee_ids.
-- Ghi vào cột nào thì cột kia tự khớp theo.
create or replace function public.sync_assignees() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if cardinality(new.assignee_ids) = 0 and new.assignee_id is not null then
      new.assignee_ids := array[new.assignee_id];
    end if;
  elsif new.assignee_ids is not distinct from old.assignee_ids and new.assignee_id is distinct from old.assignee_id then
    new.assignee_ids := case when new.assignee_id is null
      then array_remove(old.assignee_ids, old.assignee_id)
      else array[new.assignee_id] end;
  end if;
  new.assignee_id := new.assignee_ids[1];
  return new;
end $$;

-- Việc đang có: chép người phụ trách hiện tại sang danh sách mới
drop trigger if exists tasks_sync_assignees on public.tasks;
update public.tasks set assignee_ids = array[assignee_id]
where assignee_id is not null and cardinality(assignee_ids) = 0;
create trigger tasks_sync_assignees before insert or update on public.tasks
  for each row execute function public.sync_assignees();

-- Xóa tài khoản thì bỏ người đó khỏi các việc
create or replace function public.assignees_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.tasks set assignee_ids = array_remove(assignee_ids, old.id) where assignee_ids @> array[old.id];
  return old;
end $$;
drop trigger if exists assignees_cleanup on public.profiles;
create trigger assignees_cleanup before delete on public.profiles
  for each row execute function public.assignees_cleanup();

-- Quyền xem / sửa: tính cho mọi người được giao
create or replace function public.has_my_task_in(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tasks t where t.project_id = pid and (t.assignee_ids @> array[auth.uid()] or t.created_by = auth.uid()))
$$;

drop policy if exists r on public.tasks;
create policy r on public.tasks for select to authenticated using (
  coalesce(public.my_role() = 'admin', false)
  or auth.uid() = any(assignee_ids) or created_by = auth.uid()
  or (project_id is not null and public.can_view_project(project_id))
);
drop policy if exists u on public.tasks;
create policy u on public.tasks for update to authenticated
  using (public.is_lead() or auth.uid() = any(assignee_ids) or created_by = auth.uid());

notify pgrst, 'reload schema';
