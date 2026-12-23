"use client";
import Link from "next/link";
import { useState } from "react";
import MaterialSteps from "@/components/MaterialSteps";
import { fmtDate, todayVN } from "@/lib/format";
import { fmtMoney, isFileOnly, itemsTotal, materialCode, MATERIAL_LIMIT, FLOW, flowIndex, STEP, type MaterialView } from "@/lib/materials";

type Tab = "all" | "mine" | "cancelled" | number;

/** Danh sách phiếu vật tư: lọc theo dự án, theo bước, theo phiếu đang chờ mình */
export default function MaterialList({ list, project, projects }: { list: MaterialView[]; project: string; projects: { id: string; name: string }[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const match = (m: MaterialView, t: Tab) =>
    t === "cancelled" ? m.cancelled : !m.cancelled && (t === "all" || (t === "mine" ? m.mine : flowIndex(m) === t));
  const count = (t: Tab) => list.filter((m) => match(m, t)).length;
  const tabs: { key: Tab; label: string }[] = [
    { key: "all", label: "Tất cả" },
    { key: "mine", label: "Chờ tôi xử lý" },
    ...FLOW.map((s, i) => ({ key: i, label: i === STEP.request ? "Bị trả lại" : s.name })),
    { key: "cancelled", label: "Đã hủy" },
  ];
  // Phiếu chờ mình lên đầu, phiếu đã xong xuống cuối
  const rank = (m: MaterialView) => (m.mine ? 0 : m.step === STEP.done ? 2 : 1);
  const shown = list.filter((m) => match(m, tab)).sort((a, b) => rank(a) - rank(b));
  const known = projects.some((p) => p.id === project);
  return (
    <>
      <div className="filters">
        <select aria-label="Dự án" value={project} onChange={(e) => window.location.assign(e.target.value ? `/materials?project=${e.target.value}` : "/materials")}>
          <option value="">Mọi dự án</option>
          {project && !known && <option value={project}>{list[0]?.project || "Dự án đang chọn"}</option>}
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {known && <Link href={`/projects#${project}`} className="btn ghost">← Về dự án</Link>}
      </div>
      <div className="tabs taskbar">
        {tabs.map((t) => {
          const n = count(t.key);
          return (
            <button key={t.key} type="button" aria-pressed={tab === t.key} className={tab === t.key ? "btn sm" : "btn ghost sm"} onClick={() => setTab(t.key)}>
              {t.label}{n > 0 && ` (${n})`}
            </button>
          );
        })}
      </div>
      {shown.map((m) => {
        const total = itemsTotal(m.items);
        const late = !m.cancelled && m.step < STEP.papers && !!m.needed_date && m.needed_date < todayVN();
        return (
          <Link key={m.id} href={`/materials/${m.id}`} className={`panel mcard${m.mine ? " mine" : ""}`}>
            <div className="mcard-head">
              <strong>{materialCode(m.no)} · {m.title}</strong>
              {m.cancelled ? <span className="tag">Đã hủy</span> : m.mine && <span className="tag pri-normal">Chờ bạn xử lý</span>}
            </div>
            <div className="meta">
              <span className="tag">{m.project || "Mua chung"}</span>
              <span>{isFileOnly(m.items) ? "Theo tệp đính kèm" : `${m.items.length} loại vật tư`}</span>
              {total > 0 && <b>{fmtMoney(total)}</b>}
              <span>· {m.requester} đặt {fmtDate(m.created_at)}</span>
              {m.doerNames.length > 0 && <span>· Giao cho {m.doerNames.join(", ")}</span>}
              {m.needed_date && <span className={late ? "late" : ""}>· Cần {fmtDate(m.needed_date)}{late && " (trễ)"}</span>}
            </div>
            <MaterialSteps at={flowIndex(m)} cancelled={m.cancelled} />
          </Link>
        );
      })}
      {!shown.length && <p className="empty">{tab === "all" ? "Chưa có phiếu vật tư nào. Bấm “+ Đặt vật tư” để tạo phiếu đầu tiên." : "Không có phiếu nào ở mục này."}</p>}
      {list.length >= MATERIAL_LIMIT && <p className="meta">Chỉ hiện {MATERIAL_LIMIT} phiếu gần nhất. Chọn dự án để xem các phiếu cũ hơn.</p>}
    </>
  );
}
