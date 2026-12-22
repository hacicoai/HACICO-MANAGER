"use client";
import { useState } from "react";
import type { Profile } from "@/lib/types";

// Bỏ dấu để gõ "duc" cũng tìm ra "Đức"
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

/** Danh sách nhân viên có ô tích, chọn được nhiều người. Gửi lên theo tên "assignee_ids". */
export default function AssigneePicker({
  people,
  value,
  onChange,
  label = "Người phụ trách",
  none = "chưa giao",
}: {
  people: Profile[];
  value: string[];
  onChange: (ids: string[]) => void;
  label?: string;
  none?: string; // chữ hiện khi chưa chọn ai
}) {
  const [q, setQ] = useState("");
  const list = people.filter((p) => plain(`${p.full_name} ${p.job_title}`).includes(plain(q.trim())));
  const names = value.map((id) => people.find((p) => p.id === id)?.full_name).filter(Boolean);
  return (
    <div className="lbl" role="group" aria-label={label}>
      <div>
        {label} (tích chọn được nhiều người):{" "}
        <b style={{ color: "var(--ink)" }}>{names.length ? names.join(", ") : none}</b>
      </div>
      {value.map((id) => <input key={id} type="hidden" name="assignee_ids" value={id} />)}
      <div className="picker">
        {people.length > 8 && (
          <input
            type="search"
            value={q}
            placeholder="Tìm tên…"
            aria-label="Tìm nhân viên"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
          />
        )}
        <div className="picker-list">
          {list.map((p) => (
            <label key={p.id} className="check">
              <input
                type="checkbox"
                checked={value.includes(p.id)}
                onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((x) => x !== p.id))}
              />
              <span>{p.full_name}{p.job_title && <small> – {p.job_title}</small>}</span>
            </label>
          ))}
          {!list.length && <span>Không tìm thấy ai.</span>}
        </div>
      </div>
    </div>
  );
}
