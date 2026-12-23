-- =========================================================
-- HACICO - Vật tư: phiếu đặt vật tư theo quy trình 8 bước
--   Đặt vật tư > Phê duyệt > Lấy giá > Phê duyệt > Đặt hàng > Giao hàng > Giấy tờ > Hoàn thành
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- Cần chạy SQL 011 và 012 trước. Thiếu file nào sẽ báo tên file đó và không thay đổi gì.
--
-- Ban đầu: mọi người đặt được vật tư, trưởng phòng lấy giá và mua hàng, chỉ Quản trị phê duyệt.
-- Đổi lại trong tab Quản trị > Phân quyền.
-- =========================================================
do $$
declare thieu text;
begin
  select string_agg(v.f, ', ' order by v.f) into thieu from (values
    ('005_quyen_xem_cong_trinh', 'public.project_viewers'),
    ('011_bang_thong_bao', 'public.announcements'),
    ('012_nhom_quyen', 'public.permission_groups')
  ) as v(f, t) where to_regclass(v.t) is null;
  if thieu is not null then
    raise exception 'Chưa chạy các file SQL: %. Hãy chạy các file đó trước rồi chạy lại file 013 này.', thieu;
  end if;
  -- Chỉ thêm quyền mua hàng cho trưởng phòng ở lần chạy đầu, để không ghi đè lựa chọn của Quản trị
  if to_regclass('public.material_requests') is null then
    update public.permission_groups set perms = array_append(perms, 'material.buy')
    where role = 'manager' and not 'material.buy' = any(perms);
  end if;
end $$;

-- step: bước đang chờ làm. 0 Đặt vật tư (bị trả lại, chờ sửa), 1 Phê duyệt, 2 Lấy giá, 3 Phê duyệt giá,
--       4 Đặt hàng, 5 Giao hàng, 6 Giấy tờ, 7 Hoàn thành
-- items: [{name, spec, unit, qty, price}]
-- version: tăng sau mỗi thao tác, để hai người không xử lý chồng lên nhau
create table if not exists public.material_requests (
  id uuid primary key default gen_random_uuid(),
  no int generated always as identity unique,
  title text not null check (length(trim(title)) > 0),
  project_id uuid references public.projects(id) on delete restrict,
  needed_date date,
  note text not null default '',
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  supplier text not null default '',
  delivery_date date,
  step int not null default 1 check (step between 0 and 7),
  cancelled boolean not null default false,
  version int not null default 1,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists material_requests_project_idx on public.material_requests(project_id);
create index if not exists material_requests_created_idx on public.material_requests(created_at desc);

create table if not exists public.material_logs (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.material_requests(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists material_logs_request_idx on public.material_logs(request_id, created_at);

create table if not exists public.material_files (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.material_requests(id) on delete cascade,
  step int not null,
  path text not null,
  name text not null,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists material_files_request_idx on public.material_files(request_id, created_at);

-- ---------- Phân quyền ----------
-- Chỉ có quyền xem. Mọi thao tác ghi đi qua máy chủ app, để không ai bỏ qua được bước phê duyệt.
alter table public.material_requests enable row level security;
alter table public.material_logs enable row level security;
alter table public.material_files enable row level security;

drop policy if exists r on public.material_requests;
create policy r on public.material_requests for select to authenticated using (
  (select public.has_perm('material.approve')) or (select public.has_perm('material.buy'))
  or created_by = auth.uid()
  or (project_id is not null and public.can_view_project(project_id))
);
drop policy if exists r on public.material_logs;
create policy r on public.material_logs for select to authenticated
  using (exists (select 1 from public.material_requests m where m.id = request_id));
drop policy if exists r on public.material_files;
create policy r on public.material_files for select to authenticated
  using (exists (select 1 from public.material_requests m where m.id = request_id));

grant select on public.material_requests, public.material_logs, public.material_files to authenticated;
grant all on public.material_requests, public.material_logs, public.material_files to service_role;
notify pgrst, 'reload schema';
