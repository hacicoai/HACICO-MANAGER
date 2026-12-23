-- =========================================================
-- HACICO - Vật tư: giao người làm từng bước (Lấy giá, Đặt hàng, Giao hàng, Giấy tờ),
-- và ghi lịch sử theo bước để Quản trị bấm xem từng bước
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- Cần chạy SQL 014 trước. Thiếu thì sẽ báo và không thay đổi gì.
-- =========================================================
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'material_requests' and column_name = 'price_checked') then
    raise exception 'Chưa chạy file SQL 014_duyet_gia_hai_cap. Hãy chạy file đó trước rồi chạy lại file 015 này.';
  end if;
end $$;

-- Người được giao của từng bước: {"2": ["<mã người>", ...], "4": [...]}
alter table public.material_requests add column if not exists doers jsonb not null default '{}'
  check (jsonb_typeof(doers) = 'object');

-- Người được giao một bước thì xem được phiếu đó, kể cả nhân viên không được xem dự án
drop policy if exists r on public.material_requests;
create policy r on public.material_requests for select to authenticated using (
  (select public.has_perm('material.approve')) or (select public.has_perm('material.approve_price'))
  or (select public.has_perm('material.buy'))
  or created_by = auth.uid()
  or exists (select 1 from jsonb_each(doers) d where d.value ? auth.uid()::text)
  or (project_id is not null and public.can_view_project(project_id))
);
-- Lịch sử thuộc bước nào trên thanh quy trình: 0 Đặt vật tư, 1 Phê duyệt, 2 Lấy giá, 3 Trưởng phòng duyệt giá,
-- 4 Quản trị duyệt giá, 5 Đặt hàng, 6 Giao hàng, 7 Giấy tờ
alter table public.material_logs add column if not exists step int;
-- Xếp bước cho các dòng lịch sử đã có trước khi chạy file này
update public.material_logs l set step = v.step
from (
  select id, case
    when action in ('Đặt vật tư', 'Sửa và gửi duyệt lại') then 0
    when action in ('Duyệt đề nghị', 'Trả lại phiếu') then 1
    when action like 'Báo giá %' then 2
    when action like 'Trưởng phòng duyệt giá%' or action like 'Duyệt giá thay trưởng phòng%' then 3
    when action = 'Trả lại, yêu cầu lấy giá lại' then
      case when truoc like 'Trưởng phòng duyệt giá%' or truoc like 'Duyệt giá thay trưởng phòng%' then 4 else 3 end
    when action like 'Duyệt giá %' then 4
    when action = 'Đã đặt hàng' then 5
    when action = 'Đã nhận hàng' then 6
    when action = 'Đủ giấy tờ, hoàn thành' then 7
  end as step
  from (select id, action, lag(action) over (partition by request_id order by created_at) as truoc from public.material_logs) x
) v
where l.id = v.id and l.step is null and v.step is not null;
notify pgrst, 'reload schema';
