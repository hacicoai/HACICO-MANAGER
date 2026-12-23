-- =========================================================
-- HACICO - Vật tư: trưởng phòng phê duyệt, duyệt giá hai cấp (trưởng phòng trước, Quản trị sau)
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu.
-- Cần chạy SQL 013 trước. Thiếu thì sẽ báo và không thay đổi gì.
-- =========================================================
do $$
begin
  if to_regclass('public.material_requests') is null then
    raise exception 'Chưa chạy file SQL 013_vat_tu. Hãy chạy file đó trước rồi chạy lại file 014 này.';
  end if;
  -- Chỉ thêm quyền phê duyệt cho trưởng phòng ở lần chạy đầu, để không ghi đè lựa chọn của Quản trị
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'material_requests' and column_name = 'price_checked') then
    update public.permission_groups set perms = array_append(perms, 'material.approve')
    where role = 'manager' and not 'material.approve' = any(perms);
  end if;
end $$;

-- Ở bước duyệt giá (step 3): false là chờ trưởng phòng duyệt, true là trưởng phòng đã duyệt, chờ Quản trị
alter table public.material_requests add column if not exists price_checked boolean not null default false;

drop policy if exists r on public.material_requests;
create policy r on public.material_requests for select to authenticated using (
  (select public.has_perm('material.approve')) or (select public.has_perm('material.approve_price'))
  or (select public.has_perm('material.buy'))
  or created_by = auth.uid()
  or (project_id is not null and public.can_view_project(project_id))
);
notify pgrst, 'reload schema';
