"use client";
import { useEffect, useRef, useState } from "react";
import { plain } from "@/lib/format";

export type Opt = { id: string; name: string };

/** Ô chọn tích được nhiều mục. Không tích mục nào nghĩa là lấy tất cả. */
export default function MultiSelect({ all, noun, options, value, onChange }: { all: string; noun: string; options: Opt[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    // Bấm ra ngoài hoặc chuyển sang ô khác thì đóng
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
    };
  }, [open]);

  const one = value.length === 1 ? options.find((o) => o.id === value[0])?.name : undefined;
  const label = !value.length ? all : one ?? `${value.length} ${noun}`;
  const words = plain(find).split(/\s+/);
  const shown = options.filter((o) => words.every((w) => plain(o.name).includes(w)));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div
      className="msel"
      ref={box}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        btn.current?.focus();
      }}
    >
      <button
        type="button"
        ref={btn}
        className={value.length ? "msel-btn on" : "msel-btn"}
        aria-expanded={open}
        aria-label={`Lọc theo ${noun}: ${label}`}
        onClick={() => {
          setFind("");
          setOpen(!open);
        }}
      >
        <span>{label}</span>
      </button>
      {open && (
        <div className="msel-pop" role="group" aria-label={`Chọn ${noun}`}>
          {options.length > 10 && <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Tìm ${noun}…`} aria-label={`Tìm ${noun}`} />}
          <div className="msel-list">
            {!find.trim() && (
              <label>
                <input type="checkbox" checked={!value.length} onChange={() => onChange([])} />
                {all}
              </label>
            )}
            {shown.map((o) => (
              <label key={o.id}>
                <input type="checkbox" checked={value.includes(o.id)} onChange={() => toggle(o.id)} />
                {o.name}
              </label>
            ))}
            {!shown.length && <p className="empty">Không tìm thấy.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
