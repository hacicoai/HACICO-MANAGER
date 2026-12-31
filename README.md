# HACICO – Phần mềm quản lý công việc

Phần mềm quản lý công việc nội bộ cho công ty thiết kế và thi công hệ thống PCCC (khoảng 20 nhân sự).
Dùng được trên máy tính và điện thoại (cài lên màn hình chính như một app), có thông báo đẩy.

## Tính năng

- **Bảng công việc** theo các bước Chờ nhận, Đã nhận, Đang làm, Chờ duyệt, Hoàn thành. Kéo thả trên máy tính, bấm nút trên điện thoại.
- **Quy trình giao việc**: Giao việc → Nhận việc → Đang làm → Chờ duyệt → Hoàn thành. Người nhận thấy phiếu chưa hợp lý thì sửa thẳng trên phiếu (trạng thái Điều chỉnh), người giao bấm Đồng ý thì sang Đang làm. Hoàn thành chỉ bấm được từ Chờ duyệt; chưa đạt thì trả về Đang làm, đều kèm lý do. Người giao bấm Không hoàn thành được khi việc Đang làm hoặc Chờ duyệt, rồi giao cho người khác thành một việc mới. Quản trị và trưởng phòng (với việc của phòng mình, trừ việc mình làm) chấm điểm thang 10 kèm ghi chú, xem tổng điểm theo tháng, năm ở Nhân sự → Điểm nhân viên; nhân viên không thấy.
- **Giao việc**: dự án, phòng ban, một hoặc nhiều người phụ trách, hạn, ưu tiên, % tiến độ, việc lặp lại hằng ngày, hằng tuần hoặc hằng tháng (xong kỳ này tự tạo việc kỳ sau).
- **Tự tạo việc**: nhân viên tự thêm việc cho mình và làm ngay, việc mang ký hiệu **✎ Tự tạo** để quản trị phân biệt với việc được giao.
- **Trao đổi** trong từng việc, **ảnh hiện trường và tài liệu** đính kèm.
- **Dự án** đi theo quy trình (Khảo sát → … → Nghiệm thu PCCC → Bàn giao → Bảo trì), xem tiến độ và việc trễ. Quản trị xóa hẳn được dự án không còn việc nào (VD dự án tạo trùng); dự án đã có việc thì lưu trữ.
- **Nhóm việc dạng cây** trong mỗi dự án: nhóm lồng trong nhóm, mỗi nhóm tự tính số việc xong và % hoàn thành.
- **Nhân sự**: mỗi người đang giữ bao nhiêu việc, bao nhiêu việc trễ.
- **Chấm công**: bấm Vào ca / Ra ca trên điện thoại, app ghi giờ máy chủ và vị trí GPS, tự tính công, đi muộn, về sớm; Giám đốc và trưởng phòng xem bảng công tháng, tải file Excel.
- **Tổng quan**: việc đang mở, trễ hạn, sắp đến hạn, chờ duyệt, khối lượng theo phòng ban.
- **Thông báo** trong app và trên điện thoại khi: được giao việc, có trao đổi mới, việc chuyển trạng thái / chờ duyệt, việc sắp đến hạn hoặc trễ hạn (nhắc mỗi sáng 7h).
- **Vật tư**: phiếu đặt vật tư theo từng dự án, đính kèm tệp hoặc nhập từng loại, đi qua các bước Đặt vật tư → Phê duyệt → Lấy giá → Trưởng phòng duyệt giá → Quản trị duyệt giá → Đặt hàng → Giao hàng → Giấy tờ → Hoàn thành; tệp hoặc link báo giá đính kèm ngay ở bước Lấy giá; người đặt không xem được giá; mỗi bước tự báo cho người phải làm tiếp.
- **Bảng thông báo**: đăng thông báo chung, hoặc tích chọn phòng ban, nhóm, từng người; đánh dấu chưa đọc, người đăng xem được ai đã xem.
- **Phân quyền theo nhóm**: ba chức vụ Quản trị (Giám đốc), Trưởng phòng, Nhân viên; Quản trị tích chọn quyền cho từng chức vụ và lập thêm nhóm quyền trong Quản trị → Phân quyền. Quản trị tạo tài khoản, sửa phòng ban và các bước quy trình ngay trong app.

## Công nghệ

Next.js 15 (React 19) · Supabase (Postgres, đăng nhập, lưu ảnh, realtime) · Web Push · triển khai trên Vercel.

## Đưa app lên mạng (làm một lần)

### 1. Supabase (cơ sở dữ liệu)
1. Vào https://supabase.com, đăng nhập bằng GitHub, bấm **New project**. Chọn vùng **Southeast Asia (Singapore)**, đặt mật khẩu cơ sở dữ liệu và lưu lại.
2. Vào **SQL Editor**, dán toàn bộ nội dung file `supabase/schema.sql`, bấm **Run**.
   Sau đó dán tiếp file `supabase/migrations/002_nhieu_quy_trinh.sql`, bấm **Run** (thêm danh sách quy trình),
   rồi file `supabase/migrations/003_cham_cong.sql`, bấm **Run** (thêm chấm công).
   Làm tương tự lần lượt với các file 004 đến 019 trong cùng thư mục.
3. Vào **Authentication → Sign In / Providers → Email**: tắt **Allow new users to sign up** (chỉ quản trị tạo tài khoản) và tắt **Confirm email**.
4. Vào **Authentication → Users → Add user**: tạo tài khoản đầu tiên (của Giám đốc). Tài khoản đầu tiên tự động có quyền Quản trị.
5. Vào **Project Settings → API**: ghi lại *Project URL*, *anon key*, *service_role key*.

### 2. Vercel (chạy app)
1. Vào https://vercel.com, đăng nhập bằng GitHub, bấm **Add New → Project**, chọn kho `HACICO-MANAGER`.
2. Ở mục **Environment Variables**, nhập các biến trong file `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: lấy ở bước 1.5
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`: tạo bằng `npx web-push generate-vapid-keys`
   - `VAPID_SUBJECT`: `mailto:` + email của công ty
   - `CRON_SECRET`: một chuỗi ngẫu nhiên dài
3. Bấm **Deploy**. Xong sẽ có địa chỉ dạng `https://hacico-manager.vercel.app`.

### 3. Cài lên điện thoại
- **Android (Chrome)**: mở địa chỉ app → menu ⋮ → **Thêm vào màn hình chính**.
- **iPhone (Safari)**: mở địa chỉ app → nút **Chia sẻ** → **Thêm vào MH chính**. (iOS 16.4 trở lên mới nhận được thông báo.)
- Mở app từ biểu tượng HACICO → bấm chuông → **Bật thông báo trên thiết bị này**.

## Chạy trên máy để phát triển

```bash
npm install
cp .env.example .env.local   # điền các khóa
npm run dev
```
