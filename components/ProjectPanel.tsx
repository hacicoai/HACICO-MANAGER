"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePins } from "@/components/Pin";

// Ẩn/hiện thông tin của một công trình. Khi thu gọn chỉ còn tên, % hoàn thành
// và các bước quy trình (phần có class "detail" bị ẩn). Nhớ lựa chọn trên máy này.
const EVT = "hacico:gon-tat-ca";
const keyOf = (id: string) => `hacico:gon-ct:${id}`;
const Ctx = createContext<{ compact: boolean; toggle: () => void }>({ compact: false, toggle: () => {} });

export default function ProjectPanel({ id, children }: { id: string; children: ReactNode }) {
  const [compact, setCompact] = useState(false);
  const pinned = usePins("project").includes(id);
  useEffect(() => {
    setCompact(localStorage.getItem(keyOf(id)) === "1");
    const on = (e: Event) => setCompact((e as CustomEvent<boolean>).detail);
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, [id]);
  const toggle = () => {
    const v = !compact;
    setCompact(v);
    if (v) localStorage.setItem(keyOf(id), "1");
    else localStorage.removeItem(keyOf(id));
  };
  return (
    <Ctx.Provider value={{ compact, toggle }}>
      <section id={id} className={`panel${compact ? " compact" : ""}${pinned ? " pinned" : ""}`}>{children}</section>
    </Ctx.Provider>
  );
}

export function PanelToggle() {
  const { compact, toggle } = useContext(Ctx);
  return (
    <button type="button" className="btn ghost sm" onClick={toggle} aria-expanded={!compact} title={compact ? "Hiện đầy đủ thông tin công trình" : "Chỉ để tên, % hoàn thành và các bước"}>
      {compact ? "▸ Hiện thông tin" : "▾ Ẩn thông tin"}
    </button>
  );
}

// Nút thu gọn / mở rộng mọi công trình trên trang cùng lúc.
export function ToggleAll({ ids }: { ids: string[] }) {
  const set = (v: boolean) => {
    ids.forEach((id) => (v ? localStorage.setItem(keyOf(id), "1") : localStorage.removeItem(keyOf(id))));
    window.dispatchEvent(new CustomEvent(EVT, { detail: v }));
  };
  return (
    <div className="acts">
      <button type="button" className="btn ghost sm" onClick={() => set(true)}>Thu gọn tất cả</button>
      <button type="button" className="btn ghost sm" onClick={() => set(false)}>Hiện tất cả</button>
    </div>
  );
}
