-- =========================================================
-- HACICO - Khối lượng dự án: bảng tổng theo hợp đồng, các tab con nhập khối lượng
--   đặt vật tư, nhập vật tư, hóa đơn, thanh toán với chủ đầu tư; giao người nhập từng tab
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- Cần chạy SQL 012 trước. Thiếu thì sẽ báo và không thay đổi gì.
--
-- Ban đầu chỉ Quản trị lập bảng, giao người nhập và xem đơn giá.
-- Cấp thêm cho người khác trong tab Quản trị > Phân quyền.
-- =========================================================
do $$
begin
  if to_regclass('public.permission_groups') is null then
    raise exception 'Chưa chạy file SQL 012_nhom_quyen. Hãy chạy file đó trước rồi chạy lại file 019 này.';
  end if;
end $$;

-- Dòng hợp đồng. heading: dòng tên nhóm (VD "I. Hệ thống chữa cháy"), không có số liệu.
-- Khối lượng quy đổi = qty x factor, tính theo unit2 (để trống thì theo unit)
create table if not exists public.volume_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  position double precision not null default 0,
  heading boolean not null default false,
  stt text not null default '',
  name text not null check (length(trim(name)) > 0),
  unit text not null default '',
  unit2 text not null default '',
  qty numeric check (qty >= 0),
  price_material numeric check (price_material >= 0),
  price_labor numeric check (price_labor >= 0),
  factor numeric not null default 1 check (factor > 0),
  created_at timestamptz not null default now()
);
create index if not exists volume_items_project_idx on public.volume_items(project_id, position);

-- Mỗi lần nhập là một batch gồm nhiều dòng. kind: order đặt vật tư, receive nhập vật tư, invoice hóa đơn đầu vào,
-- pay thanh toán với chủ đầu tư (theo đơn vị hợp đồng; ba loại kia theo đơn vị quy đổi)
create table if not exists public.volume_entries (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.volume_items(id) on delete restrict,
  project_id uuid not null references public.projects(id) on delete restrict,
  kind text not null check (kind in ('order', 'receive', 'invoice', 'pay')),
  batch uuid not null,
  qty numeric not null check (qty > 0),
  entry_date date not null,
  doc text not null default '',
  note text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (batch, item_id) -- mạng chập chờn gửi lại hai lần cũng không cộng trùng
);
create index if not exists volume_entries_project_idx on public.volume_entries(project_id, entry_date desc);
create index if not exists volume_entries_item_idx on public.volume_entries(item_id);

-- Người được giao nhập từng tab của từng dự án. contract: bảng hợp đồng
create table if not exists public.volume_assignees (
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null check (kind in ('contract', 'order', 'receive', 'invoice', 'pay')),
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (project_id, kind, user_id)
);
create index if not exists volume_assignees_user_idx on public.volume_assignees(user_id);

-- Dòng hợp đồng kèm tổng đã nhập của từng loại
create or replace view public.volume_sheet as
select i.*, coalesce(e.ordered, 0) as ordered, coalesce(e.received, 0) as received,
       coalesce(e.invoiced, 0) as invoiced, coalesce(e.paid, 0) as paid
from public.volume_items i
left join (
  select item_id,
    sum(qty) filter (where kind = 'order') as ordered,
    sum(qty) filter (where kind = 'receive') as received,
    sum(qty) filter (where kind = 'invoice') as invoiced,
    sum(qty) filter (where kind = 'pay') as paid
  from public.volume_entries group by item_id
) e on e.item_id = i.id;

-- Các dự án mà người đang đăng nhập mở được bảng khối lượng: xem được dự án, hoặc được giao nhập một tab
create or replace function public.my_volume_projects() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.projects p
  where public.can_view_project(p.id)
    or exists (select 1 from public.volume_assignees a where a.project_id = p.id and a.user_id = auth.uid())
$$;
revoke execute on function public.my_volume_projects() from public, anon;
grant execute on function public.my_volume_projects() to authenticated;

-- Không ai đọc, ghi thẳng: mọi thao tác đi qua máy chủ app, nơi kiểm tra quyền và bỏ đơn giá với người không được xem
alter table public.volume_items enable row level security;
alter table public.volume_entries enable row level security;
alter table public.volume_assignees enable row level security;
revoke all on public.volume_items, public.volume_entries, public.volume_assignees, public.volume_sheet from anon, authenticated;
grant all on public.volume_items, public.volume_entries, public.volume_assignees to service_role;
grant select on public.volume_sheet to service_role;
notify pgrst, 'reload schema';
