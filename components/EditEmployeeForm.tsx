"use client";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { updateEmployee } from "@/app/actions";

/** Lưu tại chỗ và báo kết quả ngay trên biểu mẫu (không phụ thuộc chuyển trang, lỗi không làm hỏng trang) */
export default function EditEmployeeForm({ id, children }: { id: string; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<{ ok?: string; error?: string }>({});
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setR({});
    const res = await updateEmployee(id, data).catch(() => ({ error: "Mất kết nối, chưa lưu được. Thử lại sau." }));
    setBusy(false);
    setR(res);
  };
  return (
    <form onSubmit={submit} className="f panel">
      {children}
      {r.error && <p className="msg err" role="alert">{r.error}</p>}
      {r.ok && <p className="msg" role="status">✓ {r.ok}</p>}
      <div className="acts">
        <button className="btn" disabled={busy}>{busy ? "Đang lưu…" : "Lưu"}</button>
        <Link href="/admin" className="btn ghost">Về Quản trị</Link>
      </div>
    </form>
  );
}
