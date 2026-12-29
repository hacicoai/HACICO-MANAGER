-- =========================================================
-- HACICO - Vật tư: chặn người đặt đọc giá thẳng từ cơ sở dữ liệu
-- Dán toàn bộ đoạn này vào Supabase > SQL Editor rồi bấm Run (chạy 1 lần).
-- LƯU Ý: file này chạy SAU KHI gộp pull request và Vercel đã cập nhật xong.
-- Chạy sớm hơn thì tab Vật tư tạm thời không mở được cho tới khi gộp.
-- Chạy lại nhiều lần cũng không sao, không mất dữ liệu. Nếu chạy lại file 013 thì chạy lại file này.
-- =========================================================
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'material_requests' and column_name = 'doers') then
    raise exception 'Chưa chạy file SQL 015_giao_nguoi_lam_vat_tu. Hãy chạy file đó trước rồi chạy lại file 017 này.';
  end if;
end $$;

-- Người dùng chỉ hỏi được mình xem được phiếu nào. Nội dung phiếu, lịch sử và tệp do máy chủ app đọc,
-- sau khi đã bỏ giá với người không được xem.
revoke all on public.material_requests, public.material_logs, public.material_files from anon, authenticated;
grant select (id, project_id, step, cancelled, created_by, created_at) on public.material_requests to authenticated;

-- Tệp vật tư (có báo giá) chỉ mở được bằng link do máy chủ app cấp. Tệp của công việc giữ như cũ.
drop policy if exists "task files read" on storage.objects;
create policy "task files read" on storage.objects for select to authenticated
  using (bucket_id = 'task-files' and name not like 'vat-tu/%');
notify pgrst, 'reload schema';
