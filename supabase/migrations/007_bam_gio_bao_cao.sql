-- =========================================================
-- HACICO - Bấm giờ theo công việc, báo cáo cuối ngày, báo cáo thời gian
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- =========================================================

-- Giờ dự kiến cho mỗi công việc (để so sánh với giờ làm thực tế)
alter table public.tasks add column if not exists estimate_hours numeric(7,2);

-- Mỗi lần bấm Bắt đầu / Dừng trên một công việc là một dòng.
-- Ghi dữ liệu chỉ qua máy chủ của app (lấy giờ máy chủ, không nhập tay số giờ).
create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists time_entries_started_idx on public.time_entries(started_at);
create index if not exists time_entries_task_idx on public.time_entries(task_id);
-- Mỗi người chỉ có 1 lần bấm giờ đang chạy
create unique index if not exists time_entries_one_running on public.time_entries(user_id) where ended_at is null;

-- Báo cáo cuối ngày: mỗi người mỗi ngày một báo cáo
create table if not exists public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  report_date date not null,
  summary text not null default '',
  note text not null default '',
  submitted_at timestamptz not null default now(),
  unique (user_id, report_date)
);
create index if not exists daily_reports_date_idx on public.daily_reports(report_date);

-- Nhận xét của quản lý trên báo cáo ngày
create table if not exists public.daily_report_comments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.daily_reports(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

-- Phân quyền xem: nhân viên xem của mình; Giám đốc, trưởng phòng xem tất cả.
alter table public.time_entries enable row level security;
alter table public.daily_reports enable row level security;
alter table public.daily_report_comments enable row level security;
drop policy if exists r on public.time_entries;
create policy r on public.time_entries for select to authenticated using (user_id = auth.uid() or public.is_lead());
drop policy if exists r on public.daily_reports;
create policy r on public.daily_reports for select to authenticated using (user_id = auth.uid() or public.is_lead());
drop policy if exists r on public.daily_report_comments;
create policy r on public.daily_report_comments for select to authenticated
  using (public.is_lead() or exists (select 1 from public.daily_reports d where d.id = report_id and d.user_id = auth.uid()));

grant all on public.time_entries, public.daily_reports, public.daily_report_comments to anon, authenticated, service_role;
