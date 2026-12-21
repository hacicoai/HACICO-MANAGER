"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { STATUSES } from "@/lib/types";

type Opt = { id: string; name: string };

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
  const [q, setQ] = useState(sp.get("q") ?? "");
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp.toString());
    if (v) n.set(k, v);
    else n.delete(k);
    router.replace(`${path}?${n.toString()}`);
  };
  useEffect(() => {
    const t = setTimeout(() => {
      if ((sp.get("q") ?? "") !== q) set("q", q);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const sel = (k: string, all: string, opts: Opt[]) => (
    <select value={sp.get(k) ?? ""} onChange={(e) => set(k, e.target.value)} aria-label={all}>
      <option value="">{all}</option>
      {opts.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
  return (
    <div className="filters">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm công việc…" aria-label="Tìm công việc" />
      {sel("user", "Tất cả nhân viên", [{ id: meId, name: "★ Việc của tôi" }, ...people])}
      {sel("dept", "Tất cả phòng ban", departments)}
      {sel("project", "Tất cả công trình", projects)}
      {sel("status", "Tất cả trạng thái", [
        { id: "open", name: "Chưa hoàn thành" },
        { id: "overdue", name: "⚠ Quá hạn" },
        ...STATUSES.map((s) => ({ id: s.key, name: s.label })),
      ])}
    </div>
  );
}
