-- =========================================================
-- HACICO - Ghim công trình / công việc và xếp thứ tự ưu tiên
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- Mỗi người có danh sách ghim riêng của mình, dùng chung trên máy tính và điện thoại.
-- =========================================================
create table if not exists public.pins (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('project', 'task')),
  item_id uuid not null,
  position int not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);

-- Xóa công trình / công việc thì bỏ ghim luôn
create or replace function public.pins_cleanup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.pins where item_id = old.id and kind = tg_argv[0];
  return old;
end $$;
drop trigger if exists pins_cleanup on public.projects;
create trigger pins_cleanup after delete on public.projects for each row execute function public.pins_cleanup('project');
drop trigger if exists pins_cleanup on public.tasks;
create trigger pins_cleanup after delete on public.tasks for each row execute function public.pins_cleanup('task');

-- Mỗi người chỉ xem và sửa ghim của chính mình
alter table public.pins enable row level security;
drop policy if exists own on public.pins;
create policy own on public.pins for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant all on public.pins to anon, authenticated, service_role;
