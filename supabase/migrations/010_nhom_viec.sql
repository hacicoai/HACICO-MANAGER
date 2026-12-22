-- =========================================================
-- HACICO - Nhóm công việc trong công trình, dạng cây (nhóm trong nhóm)
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- =========================================================
create table if not exists public.task_groups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_id uuid references public.task_groups(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  position int not null default 0,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists task_groups_project_idx on public.task_groups(project_id);
create index if not exists task_groups_parent_idx on public.task_groups(parent_id);

alter table public.tasks add column if not exists group_id uuid references public.task_groups(id) on delete set null;
create index if not exists tasks_group_idx on public.tasks(group_id);

-- Nhóm cha phải cùng công trình và không được nằm bên trong chính nhóm này
create or replace function public.task_groups_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.project_id <> old.project_id then
    raise exception 'Không chuyển nhóm sang công trình khác được.';
  end if;
  if new.parent_id is null then return new; end if;
  -- lần lượt từng thay đổi trong một công trình, tránh hai người chuyển nhóm vào nhau cùng lúc
  perform pg_advisory_xact_lock(hashtext(new.project_id::text));
  if not exists (select 1 from task_groups where id = new.parent_id and project_id = new.project_id) then
    raise exception 'Nhóm cha không thuộc công trình này.';
  end if;
  if exists (
    with recursive up as (
      select id, parent_id from task_groups where id = new.parent_id
      union
      select g.id, g.parent_id from task_groups g join up on g.id = up.parent_id
    ) select 1 from up where id = new.id
  ) then
    raise exception 'Không chuyển nhóm vào bên trong chính nó được.';
  end if;
  return new;
end $$;
drop trigger if exists task_groups_check on public.task_groups;
create trigger task_groups_check before insert or update of parent_id, project_id on public.task_groups
  for each row execute function public.task_groups_check();

-- Việc đổi sang công trình khác thì tự ra khỏi nhóm cũ
create or replace function public.tasks_group_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.group_id is not null and not exists (
    select 1 from task_groups where id = new.group_id and project_id = new.project_id
  ) then
    new.group_id := null;
  end if;
  return new;
end $$;
drop trigger if exists tasks_group_check on public.tasks;
create trigger tasks_group_check before insert or update of group_id, project_id on public.tasks
  for each row execute function public.tasks_group_check();

-- Ai tạo / sửa / xóa nhóm: Quản trị, trưởng phòng thấy công trình, và người phụ trách công trình
create or replace function public.can_manage_groups(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (public.is_lead() and (public.can_view_project(pid) or public.has_my_task_in(pid)))
    or exists (select 1 from public.projects p where p.id = pid and p.manager_id = auth.uid())
$$;

-- Xóa nhóm: việc và nhóm con bên trong chuyển lên nhóm cha, không mất việc nào
create or replace function public.delete_task_group(gid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g public.task_groups;
begin
  select * into g from task_groups where id = gid;
  if not found then return; end if;
  if not public.can_manage_groups(g.project_id) then
    raise exception 'Bạn không có quyền xóa nhóm này.';
  end if;
  update task_groups set parent_id = g.parent_id, position = g.position where parent_id = gid;
  update tasks set group_id = g.parent_id where group_id = gid;
  delete from task_groups where id = gid;
end $$;
grant execute on function public.can_manage_groups(uuid), public.delete_task_group(uuid) to authenticated;

-- Xem được công trình thì xem được các nhóm của công trình đó
alter table public.task_groups enable row level security;
drop policy if exists r on public.task_groups;
create policy r on public.task_groups for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
drop policy if exists wi on public.task_groups;
create policy wi on public.task_groups for insert to authenticated with check (public.can_manage_groups(project_id));
drop policy if exists wu on public.task_groups;
create policy wu on public.task_groups for update to authenticated
  using (public.can_manage_groups(project_id)) with check (public.can_manage_groups(project_id));
grant all on public.task_groups to anon, authenticated, service_role;
notify pgrst, 'reload schema';
