-- =========================================================
-- HACICO - Thêm "Ngày bắt đầu" cho công việc
-- Dán vào Supabase > SQL Editor rồi bấm Run. Chạy lại nhiều lần cũng không sao.
-- =========================================================
alter table public.tasks add column if not exists start_date date;
