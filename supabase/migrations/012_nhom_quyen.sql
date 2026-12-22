-- =========================================================
-- HACICO - Phân quyền theo nhóm
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- Cần chạy các SQL 002 đến 011 trước. Thiếu file nào sẽ báo tên file đó và không thay đổi gì.
-- (Nếu sau này chạy lại một file cũ thì chạy lại file này sau cùng.)
--
-- Quản trị luôn có mọi quyền. Người khác có quyền của chức vụ (Trưởng phòng / Nhân viên)
-- cộng với quyền của các nhóm mình tham gia. Chạy xong, quyền của mọi người vẫn như cũ
-- cho tới khi Quản trị thay đổi trong tab Quản trị > Phân quyền.
-- =========================================================
do $$
declare thieu text;
begin
  select string_agg(v.f, ', ' order by v.f) into thieu from (values
    ('002_nhieu_quy_trinh', 'public.workflows'), ('003_cham_cong', 'public.attendance'),
    ('004_loai_cong_trinh', 'public.project_kinds'), ('005_quyen_xem_cong_trinh', 'public.project_viewers'),
    ('007_bam_gio_bao_cao', 'public.daily_reports'), ('010_nhom_viec', 'public.task_groups'),
    ('011_bang_thong_bao', 'public.announcements')
  ) as v(f, t) where to_regclass(v.t) is null;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tasks' and column_name = 'assignee_ids') then
    thieu := concat_ws(', ', thieu, '009_nhieu_nguoi_phu_trach');
  end if;
  if thieu is not null then
    raise exception 'Chưa chạy các file SQL: %. Hãy chạy các file đó trước rồi chạy lại file 012 này.', thieu;
  end if;
end $$;

-- role khác null: quyền mặc định của một chức vụ (không xóa được). role null: nhóm tự lập.
create table if not exists public.permission_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  role text unique check (role in ('manager', 'staff')),
  perms text[] not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists public.permission_group_members (
  group_id uuid not null references public.permission_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (group_id, user_id)
);
create index if not exists permission_group_members_user_idx on public.permission_group_members(user_id);

-- Quyền ban đầu đúng như app đang chạy
insert into public.permission_groups (name, role, perms) values
  ('Trưởng phòng', 'manager', '{project.manage,task.manage,notice.post,attendance.view,time.view}'),
  ('Nhân viên', 'staff', '{}')
on conflict (role) do nothing;

-- Các quyền của người đang đăng nhập (Quản trị không cần liệt kê, xem has_perm)
create or replace function public.my_perms() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct x), '{}')
  from public.profiles p
  join public.permission_groups g on g.role = p.role
    or exists (select 1 from public.permission_group_members m where m.group_id = g.id and m.user_id = p.id)
  cross join unnest(g.perms) x
  where p.id = auth.uid() and p.active
$$;
create or replace function public.has_perm(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false) or perm = any(public.my_perms())
$$;
grant execute on function public.my_perms(), public.has_perm(text) to authenticated;

-- Chỉ Quản trị xem và sửa nhóm quyền
alter table public.permission_groups enable row level security;
alter table public.permission_group_members enable row level security;
drop policy if exists r on public.permission_groups;
create policy r on public.permission_groups for select to authenticated using (public.my_role() = 'admin');
drop policy if exists i on public.permission_groups;
create policy i on public.permission_groups for insert to authenticated with check (public.my_role() = 'admin' and role is null);
drop policy if exists u on public.permission_groups;
create policy u on public.permission_groups for update to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
drop policy if exists d on public.permission_groups;
create policy d on public.permission_groups for delete to authenticated using (public.my_role() = 'admin' and role is null);
drop policy if exists w on public.permission_group_members;
create policy w on public.permission_group_members for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
grant all on public.permission_groups, public.permission_group_members to anon, authenticated, service_role;

-- ---------- Các quy tắc cũ chuyển sang dùng nhóm quyền ----------
-- "(select ...)" để máy chủ chỉ tính quyền một lần cho cả danh sách

-- Danh mục: phòng ban, quy trình, loại dự án
drop policy if exists w on public.departments;
create policy w on public.departments for all to authenticated using ((select public.has_perm('catalog.manage'))) with check ((select public.has_perm('catalog.manage')));
drop policy if exists w on public.workflows;
create policy w on public.workflows for all to authenticated using ((select public.has_perm('catalog.manage'))) with check ((select public.has_perm('catalog.manage')));
drop policy if exists w on public.stages;
create policy w on public.stages for all to authenticated using ((select public.has_perm('catalog.manage'))) with check ((select public.has_perm('catalog.manage')));
drop policy if exists w on public.project_kinds;
create policy w on public.project_kinds for all to authenticated using ((select public.has_perm('catalog.manage'))) with check ((select public.has_perm('catalog.manage')));

-- Dự án
create or replace function public.can_view_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_perm('project.view_all')
    or exists (select 1 from public.projects p where p.id = pid and (p.manager_id = auth.uid() or p.created_by = auth.uid()))
    or exists (select 1 from public.project_viewers v where v.project_id = pid and v.user_id = auth.uid())
