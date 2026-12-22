-- =========================================================
-- HACICO - Bảng thông báo: chung, theo phòng ban, theo nhóm, từng người
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- Quản trị và trưởng phòng đăng thông báo; nhân viên chỉ thấy thông báo gửi cho mình.
-- =========================================================

-- Nhóm người nhận do công ty tự lập (VD: Đội thi công 1, Ban an toàn)
create table if not exists public.notice_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  member_ids uuid[] not null default '{}',
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

-- Một thông báo gửi được cùng lúc cho nhiều phòng ban, nhóm và từng người
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  body text not null default '',
  to_all boolean not null default false,
  department_ids uuid[] not null default '{}',
  group_ids uuid[] not null default '{}',
  user_ids uuid[] not null default '{}',
  author_id uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index if not exists announcements_created_idx on public.announcements(created_at desc);

create table if not exists public.announcement_reads (
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

-- Bấm vào thông báo ở chuông thì mở đúng trang
alter table public.notifications add column if not exists url text;

-- Thông báo này có gửi cho người đang đăng nhập không
create or replace function public.notice_for_me(to_all boolean, departments uuid[], groups uuid[], users uuid[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.active and (
      $1 or p.id = any($4) or p.department_id = any($2)
      or exists (select 1 from public.notice_groups g where g.id = any($3) and p.id = any(g.member_ids))
    )
  )
$$;

-- Số thông báo chưa đọc của người đang đăng nhập (hiện trên tab)
create or replace function public.unread_notices() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.announcements a
  where a.author_id is distinct from auth.uid()
    and public.notice_for_me(a.to_all, a.department_ids, a.group_ids, a.user_ids)
    and not exists (select 1 from public.announcement_reads r where r.announcement_id = a.id and r.user_id = auth.uid())
$$;
grant execute on function public.notice_for_me(boolean, uuid[], uuid[], uuid[]), public.unread_notices() to authenticated;

-- ---------- Phân quyền ----------
alter table public.notice_groups enable row level security;
alter table public.announcements enable row level security;
alter table public.announcement_reads enable row level security;

drop policy if exists r on public.notice_groups;
create policy r on public.notice_groups for select to authenticated using (public.is_lead() or auth.uid() = any(member_ids));
drop policy if exists i on public.notice_groups;
create policy i on public.notice_groups for insert to authenticated with check (public.is_lead() and created_by = auth.uid());
drop policy if exists u on public.notice_groups;
create policy u on public.notice_groups for update to authenticated
  using (public.my_role() = 'admin' or (public.is_lead() and created_by = auth.uid()))
  with check (public.my_role() = 'admin' or (public.is_lead() and created_by = auth.uid()));
drop policy if exists d on public.notice_groups;
create policy d on public.notice_groups for delete to authenticated
  using (public.my_role() = 'admin' or (public.is_lead() and created_by = auth.uid()));

drop policy if exists r on public.announcements;
create policy r on public.announcements for select to authenticated using (
  author_id = auth.uid() or public.my_role() = 'admin'
  or public.notice_for_me(to_all, department_ids, group_ids, user_ids)
);
drop policy if exists i on public.announcements;
create policy i on public.announcements for insert to authenticated with check (public.is_lead() and author_id = auth.uid());
drop policy if exists u on public.announcements;
create policy u on public.announcements for update to authenticated
  using (public.my_role() = 'admin' or (public.is_lead() and author_id = auth.uid()))
  with check (public.my_role() = 'admin' or (public.is_lead() and author_id = auth.uid()));
drop policy if exists d on public.announcements;
create policy d on public.announcements for delete to authenticated
  using (public.my_role() = 'admin' or (public.is_lead() and author_id = auth.uid()));

-- Mỗi người tự đánh dấu đã đọc; người đăng và Quản trị xem được ai đã đọc
drop policy if exists r on public.announcement_reads;
create policy r on public.announcement_reads for select to authenticated using (
  user_id = auth.uid() or public.my_role() = 'admin'
  or exists (select 1 from public.announcements a where a.id = announcement_id and a.author_id = auth.uid())
);
drop policy if exists i on public.announcement_reads;
create policy i on public.announcement_reads for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.announcements a where a.id = announcement_id)
);

grant all on public.notice_groups, public.announcements, public.announcement_reads to anon, authenticated, service_role;
notify pgrst, 'reload schema';
