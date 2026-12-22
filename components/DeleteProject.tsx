"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { deleteProject } from "@/app/actions";
import Dialog from "@/components/Dialog";

/** Nút xóa hẳn một dự án (chỉ Quản trị). Hộp xác nhận ghi ngày giờ tạo và số việc để phân biệt các dự án trùng tên. */
export default function DeleteProject({ id, name, created, tasks, groups }: { id: string; name: string; created: string; tasks: number; groups: number }) {
  const [open, setOpen] = useState(false);
  const deleting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remove = async () => {
    if (deleting.current) return;
    deleting.current = true;
    setBusy(true);
    setError("");
    let r: { error?: string };
    try {
      r = await deleteProject(id);
    } catch {
      r = { error: "Có lỗi khi xóa. Hãy tải lại trang để xem dự án còn trong danh sách không." };
    }
    // Tải hẳn trang Dự án: cập nhật tại chỗ sau server action đôi khi không vẽ lại danh sách
    if (!r.error) return window.location.assign("/projects");
    deleting.current = false;
    setBusy(false);
    setError(r.error);
  };
  return (
    <>
      <button type="button" className="btn ghost sm" style={{ color: "var(--red)" }} onClick={() => setOpen(true)}>Xóa dự án</button>
      {open && (
        <Dialog title="Xóa dự án" onClose={() => { setOpen(false); setError(""); }}>
          <p style={{ marginBottom: 4 }}><b>{name}</b></p>
          <p className="meta" style={{ marginTop: 0 }}>Tạo lúc {created} · {tasks} việc{groups > 0 && ` · ${groups} nhóm việc`}</p>
          {tasks > 0 ? (
            <>
              <p>Dự án đang có {tasks} việc nên chưa xóa được, để không làm mất dấu công việc. Hãy chuyển việc sang dự án khác hoặc xóa việc trước.</p>
              <p>Nếu chỉ muốn cất dự án đi, bấm <b>Sửa</b> rồi chọn <b>Lưu trữ dự án</b>: mọi việc vẫn giữ nguyên.</p>
              <div className="acts">
                <Link href={`/?project=${id}`} className="btn ghost">Xem các việc</Link>
                <Link href={`/projects/${id}`} className="btn ghost">Sửa dự án</Link>
              </div>
            </>
          ) : (
            <>
              <p>Dự án sẽ bị xóa vĩnh viễn, không lấy lại được{groups > 0 && ", kể cả các nhóm việc trống bên trong"}. Các lần chấm công tại dự án vẫn được giữ, nhưng không còn ghi tên dự án.</p>
              {error && <p className="late" role="alert">{error}</p>}
              <div className="acts">
                <button type="button" className="btn danger" disabled={busy} onClick={remove}>{busy ? "Đang xóa…" : "Xóa vĩnh viễn"}</button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
