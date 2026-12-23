"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PinSorted } from "@/components/Pin";
import { plain, todayVN } from "@/lib/format";

type Opt = { id: string; name: string };
/** Thông tin của một dự án dùng để lọc. created: ngày tạo theo giờ Việt Nam; done: đã hoàn thành 100% */
export type ProjectInfo = { name: string; client: string; kind: string; manager: string | null; end: string | null; created: string; done: boolean };

const EMPTY = { q: "", kind: "", manager: "", time: "", by: "", from: "", to: "" };
type Filter = typeof EMPTY;
const KEYS = Object.keys(EMPTY) as (keyof Filter)[];
const NONE = "none"; // chưa có người phụ trách / chưa có ngày

const DUE: Opt[] = [
  { id: "late", name: "⚠ Quá hạn" },
  { id: "week", name: "Xong trong tuần này" },
  { id: "month", name: "Xong trong tháng này" },
  { id: "next", name: "Xong trong tháng sau" },
  { id: "quarter", name: "Xong trong quý này" },
  { id: "year", name: "Xong trong năm nay" },
  { id: NONE, name: "Chưa có ngày dự kiến xong" },
];
const MADE: Opt[] = [
  { id: "made-month", name: "Tạo trong tháng này" },
  { id: "made-last", name: "Tạo trong tháng trước" },
  { id: "made-year", name: "Tạo trong năm nay" },
];

const read = (sp: { get: (k: string) => string | null }) => Object.fromEntries(KEYS.map((k) => [k, sp.get(k) ?? ""])) as Filter;
const write = (f: Filter) => new URLSearchParams(KEYS.filter((k) => f[k]).map((k) => [k, f[k]])).toString();

/** Ngày đầu và ngày cuối (YYYY-MM-DD) của khoảng thời gian chọn sẵn */
function span(key: string): [string, string] {
  const [y, m, d] = todayVN().split("-").map(Number);
  const iso = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm, dd)).toISOString().slice(0, 10);
  const months = (start: number, n: number): [string, string] => [iso(y, start, 1), iso(y, start + n, 0)];
  if (key === "week") {
    const monday = d - ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7);
    return [iso(y, m - 1, monday), iso(y, m - 1, monday + 6)];
  }
  if (key === "next") return months(m, 1);
  if (key === "last") return months(m - 2, 1);
  if (key === "quarter") return months(Math.floor((m - 1) / 3) * 3, 3);
  if (key === "year") return months(0, 12);
  return months(m - 1, 1);
}

function inTime(p: ProjectInfo, f: Filter) {
  if (!f.time) return true;
  if (f.time === NONE) return !p.end;
  if (f.time === "late") return !!p.end && p.end < todayVN() && !p.done;
  if (f.time === "range") {
    if (!f.from && !f.to) return true;
    const day = f.by === "made" ? p.created : p.end;
    // Chọn ngược (từ ngày sau đến ngày trước) thì tự đảo lại
    const [a, b] = f.from && f.to && f.from > f.to ? [f.to, f.from] : [f.from, f.to];
    return !!day && (!a || day >= a) && (!b || day <= b);
  }
  const made = f.time.startsWith("made-");
  const day = made ? p.created : p.end;
  const [a, b] = span(made ? f.time.slice(5) : f.time);
  return !!day && day >= a && day <= b;
}

function match(p: ProjectInfo, f: Filter) {
  const text = plain(`${p.name} ${p.client}`);
  return (
    plain(f.q).split(/\s+/).every((w) => text.includes(w)) &&
    (!f.kind || p.kind === f.kind) &&
    (!f.manager || (f.manager === NONE ? !p.manager : p.manager === f.manager)) &&
    inTime(p, f)
  );
}

