"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { setPinOrder, togglePin } from "@/app/actions";

type Kind = "project" | "task";
type Pins = Record<Kind, string[]>;
type Ctx = { pins: Pins; toggle: (k: Kind, id: string) => void; move: (k: Kind, id: string, dir: "up" | "down") => void };

// Ghim là riêng của từng người, lưu trên máy chủ nên dùng chung mọi máy.
// Giao diện đổi ngay khi bấm (không chờ tải lại trang), lỗi thì trả lại như cũ.
const PinCtx = createContext<Ctx | null>(null);

export function PinScope({ project, task, children }: { project?: string[] | null; task?: string[] | null; children: ReactNode }) {
  const key = JSON.stringify([project, task]);
  const [pins, setPins] = useState<Pins>({ project: project ?? [], task: task ?? [] });
  // dữ liệu mới từ máy chủ (VD mở lại trang) thì cập nhật theo
  useEffect(() => setPins({ project: project ?? [], task: task ?? [] }), [key]);
  const save = async (k: Kind, next: string[], call: () => Promise<{ ok: boolean; error?: string }>) => {
    const prev = pins[k];
    setPins((p) => ({ ...p, [k]: next }));
    const r = await call().catch(() => ({ ok: false, error: "Mất kết nối, chưa lưu được. Thử lại sau." }));
    if (!r.ok) {
      setPins((p) => ({ ...p, [k]: prev }));
      window.alert(r.error);
    }
  };
  const toggle = (k: Kind, id: string) => {
    const L = pins[k];
    const pin = !L.includes(id);
    save(k, pin ? [...L, id] : L.filter((x) => x !== id), () => togglePin(k, id, pin));
  };
  const move = (k: Kind, id: string, dir: "up" | "down") => {
    const L = [...pins[k]];
    const i = L.indexOf(id);
    const j = dir === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= L.length) return;
    [L[i], L[j]] = [L[j], L[i]];
    save(k, L, () => setPinOrder(k, L));
  };
  return <PinCtx.Provider value={{ pins, toggle, move }}>{children}</PinCtx.Provider>;
}

export function usePins(kind: Kind) {
  return useContext(PinCtx)?.pins[kind] ?? [];
}

// Nút ghim / bỏ ghim (☆ / ★)
export function PinButton({ kind, id, label }: { kind: Kind; id: string; label?: boolean }) {
  const ctx = useContext(PinCtx);
  if (!ctx) return null;
  const pinned = ctx.pins[kind].includes(id);
  const what = kind === "project" ? "dự án" : "việc";
  return (
    <button
      type="button"
      className={`pin${pinned ? " on" : ""}${label ? " btn ghost sm" : ""}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        ctx.toggle(kind, id);
      }}
      aria-pressed={pinned}
      title={pinned ? `Bỏ ghim ${what} này` : `Ghim ${what} này lên trên cùng`}
    >
      {pinned ? "★" : "☆"}
      {label && <span>{pinned ? " Bỏ ghim" : " Ghim"}</span>}
    </button>
  );
}

// Nút ↑ ↓ xếp thứ tự ưu tiên (chỉ hiện với mục đã ghim)
export function PinMove({ kind, id }: { kind: Kind; id: string }) {
  const ctx = useContext(PinCtx);
  const L = ctx?.pins[kind] ?? [];
  const i = L.indexOf(id);
  if (!ctx || i < 0) return null;
  return (
    <span className="pinmove">
      <button type="button" className="btn ghost sm" onClick={() => ctx.move(kind, id, "up")} disabled={i === 0} title="Đưa lên (ưu tiên hơn)" aria-label="Đưa lên">↑</button>
      <button type="button" className="btn ghost sm" onClick={() => ctx.move(kind, id, "down")} disabled={i === L.length - 1} title="Đưa xuống" aria-label="Đưa xuống">↓</button>
    </span>
  );
}

// Xếp các mục đã ghim lên đầu theo thứ tự ưu tiên, phần còn lại giữ nguyên thứ tự.
// heads: tiêu đề nhóm "đã ghim" / "còn lại" (bỏ trống thì không hiện tiêu đề).
// hidden: id các mục bị bộ lọc ẩn. Chỉ ẩn chứ không gỡ khỏi trang, để không mất thay đổi vừa bấm trong mục đó.
export function PinSorted({ kind, items, heads, hidden = [] }: { kind: Kind; items: { id: string; node: ReactNode }[]; heads?: { pinned: string; rest: string }; hidden?: string[] }) {
  const L = usePins(kind);
  const pinned = L.map((id) => items.find((x) => x.id === id)).filter((x) => !!x);
  const rest = items.filter((x) => !L.includes(x.id));
  const shown = (X: { id: string }[]) => X.filter((x) => !hidden.includes(x.id)).length;
  const nPinned = shown(pinned);
  const row = (x: { id: string; node: ReactNode }) => <div key={x.id} hidden={hidden.includes(x.id)}>{x.node}</div>;
  return (
    <>
      {heads && nPinned > 0 && <div className="pinhead">★ {heads.pinned} ({nPinned}){hidden.length === 0 && " · bấm ↑ ↓ để xếp ưu tiên"}</div>}
      <div className={hidden.length ? "nomove" : undefined}>{pinned.map(row)}</div>
      {heads && nPinned > 0 && shown(rest) > 0 && <div className="pinhead">{heads.rest}</div>}
      {rest.map(row)}
    </>
  );
}
