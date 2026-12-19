-- =========================================================
-- HACICO - Thêm nhiều quy trình
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- =========================================================

-- Bảng danh sách quy trình
create table if not exists public.workflows (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- Mỗi bước thuộc về một quy trình; mỗi công trình chọn một quy trình
alter table public.stages   add column if not exists workflow_id uuid references public.workflows(id) on delete cascade;
alter table public.projects add column if not exists workflow_id uuid references public.workflows(id) on delete set null;

-- Quy trình hiện có trở thành quy trình mặc định
insert into public.workflows (name, position)
select 'Quy trình thiết kế – thi công', 1
where not exists (select 1 from public.workflows);

update public.stages
set workflow_id = (select id from public.workflows order by position, created_at limit 1)
where workflow_id is null;

update public.projects p
set workflow_id = s.workflow_id
from public.stages s
where p.stage_id = s.id and p.workflow_id is null;

-- Hai quy trình mẫu (sửa tên, bước tùy ý trong tab Quản trị)
with w as (
  insert into public.workflows (name, position)
  select 'Quy trình thiết kế', 2
  where not exists (select 1 from public.workflows where name = 'Quy trình thiết kế')
  returning id
)
insert into public.stages (name, position, workflow_id)
select v.name, v.pos, w.id from w, (values
  ('Khảo sát, tư vấn',1), ('Báo giá – Hợp đồng',2), ('Thiết kế cơ sở',3),
  ('Thiết kế bản vẽ thi công',4), ('Thẩm duyệt PCCC',5), ('Bàn giao hồ sơ',6)
) as v(name, pos);

with w as (
  insert into public.workflows (name, position)
  select 'Quy trình bảo dưỡng', 3
  where not exists (select 1 from public.workflows where name = 'Quy trình bảo dưỡng')
  returning id
)
insert into public.stages (name, position, workflow_id)
select v.name, v.pos, w.id from w, (values
  ('Lập kế hoạch bảo dưỡng',1), ('Kiểm tra hệ thống',2), ('Bảo dưỡng – sửa chữa',3),
  ('Biên bản bảo dưỡng',4), ('Thanh toán',5)
) as v(name, pos);

-- Phân quyền: ai cũng xem được, chỉ Quản trị sửa
alter table public.workflows enable row level security;
drop policy if exists r on public.workflows; create policy r on public.workflows for select to authenticated using (true);
drop policy if exists w on public.workflows; create policy w on public.workflows for all to authenticated using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
grant all on public.workflows to anon, authenticated, service_role;
