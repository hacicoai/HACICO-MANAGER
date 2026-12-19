-- =========================================================
-- HACICO - Tự thêm / sửa / xóa loại công trình
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- =========================================================

-- Bảng danh sách loại công trình
create table if not exists public.project_kinds (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- 3 loại có sẵn (giữ nguyên mã để công trình cũ không đổi)
insert into public.project_kinds (id, name, position) values
  ('construction', 'Thiết kế – thi công', 1),
  ('maintenance',  'Bảo trì định kỳ',     2),
  ('internal',     'Việc nội bộ',         3)
on conflict (id) do nothing;

-- Bỏ giới hạn 3 loại cố định, thay bằng liên kết tới bảng mới
alter table public.projects drop constraint if exists projects_kind_check;
alter table public.projects drop constraint if exists projects_kind_fkey;
alter table public.projects add constraint projects_kind_fkey
  foreign key (kind) references public.project_kinds(id) on update cascade on delete restrict;

-- Phân quyền: ai cũng xem được, chỉ Quản trị sửa
alter table public.project_kinds enable row level security;
drop policy if exists r on public.project_kinds; create policy r on public.project_kinds for select to authenticated using (true);
drop policy if exists w on public.project_kinds; create policy w on public.project_kinds for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
grant all on public.project_kinds to anon, authenticated, service_role;
