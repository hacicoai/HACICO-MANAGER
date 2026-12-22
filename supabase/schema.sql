-- =========================================================
-- HACICO - Phần mềm quản lý công việc
-- Chạy toàn bộ file này một lần trong Supabase > SQL Editor
-- =========================================================

-- ---------- Bảng ----------
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.workflows (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.stages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  position int not null default 0,
  workflow_id uuid references public.workflows(id) on delete cascade
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  job_title text not null default '',
  phone text not null default '',
  department_id uuid references public.departments(id) on delete set null,
  role text not null default 'staff' check (role in ('admin','manager','staff')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  client text not null default '',
  address text not null default '',
  kind text not null default 'construction' check (kind in ('construction','maintenance','internal')),
  workflow_id uuid references public.workflows(id) on delete set null,
  stage_id uuid references public.stages(id) on delete set null,
  manager_id uuid references public.profiles(id) on delete set null,
  end_date date,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  project_id uuid references public.projects(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  assignee_id uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  due_date date,
  priority text not null default 'normal' check (priority in ('high','normal','low')),
  status text not null default 'todo' check (status in ('todo','doing','review','done')),
  progress int not null default 0 check (progress between 0 and 100),
  repeat_monthly boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tasks_assignee_idx on public.tasks(assignee_id);
create index if not exists tasks_project_idx on public.tasks(project_id);
create index if not exists tasks_due_idx on public.tasks(due_date);

create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.task_files (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  uploaded_by uuid references public.profiles(id) on delete set null,
  path text not null,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, created_at desc);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- ---------- Quyền truy cập (dự án Supabase mới không tự cấp) ----------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

-- ---------- Hàm tiện ích ----------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_lead() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','manager'), false)
$$;

-- Tạo hồ sơ khi có tài khoản mới. Tài khoản đầu tiên là quản trị.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    case when exists (select 1 from public.profiles) then 'staff' else 'admin' end
  );
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_task() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if new.status = 'done' and (old.status is distinct from 'done') then
    new.completed_at := now(); new.progress := 100;
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end $$;
drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch before update on public.tasks
  for each row execute function public.touch_task();

-- ---------- Phân quyền (RLS) ----------
alter table public.departments enable row level security;
alter table public.workflows enable row level security;
alter table public.stages enable row level security;
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_files enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

-- Mọi nhân viên đã đăng nhập đều xem được dữ liệu chung của công ty
drop policy if exists r on public.departments;    create policy r on public.departments    for select to authenticated using (true);
drop policy if exists r on public.workflows;      create policy r on public.workflows      for select to authenticated using (true);
drop policy if exists r on public.stages;         create policy r on public.stages         for select to authenticated using (true);
drop policy if exists r on public.profiles;       create policy r on public.profiles       for select to authenticated using (true);
drop policy if exists r on public.projects;       create policy r on public.projects       for select to authenticated using (true);
drop policy if exists r on public.tasks;          create policy r on public.tasks          for select to authenticated using (true);
drop policy if exists r on public.task_comments;  create policy r on public.task_comments  for select to authenticated using (true);
drop policy if exists r on public.task_files;     create policy r on public.task_files     for select to authenticated using (true);

-- Chỉ quản trị sửa phòng ban, quy trình
drop policy if exists w on public.departments; create policy w on public.departments for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
drop policy if exists w on public.workflows;   create policy w on public.workflows   for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
drop policy if exists w on public.stages;      create policy w on public.stages      for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
-- Hồ sơ: quản trị sửa tất cả (đổi vai trò, phòng ban); mỗi người tự sửa tên, SĐT qua server
drop policy if exists w on public.profiles;    create policy w on public.profiles    for update to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
-- Công trình: giám đốc / trưởng phòng
drop policy if exists w on public.projects;    create policy w on public.projects    for all to authenticated using (public.is_lead()) with check (public.is_lead());

-- Công việc: ai cũng giao được việc; người phụ trách, người giao và lãnh đạo được sửa
drop policy if exists i on public.tasks; create policy i on public.tasks for insert to authenticated with check (created_by = auth.uid());
drop policy if exists u on public.tasks; create policy u on public.tasks for update to authenticated
  using (public.is_lead() or assignee_id = auth.uid() or created_by = auth.uid());
drop policy if exists d on public.tasks; create policy d on public.tasks for delete to authenticated
  using (public.is_lead() or created_by = auth.uid());

drop policy if exists i on public.task_comments; create policy i on public.task_comments for insert to authenticated with check (author_id = auth.uid());
drop policy if exists d on public.task_comments; create policy d on public.task_comments for delete to authenticated using (author_id = auth.uid() or public.is_lead());
drop policy if exists i on public.task_files; create policy i on public.task_files for insert to authenticated with check (uploaded_by = auth.uid());
drop policy if exists d on public.task_files; create policy d on public.task_files for delete to authenticated using (uploaded_by = auth.uid() or public.is_lead());

-- Thông báo, đăng ký nhận thông báo: chỉ của chính mình
drop policy if exists own on public.notifications; create policy own on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists upd on public.notifications; create policy upd on public.notifications for update to authenticated using (user_id = auth.uid());
drop policy if exists own on public.push_subscriptions; create policy own on public.push_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Thông báo hiện ngay trong app
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when others then null; end $$;

-- ---------- Kho ảnh / tài liệu ----------
insert into storage.buckets (id, name, public) values ('task-files', 'task-files', false)
on conflict (id) do nothing;
drop policy if exists "task files read" on storage.objects;
create policy "task files read" on storage.objects for select to authenticated using (bucket_id = 'task-files');
drop policy if exists "task files write" on storage.objects;
create policy "task files write" on storage.objects for insert to authenticated with check (bucket_id = 'task-files');

-- ---------- Dữ liệu ban đầu (mô hình PCCC kết hợp) ----------
insert into public.departments (name, position) values
  ('Ban Giám đốc', 1), ('Phòng Kinh doanh – Dự toán', 2), ('Phòng Thiết kế – Hồ sơ', 3),
  ('Phòng Thi công', 4), ('Phòng Vật tư – Kho', 5), ('Phòng Kế toán – Hành chính', 6)
on conflict (name) do nothing;

insert into public.workflows (name, position)
select 'Quy trình thiết kế – thi công', 1
where not exists (select 1 from public.workflows);

insert into public.stages (name, position, workflow_id)
select v.name, v.pos, (select id from public.workflows order by position, created_at limit 1) from (values
  ('Khảo sát',1), ('Báo giá – Hợp đồng',2), ('Thiết kế',3), ('Thẩm duyệt PCCC',4), ('Mua vật tư',5),
  ('Thi công',6), ('Chạy thử',7), ('Nghiệm thu PCCC',8), ('Bàn giao – Quyết toán',9), ('Bảo trì',10)
) as v(name, pos)
where not exists (select 1 from public.stages);
-- Thêm quy trình khác: xem supabase/migrations/002_nhieu_quy_trinh.sql
-- Chấm công: xem supabase/migrations/003_cham_cong.sql
-- Bấm giờ, báo cáo ngày: xem supabase/migrations/007_bam_gio_bao_cao.sql
-- Nhóm việc dạng cây: xem supabase/migrations/010_nhom_viec.sql
-- Bảng thông báo: xem supabase/migrations/011_bang_thong_bao.sql
-- Phân quyền theo nhóm: xem supabase/migrations/012_nhom_quyen.sql

grant all on all functions in schema public to anon, authenticated, service_role;
