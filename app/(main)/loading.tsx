// Hiện ngay khi bấm chuyển trang, trong lúc máy chủ đang lấy dữ liệu
export default function Loading() {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" /> Đang tải…
    </div>
  );
}
