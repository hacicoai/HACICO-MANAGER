"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Hộp nhập nổi trên trang. Đóng bằng nút ✕ hoặc phím Esc. */
export default function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="dlg" aria-label={title} onClose={onClose}>
      <div className="head">
        <h2>{title}</h2>
        <button type="button" className="btn ghost sm" onClick={() => ref.current?.close()}>✕ Đóng</button>
      </div>
      {children}
    </dialog>
  );
}
