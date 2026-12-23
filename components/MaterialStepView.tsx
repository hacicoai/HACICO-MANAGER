import { fmtDate, fmtDateTime } from "@/lib/format";
import { FLOW, FLOW_WHO, flowIndex, fmtMoney, isFileOnly, itemsTotal, toFlow, type MaterialDetail } from "@/lib/materials";

const DONE = FLOW.length - 1;

/** Nội dung của một bước trên thanh quy trình. Chỉ để xem, không làm phiếu chuyển bước. */
export default function MaterialStepView({ m, at, onClose }: { m: MaterialDetail; at: number; onClose: () => void }) {
  const cur = flowIndex(m);
  const state = cur === DONE || at < cur ? "Đã xong" : m.cancelled ? "Phiếu đã hủy" : at === cur ? "Đang chờ làm" : "Chưa tới";
  // Bước Hoàn thành không có thao tác riêng: hiện lần xác nhận đủ giấy tờ
  const logs = m.logs.filter((l) => l.step === (at === DONE ? DONE - 1 : at) && (at !== DONE || cur === DONE));
  const files = m.files.filter((f) => toFlow(f.step) === at);
  const total = itemsTotal(m.items);
  const doers = m.stepDoers[at].join(", ");
  const facts: [string, string][] = [];
  if (at !== DONE) facts.push(["Người làm", at === 0 ? m.requester : doers ? `${doers} (được giao)` : FLOW_WHO[at]]);
  if (at === 0) {
    facts.push(["Vật tư", isFileOnly(m.items) ? "Theo tệp đính kèm" : `${m.items.length} loại`]);
    if (m.needed_date) facts.push(["Ngày cần", fmtDate(m.needed_date)]);
  }
  if (at >= 2 && at <= 4) {
    if (m.supplier) facts.push(["Nhà cung cấp", m.supplier]);
    if (total) facts.push(["Tổng tiền", fmtMoney(total)]);
  }
  if ((at === 5 || at === 6) && m.delivery_date) facts.push(["Dự kiến giao", fmtDate(m.delivery_date)]);
  return (
    <section className="panel mview" aria-label={`Bước ${FLOW[at].name}`}>
      <div className="head">
        <h2>{at + 1}. {FLOW[at].name} <span className="tag">{state}</span></h2>
        <button type="button" className="btn ghost sm" onClick={onClose}>✕ Đóng</button>
      </div>
      {facts.map(([k, v]) => <p key={k}><span>{k}:</span> <b>{v}</b></p>)}
      {logs.map((l) => (
        <div key={l.id} className="comment">
          <b>{l.action}</b>
          <div className="meta">{l.who} · {fmtDateTime(l.created_at)}</div>
          {l.note && <p style={{ whiteSpace: "pre-wrap" }}>{l.note}</p>}
        </div>
      ))}
      {!logs.length && <p className="meta">Chưa có thao tác nào ở bước này.</p>}
      {files.map((f) => (
        <div key={f.id} className="mfile">
          <a href={f.url ?? undefined} target="_blank" rel="noreferrer">{f.name}</a>
          <span className="meta">{fmtDateTime(f.created_at)}</span>
        </div>
      ))}
    </section>
  );
}
