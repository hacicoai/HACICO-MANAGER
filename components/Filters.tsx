"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import MultiSelect, { type Opt } from "@/components/MultiSelect";
import { STATUSES } from "@/lib/types";

// Mỗi ô lọc ghi trên địa chỉ trang, nhiều mục thì cách nhau bằng dấu phẩy: ?status=todo,doing
const KEYS = ["q", "user", "dept", "project", "status"] as const;
type Key = (typeof KEYS)[number];
type Filter = Record<Key, string>;
const read = (sp: { get: (k: string) => string | null }) => Object.fromEntries(KEYS.map((k) => [k, sp.get(k) ?? ""])) as Filter;
const same = (a: Filter, b: Filter) => KEYS.every((k) => a[k] === b[k]);

export default function Filters({
  departments,
  people,
  projects,
  meId,
}: {
  departments: Opt[];
  people: Opt[];
  projects: Opt[];
  meId: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  // Giữ lựa chọn trên máy để tích liền nhiều mục không phải chờ tải; ngừng tích một chút mới tải danh sách
  const [f, setF] = useState<Filter>(() => read(sp));
  const target = useRef(f); // bộ lọc đã ghi (hoặc đang chờ ghi) lên địa chỉ trang
  const sent = useRef<Filter[]>([]); // các lần ghi chưa thấy địa chỉ đổi theo
  const [tick, redraw] = useState(0);
  const left = useRef(0); // số lần còn được vẽ lại
  useEffect(() => {
    if (same(f, target.current)) return;
    const t = setTimeout(() => {
      target.current = f;
      sent.current.push(f);
      const n = new URLSearchParams(window.location.search); // giữ các tham số khác, VD dạng thẻ
      KEYS.forEach((k) => (f[k] ? n.set(k, f[k]) : n.delete(k)));
      router.replace(`${path}?${n.toString()}`, { scroll: false });
      left.current = 60;
      redraw((x) => x + 1);
    }, 350);
    return () => clearTimeout(t);
  }, [f, path, router]);
  // Next 15 đôi khi tải xong danh sách mới mà không vẽ lại; chạm vào trạng thái vài lần cho tới khi địa chỉ đổi theo
  useEffect(() => {
    if (!sent.current.length || left.current <= 0) return;
    const t = setTimeout(() => {
      left.current--;
      redraw((x) => x + 1);
    }, 250);
    return () => clearTimeout(t);
  }, [tick, sp]);
  // Địa chỉ đổi từ bên ngoài (VD bấm lại tab Công việc) thì theo địa chỉ mới
  useEffect(() => {
    const now = read(sp);
    const i = sent.current.findIndex((x) => same(x, now));
    if (i >= 0) sent.current.splice(0, i + 1);
    else if (!same(now, target.current)) {
      sent.current = [];
      target.current = now;
      setF(now);
    }
  }, [sp]);

  const sel = (k: Key, all: string, noun: string, options: Opt[]) => (
    <MultiSelect all={all} noun={noun} options={options} value={f[k] ? f[k].split(",") : []} onChange={(v) => setF((p) => ({ ...p, [k]: v.join(",") }))} />
  );
  return (
    <div className="filters">
      <input value={f.q} onChange={(e) => setF((p) => ({ ...p, q: e.target.value }))} placeholder="Tìm công việc…" aria-label="Tìm công việc" />
      {sel("user", "Tất cả nhân viên", "nhân viên", [{ id: meId, name: "★ Việc của tôi" }, ...people.filter((p) => p.id !== meId)])}
      {sel("dept", "Tất cả phòng ban", "phòng ban", departments)}
      {sel("project", "Tất cả dự án", "dự án", projects)}
      {sel("status", "Tất cả trạng thái", "trạng thái", [
        { id: "open", name: "Chưa hoàn thành" },
        { id: "overdue", name: "⚠ Quá hạn" },
        ...STATUSES.map((s) => ({ id: s.key, name: s.label })),
      ])}
    </div>
  );
}
