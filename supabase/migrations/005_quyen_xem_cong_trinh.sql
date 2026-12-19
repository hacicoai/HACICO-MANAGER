-- =========================================================
-- HACICO - Cấp quyền xem theo từng công trình
-- Ai thấy một công trình (và mọi công việc của nó):
--   * Quản trị (Giám đốc)
--   * Người chịu trách nhiệm chính, người tạo công trình
--   * Những người được chọn ở mục "Người được xem" khi sửa công trình
-- Người khác chỉ thấy việc mình được giao hoặc mình giao (và công trình chứa việc đó).
-- Việc không thuộc công trình nào: chỉ người được giao, người giao và Quản trị thấy.
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- =========================================================

alter table public.projects add column if not exists created_by uuid references public.profiles(id) on delete set null default auth.uid();

create table if not exists public.project_viewers (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (project_id, user_id)
);
alter table public.project_viewers enable row level security;
drop policy if exists r on public.project_viewers; create policy r on public.project_viewers for select to authenticated using (true);
drop policy if exists w on public.project_viewers; create policy w on public.project_viewers for all to authenticated using (public.is_lead()) with check (public.is_lead());
grant all on public.project_viewers to anon, authenticated, service_role;

-- Được xem trọn công trình (mọi việc trong đó)
create or replace function public.can_view_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false)
    or exists (select 1 from public.projects p where p.id = pid and (p.manager_id = auth.uid() or p.created_by = auth.uid()))
    or exists (select 1 from public.project_viewers v where v.project_id = pid and v.user_id = auth.uid())
$$;
-- Có việc của mình trong công trình
create or replace function public.has_my_task_in(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tasks t where t.project_id = pid and (t.assignee_id = auth.uid() or t.created_by = auth.uid()))
$$;
grant execute on function public.can_view_project(uuid), public.has_my_task_in(uuid) to authenticated;

-- Quyền sửa công trình của lãnh đạo tách riêng (trước đây "for all" làm lãnh đạo thấy mọi công trình)
drop policy if exists w on public.projects;
drop policy if exists wi on public.projects; create policy wi on public.projects for insert to authenticated with check (public.is_lead());
drop policy if exists wu on public.projects; create policy wu on public.projects for update to authenticated using (public.is_lead()) with check (public.is_lead());
drop policy if exists wd on public.projects; create policy wd on public.projects for delete to authenticated using (public.is_lead());

drop policy if exists r on public.projects;
create policy r on public.projects for select to authenticated
  using (manager_id = auth.uid() or created_by = auth.uid() or public.can_view_project(id) or public.has_my_task_in(id));

drop policy if exists r on public.tasks;
create policy r on public.tasks for select to authenticated using (
  coalesce(public.my_role() = 'admin', false)
  or assignee_id = auth.uid() or created_by = auth.uid()
  or (project_id is not null and public.can_view_project(project_id))
);

drop policy if exists r on public.task_comments;
create policy r on public.task_comments for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
drop policy if exists r on public.task_files;
create policy r on public.task_files for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
