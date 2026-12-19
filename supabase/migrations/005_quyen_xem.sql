-- =========================================================
-- HACICO - Cấp quyền xem công việc / công trình theo chức vụ
-- Quản trị chọn trong tab Quản trị > "Quyền xem". Quản trị luôn thấy tất cả.
--   all  = Tất cả công việc
--   dept = Việc trong phòng ban mình (+ việc mình được giao / mình giao)
--   own  = Chỉ việc mình được giao hoặc mình giao
-- Ban đầu: Trưởng phòng xem Tất cả, Nhân viên chỉ xem việc mình (giống trang Công trình hiện nay).
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- =========================================================

create table if not exists public.view_scopes (
  role text primary key check (role in ('manager','staff')),
  task_scope text not null default 'all' check (task_scope in ('all','dept','own'))
);
insert into public.view_scopes (role, task_scope) values ('manager','all'), ('staff','own')
on conflict (role) do nothing;

alter table public.view_scopes enable row level security;
drop policy if exists r on public.view_scopes; create policy r on public.view_scopes for select to authenticated using (true);
drop policy if exists w on public.view_scopes; create policy w on public.view_scopes for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
grant all on public.view_scopes to anon, authenticated, service_role;

-- Phạm vi xem của người đang đăng nhập
create or replace function public.my_scope() returns text
language sql stable security definer set search_path = public as $$
  select case when public.my_role() = 'admin' then 'all'
    else coalesce((select task_scope from public.view_scopes where role = public.my_role()), 'all') end
$$;
create or replace function public.my_dept() returns uuid
language sql stable security definer set search_path = public as $$
  select department_id from public.profiles where id = auth.uid()
$$;
create or replace function public.dept_of(uid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select department_id from public.profiles where id = uid
$$;
grant execute on function public.my_scope(), public.my_dept(), public.dept_of(uuid) to authenticated;

-- Công việc: xem theo phạm vi
drop policy if exists r on public.tasks;
create policy r on public.tasks for select to authenticated using (
  public.my_scope() = 'all'
  or assignee_id = auth.uid() or created_by = auth.uid()
  or (public.my_scope() = 'dept' and public.my_dept() is not null
      and (department_id = public.my_dept() or public.dept_of(assignee_id) = public.my_dept()))
);

-- Bình luận, tệp đính kèm: chỉ thấy khi thấy được công việc đó
drop policy if exists r on public.task_comments;
create policy r on public.task_comments for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
drop policy if exists r on public.task_files;
create policy r on public.task_files for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