$$;
drop policy if exists r on public.projects;
create policy r on public.projects for select to authenticated using (
  (select public.has_perm('project.view_all'))
  or manager_id = auth.uid() or created_by = auth.uid() or public.can_view_project(id) or public.has_my_task_in(id)
);
drop policy if exists wi on public.projects;
create policy wi on public.projects for insert to authenticated with check ((select public.has_perm('project.manage')));
drop policy if exists wu on public.projects;
create policy wu on public.projects for update to authenticated using ((select public.has_perm('project.manage'))) with check ((select public.has_perm('project.manage')));
drop policy if exists wd on public.projects;
create policy wd on public.projects for delete to authenticated using ((select public.has_perm('project.manage')));
drop policy if exists w on public.project_viewers;
create policy w on public.project_viewers for all to authenticated using ((select public.has_perm('project.manage'))) with check ((select public.has_perm('project.manage')));

-- Công việc, trao đổi, tệp, nhóm việc
drop policy if exists r on public.tasks;
create policy r on public.tasks for select to authenticated using (
  (select public.has_perm('project.view_all'))
  or auth.uid() = any(assignee_ids) or created_by = auth.uid()
  or (project_id is not null and public.can_view_project(project_id))
);
drop policy if exists u on public.tasks;
create policy u on public.tasks for update to authenticated
  using ((select public.has_perm('task.manage')) or auth.uid() = any(assignee_ids) or created_by = auth.uid());
drop policy if exists d on public.tasks;
create policy d on public.tasks for delete to authenticated
  using ((select public.has_perm('task.manage')) or created_by = auth.uid());
drop policy if exists d on public.task_comments;
create policy d on public.task_comments for delete to authenticated using (author_id = auth.uid() or (select public.has_perm('task.manage')));
drop policy if exists d on public.task_files;
create policy d on public.task_files for delete to authenticated using (uploaded_by = auth.uid() or (select public.has_perm('task.manage')));
create or replace function public.can_manage_groups(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (public.has_perm('task.manage') and (public.can_view_project(pid) or public.has_my_task_in(pid)))
    or exists (select 1 from public.projects p where p.id = pid and p.manager_id = auth.uid())
$$;

-- Chấm công
drop policy if exists r on public.attendance;
create policy r on public.attendance for select to authenticated using (user_id = auth.uid() or (select public.has_perm('attendance.view')));
drop policy if exists w on public.attendance_settings;
create policy w on public.attendance_settings for all to authenticated using ((select public.has_perm('attendance.edit'))) with check ((select public.has_perm('attendance.edit')));

-- Giờ làm, báo cáo ngày
drop policy if exists r on public.time_entries;
create policy r on public.time_entries for select to authenticated using (user_id = auth.uid() or (select public.has_perm('time.view')));
drop policy if exists r on public.daily_reports;
create policy r on public.daily_reports for select to authenticated using (user_id = auth.uid() or (select public.has_perm('time.view')));
drop policy if exists r on public.daily_report_comments;
create policy r on public.daily_report_comments for select to authenticated
  using ((select public.has_perm('time.view')) or exists (select 1 from public.daily_reports d where d.id = report_id and d.user_id = auth.uid()));

-- Bảng thông báo: người có quyền đăng sửa được bài và nhóm nhận do mình lập, Quản trị sửa được tất cả
drop policy if exists r on public.notice_groups;
create policy r on public.notice_groups for select to authenticated using ((select public.has_perm('notice.post')) or auth.uid() = any(member_ids));
drop policy if exists i on public.notice_groups;
create policy i on public.notice_groups for insert to authenticated with check ((select public.has_perm('notice.post')) and created_by = auth.uid());
drop policy if exists u on public.notice_groups;
create policy u on public.notice_groups for update to authenticated
  using (public.my_role() = 'admin' or ((select public.has_perm('notice.post')) and created_by = auth.uid()))
  with check (public.my_role() = 'admin' or ((select public.has_perm('notice.post')) and created_by = auth.uid()));
drop policy if exists d on public.notice_groups;
create policy d on public.notice_groups for delete to authenticated
  using (public.my_role() = 'admin' or ((select public.has_perm('notice.post')) and created_by = auth.uid()));
drop policy if exists i on public.announcements;
create policy i on public.announcements for insert to authenticated with check ((select public.has_perm('notice.post')) and author_id = auth.uid());
drop policy if exists u on public.announcements;
create policy u on public.announcements for update to authenticated
  using (public.my_role() = 'admin' or ((select public.has_perm('notice.post')) and author_id = auth.uid()))
  with check (public.my_role() = 'admin' or ((select public.has_perm('notice.post')) and author_id = auth.uid()));
drop policy if exists d on public.announcements;
create policy d on public.announcements for delete to authenticated
  using (public.my_role() = 'admin' or ((select public.has_perm('notice.post')) and author_id = auth.uid()));

notify pgrst, 'reload schema';
