-- =========================================================
-- HACICO - Chấm công
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- =========================================================

-- Mỗi người, mỗi ngày một dòng: giờ vào ca, giờ ra ca và vị trí lúc bấm
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null,
  check_in timestamptz,
  check_out timestamptz,
  in_lat double precision,
  in_lng double precision,
  in_acc double precision,
  out_lat double precision,
  out_lng double precision,
  out_acc double precision,
  project_id uuid references public.projects(id) on delete set null,
  note text not null default '',
  edited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, work_date)
);
create index if not exists attendance_date_idx on public.attendance(work_date);

-- Giờ làm việc của công ty (một dòng duy nhất, sửa trong trang Chấm công)
create table if not exists public.attendance_settings (
  id int primary key default 1 check (id = 1),
  work_start time not null default '08:00',
  work_end time not null default '17:00',
  lunch_minutes int not null default 60,
  grace_minutes int not null default 10,
  work_days text not null default '1,2,3,4,5,6' -- 1 = Thứ 2 ... 6 = Thứ 7, 7 = Chủ nhật
);
insert into public.attendance_settings (id) values (1) on conflict (id) do nothing;

-- Phân quyền: nhân viên xem chấm công của mình; Giám đốc, trưởng phòng xem tất cả.
-- Ghi dữ liệu chỉ qua máy chủ của app (lấy giờ máy chủ, không sửa được giờ trên điện thoại).
alter table public.attendance enable row level security;
alter table public.attendance_settings enable row level security;
drop policy if exists r on public.attendance;
create policy r on public.attendance for select to authenticated using (user_id = auth.uid() or public.is_lead());
drop policy if exists r on public.attendance_settings;
create policy r on public.attendance_settings for select to authenticated using (true);
drop policy if exists w on public.attendance_settings;
create policy w on public.attendance_settings for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

grant all on public.attendance, public.attendance_settings to anon, authenticated, service_role;
