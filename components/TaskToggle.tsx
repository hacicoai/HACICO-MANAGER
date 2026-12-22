"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

// Chỗ trống trên hàng nút, để phần bên trong (VD: cây nhóm việc) đặt nút của nó
// lên cùng một dòng với các nút của dự án.
const BarSlot = createContext<HTMLElement | null>(null);
export function InTaskBar({ children }: { children: ReactNode }) {
  const slot = useContext(BarSlot);
  return slot && createPortal(children, slot);
}

// Nút ẩn/hiện danh sách công việc của một dự án; nhớ lựa chọn trên máy này.
export default function TaskToggle({ projectId, count, keep, actions, children }: { projectId: string; count: number; keep?: boolean; actions: ReactNode; children: ReactNode }) {
  const has = count > 0 || !!keep; // keep: vẫn hiện phần bên trong khi chưa có việc nào
  const key = `hacico:an-viec:${projectId}`;
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(localStorage.getItem(key) === "1"), [key]);
  const toggle = () => {
    const v = !hidden;
    setHidden(v);
    if (v) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  };
  return (
    <BarSlot.Provider value={slot}>
      <div className="acts taskbar">
        {has && (
          <button type="button" className="btn ghost sm" onClick={toggle} aria-expanded={!hidden}>
            {hidden ? `▸ Hiện công việc (${count})` : "▾ Ẩn công việc"}
          </button>
        )}
        {actions}
        <span ref={setSlot} className="slot" />
      </div>
      {has && !hidden && children}
    </BarSlot.Provider>
  );
}
