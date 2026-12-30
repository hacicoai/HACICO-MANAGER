"use client";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { plain } from "@/lib/format";

type Opt = { id: string; name: string };
/** q: chữ dùng để tìm; dept: mã phòng ban; tags: các nhóm mà dòng này thuộc về (VD "chưa chấm công") */
export type ListItem = { id: string; q: string; dept?: string | null; tags?: string[] };

const NO_DEPT = "-";
const Shown = createContext<Set<string> | null>(null); // null = không lọc

/** Thanh tìm kiếm và lọc ngay trên máy, dùng chung cho các danh sách. Dòng con dùng FRow, FItem hoặc DataTable. */
export function ListScope({ items, depts, tags, tagLabel, placeholder, unit, children }: { items: ListItem[]; depts?: Opt[]; tags?: Opt[]; tagLabel?: string; placeholder: string; unit: string; children: ReactNode }) {
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [tag, setTag] = useState("");
  const on = !!(q.trim() || dept || tag);
  const shown = useMemo(() => {
    if (!on) return null;
    const words = plain(q).split(/\s+/);
    return new Set(
      items
        .filter((x) => {
          const text = plain(x.q);
          return words.every((w) => text.includes(w)) && (!dept || (x.dept ?? NO_DEPT) === dept) && (!tag || !!x.tags?.includes(tag));
        })
        .map((x) => x.id)
    );
  }, [items, q, dept, tag, on]);
  return (
    <Shown.Provider value={shown}>
      <div className="filters" role="search">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
        {depts && (
          <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Lọc theo phòng ban">
            <option value="">Tất cả phòng ban</option>
            {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            {items.some((x) => !x.dept) && <option value={NO_DEPT}>Chưa xếp phòng ban</option>}
          </select>
        )}
        {tags && (
          <select value={tag} onChange={(e) => setTag(e.target.value)} aria-label={tagLabel}>
            <option value="">{tagLabel}</option>
            {tags.map((t) => <option key={t.id} value={t.id}>{t.name} ({items.filter((x) => x.tags?.includes(t.id)).length})</option>)}
          </select>
        )}
      </div>
      <div role="status">
        {shown && (
          <div className="acts pfound">
            <span>{shown.size ? <>Hiện <b>{shown.size}/{items.length}</b> {unit}</> : `Không có ${unit} nào khớp.`}</span>
            <button type="button" className="btn ghost sm" onClick={() => { setQ(""); setDept(""); setTag(""); }}>✕ Xóa bộ lọc</button>
          </div>
        )}
      </div>
      {children}
    </Shown.Provider>
  );
}

/** Một dòng bảng, tự ẩn khi không khớp bộ lọc */
export function FRow({ id, children }: { id: string; children: ReactNode }) {
  const shown = useContext(Shown);
  return !shown || shown.has(id) ? <tr>{children}</tr> : null;
}

/** Một khối, ẩn khi không có mục nào trong ids khớp bộ lọc. Chỉ ẩn, không gỡ, để không mất chữ đang gõ bên trong. */
export function FItem({ ids, children, className }: { ids: string[]; children: ReactNode; className?: string }) {
  const shown = useContext(Shown);
  return <div className={className} hidden={!!shown && !ids.some((id) => shown.has(id))}>{children}</div>;
}

export type Col = { label: string; num?: boolean; sort?: boolean; width?: string };
/** vals: giá trị để sắp xếp, cells: nội dung hiện ra, cls: kiểu chữ từng ô; cùng thứ tự với cols */
export type Row = { id: string; vals: (string | number | null)[]; cells: ReactNode[]; cls?: (string | undefined)[]; dim?: boolean };

/** Bảng bấm vào tên cột để sắp xếp (điện thoại: ô chọn Sắp xếp). Nằm trong ListScope thì lọc theo thanh lọc đó. */
export function DataTable({ cols, rows, empty, start = "Mặc định" }: { cols: Col[]; rows: Row[]; empty: string; start?: string }) {
  const shown = useContext(Shown);
  const [sort, setSort] = useState<{ i: number; dir: 1 | -1 } | null>(null);
  const list = useMemo(() => {
    const L = shown ? rows.filter((r) => shown.has(r.id)) : rows;
    if (!sort) return L;
    return [...L].sort((a, b) => {
      const x = a.vals[sort.i], y = b.vals[sort.i];
      // Ô trống luôn nằm cuối
      if (x === null || x === "") return y === null || y === "" ? 0 : 1;
      if (y === null || y === "") return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "vi", { numeric: true })) * sort.dir;
    });
  }, [rows, shown, sort]);
  if (!rows.length) return <p className="empty">{empty}</p>;
  // Cột số: bấm lần đầu xếp từ lớn xuống nhỏ
  const toggle = (i: number) => {
    const first = cols[i].num ? -1 : 1;
    setSort((s) => (!s || s.i !== i ? { i, dir: first } : s.dir === first ? { i, dir: first === 1 ? -1 : 1 } : null));
  };
  return (
    <>
      {rows.length > 1 && (
        <label className="sort-m">
          Sắp xếp:{" "}
          <select value={sort ? `${sort.i}:${sort.dir}` : ""} onChange={(e) => {
            const [i, d] = e.target.value.split(":");
            setSort(i ? { i: +i, dir: d === "-1" ? -1 : 1 } : null);
          }}>
            <option value="">{start}</option>
            {cols.flatMap((c, i) => (c.sort === false ? [] : [
              <option key={`${i}+`} value={`${i}:1`}>{c.label} ↑</option>,
              <option key={`${i}-`} value={`${i}:-1`}>{c.label} ↓</option>,
            ]))}
          </select>
        </label>
      )}
      <table className="stack">
        <thead>
          <tr>
            {cols.map((c, i) => {
              const on = sort?.i === i;
              return (
                <th key={i} className={c.num ? "num" : undefined} style={c.width ? { width: c.width } : undefined} aria-sort={c.sort === false ? undefined : on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                  {c.sort === false ? c.label : (
                    <button type="button" className="th-sort" onClick={() => toggle(i)} title="Bấm để sắp xếp">
                      {c.label} <span aria-hidden>{on ? (sort.dir === 1 ? "▲" : "▼") : "↕"}</span>
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id} style={r.dim ? { opacity: 0.5 } : undefined}>
              {cols.map((c, i) => <td key={i} data-l={c.label} className={[c.num && "num", r.cls?.[i]].filter(Boolean).join(" ") || undefined}>{r.cells[i]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
