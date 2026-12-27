"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setTaskProgress, setTaskStatus } from "@/app/actions";
import type { Status } from "@/lib/types";

const STEPS: { key: Status; label: string }[] = [
  { key: "todo", label: "Giao việc" },
  { key: "accepted", label: "Nhận việc" },
  { key: "doing", label: "Đang làm" },
  { key: "review", label: "Chờ duyệt" },
  { key: "done", label: "Hoàn thành" },
];

/** Thanh quy trình giao việc và đúng các nút người đang xem được bấm ở bước hiện tại */
export default function TaskFlow({
  id,
  status,
  progress,
  note,
  doer,
  approver,
  doers,
  giver,
}: {
  id: string;
  status: Status;
  progress: number;
  note: string;
  doer: boolean;
  approver: boolean;
  doers: string; // tên những người phụ trách, trống = chưa giao ai
  giver: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState<Status | null>(null); // đang nhập lý do để chuyển sang bước này
  const [reason, setReason] = useState("");
  const [pct, setPct] = useState(progress);
  // Next 15 đôi khi nhận dữ liệu mới mà không vẽ lại: vẽ lại nhẹ vài lần sau khi bấm
  const [saved, setSaved] = useState(0);
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!saved) return;
    let n = 0;
    const timer = setInterval(() => {
      redraw((x) => x + 1);
      if (++n >= 15) clearInterval(timer);
    }, 400);
    return () => clearInterval(timer);
  }, [saved]);
  const go = (to: Status, why = "") =>
    start(async () => {
      try {
        const r = await setTaskStatus(id, to, why);
        setErr(r.ok ? "" : r.error ?? "Chưa lưu được, thử lại.");
        if (!r.ok) return;
        setAsk(null);
        setReason("");
        setSaved((x) => x + 1);
        router.refresh();
      } catch {
        setErr("Mất kết nối, chưa lưu được. Thử lại sau.");
      }
    });
  const saveProgress = () => start(() => setTaskProgress(id, pct));

  const at = STEPS.findIndex((s) => s.key === (status === "adjust" ? "accepted" : status));
  const btn = (to: Status, label: string, kind = "") => (
    <button key={to + label} type="button" className={`btn ${kind}`} disabled={pending} onClick={() => go(to)}>{label}</button>
  );
  const askBtn = (to: Status, label: string) => (
    <button key={to + label} type="button" className="btn ghost" disabled={pending} onClick={() => { setErr(""); setAsk(to); }}>{label}</button>
  );
  const who = doers || "người phụ trách";

  let hint = "";
  const acts: React.ReactNode[] = [];
  if (status === "todo") {
    hint = !doers ? "Chưa giao cho ai. Bấm Sửa để chọn người phụ trách."
      : doer ? "Xem kỹ yêu cầu và hạn. Đồng ý thì bấm Nhận việc, chưa hợp lý thì bấm Điều chỉnh phiếu để sửa."
      : `Đang chờ ${who} nhận việc.`;
    if (doer) acts.push(btn("accepted", "Nhận việc"));
  } else if (status === "accepted") {
    hint = doer ? "Bạn đã nhận việc. Bấm Bắt đầu làm khi vào việc." : `${who} đã nhận việc, chưa bắt đầu làm.`;
    if (doer) acts.push(btn("doing", "Bắt đầu làm"));
  } else if (status === "adjust") {
    hint = approver ? "Phiếu đã có phần sửa ở trên. Đồng ý thì việc sang Đang làm. Chưa đồng ý thì sửa lại và giao lại." : `Đang chờ ${giver} đồng ý.`;
    if (approver) acts.push(
      btn("doing", "Đồng ý"),
      <Link key="edit" href={`/tasks/${id}/edit`} className="btn ghost">Sửa và giao lại</Link>
    );
  } else if (status === "doing") {
    hint = !doer ? `${who} đang làm.` : approver ? "Làm xong thì bấm Báo xong, kiểm tra lại rồi bấm Hoàn thành." : `Làm xong thì bấm Báo xong để ${giver} duyệt.`;
    if (doer) acts.push(btn("review", "Báo xong"));
  } else if (status === "review") {
    hint = approver ? "Việc đã báo xong. Đạt thì bấm Hoàn thành, chưa đạt thì trả lại Đang làm kèm lý do." : `Đang chờ ${giver} duyệt.`;
    if (approver) acts.push(btn("done", "Hoàn thành"), askBtn("doing", "Trả lại"));
  } else if (approver) {
    acts.push(askBtn("doing", "Mở lại việc"));
  }
  // Người nhận sửa thẳng phiếu khi chưa bắt đầu làm (canAdjust)
  if (doer && !approver && (status === "todo" || status === "accepted")) {
    acts.push(<Link key="adjust" href={`/tasks/${id}/edit`} className="btn ghost">Điều chỉnh phiếu</Link>);
  }

  return (
    <div>
      <ol className="mflow" aria-label="Quy trình giao việc">
        {STEPS.map((s, i) => (
          <li key={s.key} className={i < at || status === "done" ? "done" : i === at ? status === "adjust" ? "now adj" : "now" : ""} aria-current={i === at ? "step" : undefined}>
            {status === "adjust" && i === at ? "Điều chỉnh" : s.label}
          </li>
        ))}
      </ol>
      {status === "adjust" && <p className="msg warn"><b>↩ Người nhận đã điều chỉnh:</b>{"\n"}{note}</p>}
      {status === "doing" && note && <p className="msg warn"><b>↩ Bị trả lại.</b> {note}</p>}
      {hint && <p style={{ margin: "8px 0" }}>{hint}</p>}
      {ask ? (
        <form
          className="f"
          onSubmit={(e) => {
            e.preventDefault();
            go(ask, reason);
          }}
        >
          <label>
            Lý do, cần làm lại gì? *
            <textarea rows={3} required autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: thiếu ảnh nghiệm thu tầng 2" />
          </label>
          <div className="acts">
            <button className="btn" disabled={pending || !reason.trim()}>{pending ? "Đang gửi…" : status === "done" ? "Mở lại việc" : "Trả lại việc"}</button>
            <button type="button" className="btn ghost" onClick={() => setAsk(null)}>Thôi</button>
          </div>
        </form>
      ) : (
        acts.length > 0 && <div className="acts" style={{ margin: "8px 0 12px" }}>{acts}</div>
      )}
      {status === "doing" && (doer || approver) && (
        <label className="lbl">
          Tiến độ: {pct}%
          <input type="range" min={0} max={100} step={10} value={pct} onChange={(e) => setPct(+e.target.value)} onPointerUp={saveProgress} onKeyUp={saveProgress} />
        </label>
      )}
      {err && <p className="msg err" role="alert">{err}</p>}
    </div>
  );
}
