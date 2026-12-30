"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { PinButton } from "@/components/Pin";
import SelfTag from "@/components/SelfTag";
import { fmtDate, isLate } from "@/lib/format";
import { assigneesOf, STATUSES, type Task } from "@/lib/types";

type Key = "title" | "giver" | "person" | "project" | "start" | "due" | "status" | "pct";
const COLS: { key: Key; label: string }[] = [
  { key: "title", label: "Tên công việc" },
  { key: "giver", label: "Người giao" },
  { key: "person", label: "Người thực hiện" },
  { key: "project", label: "Dự án" },
  { key: "start", label: "Bắt đầu" },
  { key: "due", label: "Kết thúc" },
  { key: "status", label: "Trạng thái" },
  { key: "pct", label: "Tỉ lệ hoàn thành" },
];
const pctOf = (t: Task) => (t.status === "done" ? 100 : t.progress ?? 0);

export default function TaskTable({ tasks, people, projects, selfMade, canPin, scores }: { tasks: Task[]; people: Record<string, string>; projects: Record<string, string>; selfMade: string[]; canPin?: boolean; scores?: Record<string, { score: number | null; note: string }> | null }) {
  const namesOf = (t: Task) => assigneesOf(t).map((id) => people[id]).filter(Boolean).join(", ");
  const giverOf = (t: Task) => (t.created_by && people[t.created_by]) || "";
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 } | null>(null);
  const rows = useMemo(() => {
    if (!sort) return tasks;
    const val = (t: Task): string | number | null => {
      switch (sort.key) {
        case "title": return t.title;
        case "giver": return giverOf(t) || null;
        // Nhiều người phụ trách: sắp theo đúng chuỗi tên đang hiện (người đầu tiên trước)
        case "person": return namesOf(t) || null;
        case "project": return (t.project_id && projects[t.project_id]) || null;
        case "start": return t.start_date ?? null;
        case "due": return t.due_date;
        case "status": return STATUSES.findIndex((s) => s.key === t.status);
        case "pct": return pctOf(t);
      }
    };
    return [...tasks].sort((a, b) => {
      const x = val(a), y = val(b);
      // Ô trống luôn nằm cuối
      if (x === null || x === "") return y === null || y === "" ? 0 : 1;
      if (y === null || y === "") return -1;
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "vi", { numeric: true });
      return c * sort.dir;
    });
  }, [tasks, people, projects, sort]);
  // Bấm lần 1: tăng dần, lần 2: giảm dần, lần 3: bỏ sắp xếp
  const toggle = (key: Key) =>
    setSort((s) => (!s || s.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));
  if (!tasks.length) return <p className="empty">Không có công việc nào.</p>;
  return (
    <section className="panel" style={{ overflowX: "auto" }}>
      <label className="sort-m">
        Sắp xếp:{" "}
        <select
          value={sort ? `${sort.key}:${sort.dir}` : ""}
          onChange={(e) => {
            const [k, d] = e.target.value.split(":");
            setSort(k ? { key: k as Key, dir: d === "-1" ? -1 : 1 } : null);
          }}
        >
          <option value="">Mặc định (theo hạn)</option>
          {COLS.flatMap((c) => [
            <option key={c.key + "1"} value={`${c.key}:1`}>{c.label} ↑</option>,
            <option key={c.key + "-1"} value={`${c.key}:-1`}>{c.label} ↓</option>,
          ])}
        </select>
      </label>
      <table className="stack">
        <thead>
          <tr>
            <th>STT</th>
            {COLS.map((c) => {
              const on = sort?.key === c.key;
              return (
                <th key={c.key} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                  <button type="button" className="th-sort" onClick={() => toggle(c.key)} title="Bấm để sắp xếp">
                    {c.label} <span aria-hidden>{on ? (sort.dir === 1 ? "▲" : "▼") : "↕"}</span>
                  </button>
                </th>
              );
            })}
            {scores && <th title="Chỉ Quản trị và trưởng phòng thấy cột này">Điểm</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((t, i) => {
            const st = STATUSES.find((s) => s.key === t.status);
            const pct = pctOf(t);
            return (
              <tr key={t.id}>
                <td data-l="STT">{i + 1}</td>
                <td data-l="Công việc">
                  <span className="ttl">
                    {canPin && <PinButton kind="task" id={t.id} />}
                    <Link href={`/tasks/${t.id}`}>{t.title}</Link>
                    {selfMade.includes(t.id) && <SelfTag />}
                  </span>
                </td>
                <td data-l="Người giao">{giverOf(t) || "—"}</td>
                <td data-l="Thực hiện">{namesOf(t) || "—"}</td>
                <td data-l="Dự án">{(t.project_id && projects[t.project_id]) || "—"}</td>
                <td data-l="Bắt đầu">{t.start_date ? fmtDate(t.start_date) : "—"}</td>
                <td data-l="Kết thúc" className={isLate(t) ? "late" : ""}>{t.due_date ? fmtDate(t.due_date) : "—"}</td>
                <td data-l="Trạng thái">
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <i style={{ width: 8, height: 8, borderRadius: "50%", background: st?.color, display: "inline-block" }} />
                    {st?.label}
                  </span>
                </td>
                <td data-l="Hoàn thành">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className="track" style={{ height: 8, width: 70, flex: "none" }}>
                      <i style={{ width: `${pct}%`, background: "#00875a" }} />
                    </div>
                    <b>{pct}%</b>
                  </div>
                </td>
                {scores && <td data-l="Điểm">{scores[t.id]?.score != null ? <b>{scores[t.id].score?.toLocaleString("vi-VN")}/10</b> : "—"}{scores[t.id]?.note && <div className="meta" style={{ whiteSpace: "pre-wrap" }}>{scores[t.id].note}</div>}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