/** Bộ lọc và danh sách dự án. Lọc ngay trên máy, không tải lại trang; bộ lọc ghi trên địa chỉ trang để bấm Quay lại vẫn còn. */
export default function ProjectFilter({ items, kinds, managers, meId }: { items: { id: string; node: ReactNode; info: ProjectInfo }[]; kinds: Opt[]; managers: Opt[]; meId: string }) {
  const sp = useSearchParams();
  const [f, setF] = useState<Filter>(() => read(sp));
  const url = useRef(write(f)); // bộ lọc đang ghi trên địa chỉ trang
  useEffect(() => {
    const next = write(f);
    if (next === url.current) return;
    const t = setTimeout(() => {
      url.current = next;
      window.history.replaceState(null, "", next ? `?${next}` : window.location.pathname);
    }, 300);
    return () => clearTimeout(t);
  }, [f]);
  // Địa chỉ đổi từ bên ngoài (VD bấm lại tab Dự án) thì lọc theo địa chỉ mới
  useEffect(() => {
    const now = read(new URLSearchParams(window.location.search));
    if (write(now) === url.current) return;
    url.current = write(now);
    setF(now);
  }, [sp]);

  const set = (k: keyof Filter, v: string) => setF((p) => ({ ...p, [k]: v }));
  const setTime = (v: string) => setF((p) => ({ ...p, time: v, by: "", from: "", to: "" }));
  const on = KEYS.some((k) => f[k].trim());
  const hidden = on ? items.filter((x) => !match(x.info, f)).map((x) => x.id) : [];
  const shown = items.length - hidden.length;
  const opts = (L: Opt[]) => L.map((o) => <option key={o.id} value={o.id}>{o.name}</option>);
  return (
    <>
      {(items.length > 1 || on) && (
        <div className="filters pfilter" role="search" aria-label="Lọc dự án">
          <input type="search" value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Tìm tên dự án, khách hàng…" aria-label="Tìm theo tên dự án" />
          <select value={f.kind} onChange={(e) => set("kind", e.target.value)} aria-label="Lọc theo loại">
            <option value="">Tất cả loại</option>
            {opts(kinds)}
          </select>
          <select value={f.manager} onChange={(e) => set("manager", e.target.value)} aria-label="Lọc theo người phụ trách">
            <option value="">Phụ trách: tất cả</option>
            <option value={meId}>★ Tôi phụ trách</option>
            {opts(managers.filter((m) => m.id !== meId))}
            <option value={NONE}>Chưa có người phụ trách</option>
          </select>
          <select value={f.time} onChange={(e) => setTime(e.target.value)} aria-label="Lọc theo thời gian">
            <option value="">Mọi thời gian</option>
            <optgroup label="Ngày dự kiến xong">{opts(DUE)}</optgroup>
            <optgroup label="Ngày tạo dự án">{opts(MADE)}</optgroup>
            <option value="range">Chọn khoảng ngày…</option>
          </select>
          {f.time === "range" && (
            <div className="prange">
              <select value={f.by} onChange={(e) => set("by", e.target.value)} aria-label="Lọc theo ngày nào">
                <option value="">Ngày dự kiến xong</option>
                <option value="made">Ngày tạo dự án</option>
              </select>
              <label>Từ <input type="date" value={f.from} onChange={(e) => set("from", e.target.value)} /></label>
              <label>đến <input type="date" value={f.to} onChange={(e) => set("to", e.target.value)} /></label>
            </div>
          )}
        </div>
      )}
      <div role="status">
        {on && (
          <div className="acts pfound">
            <span>Hiện <b>{shown}/{items.length}</b> dự án</span>
            <button type="button" className="btn ghost sm" onClick={() => setF(EMPTY)}>✕ Xóa bộ lọc</button>
          </div>
        )}
      </div>
      <PinSorted kind="project" heads={{ pinned: "Đã ghim", rest: "Dự án khác" }} items={items} hidden={hidden} />
      {items.length > 0 && !shown && <p className="empty">Không có dự án nào khớp bộ lọc.</p>}
    </>
  );
}
