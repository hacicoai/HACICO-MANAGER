"use client";
import { useEffect, useState, type ReactNode } from "react";

// Nút ẩn/hiện danh sách công việc của một công trình; nhớ lựa chọn trên máy này.
export default function TaskToggle({ projectId, count, actions, children }: { projectId: string; count: number; actions: ReactNode; children: ReactNode }) {
  const key = `hacico:an-viec:${projectId}`;
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(localStorage.getItem(key) === "1"), [key]);
  const toggle = () => {
    const v = !hidden;
    setHidden(v);
    if (v) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  };
  return (
    <>
      <div className="acts" style={{ marginTop: 10 }}>
        {count > 0 && (
          <button type="button" className="btn ghost sm" onClick={toggle} aria-expanded={!hidden}>
            {hidden ? `▸ Hiện công việc (${count})` : "▾ Ẩn công việc"}
          </button>
        )}
        {actions}
      </div>
      {count > 0 && !hidden && children}
    </>
  );
}
