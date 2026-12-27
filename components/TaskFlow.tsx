"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setTaskProgress, setTaskScore, setTaskStatus } from "@/app/actions";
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
  score,
  reassigned,
}: {
  id: string;
  status: Status;
  progress: number;
  note: string;
  doer: boolean;
  approver: boolean;
  doers: string; // tên những người phụ trách, trống = chưa giao ai
  giver: string;
  /** Điểm và ghi chú: chỉ có khi người xem được chấm (canScore) */
  /** Việc không hoàn thành này đã giao cho người khác */
  reassigned: boolean;
  score?: { score: number | null; note: string; by: string };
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
        const bad = await saveScore(); // điểm đang nhập dở thì lưu luôn
        if (bad) return setErr(bad);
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
  // Điểm: chấm ngay lúc duyệt hoặc chấm sau khi việc đã đóng
  const showScore = !!score && ["review", "done", "failed"].includes(status);
  const [mark, setMark] = useState(score?.score == null ? "" : String(score.score));
  const [memo, setMemo] = useState(score?.note ?? "");
  const [stored, setStored] = useState({ mark, memo });
  const dirty = mark !== stored.mark || memo !== stored.memo;
  const saveScore = async (): Promise<string> => {
    if (!showScore || !dirty) return "";
    const v = mark.trim() === "" ? null : Number(mark.replace(",", "."));
    if (v !== null && !(v >= 0 && v <= 10)) return "Điểm phải từ 0 đến 10.";
    const r = await setTaskScore(id, v, memo);
    if (r.ok) setStored({ mark, memo });
    return r.ok ? "" : r.error ?? "Chưa lưu được điểm, thử lại.";
  };
  const saveProgress = () => start(() => setTaskProgress(id, pct));

  const at = STEPS.findIndex((s) => s.key === (status === "adjust" ? "accepted" : status === "failed" ? "done" : status));
  const odd = status === "adjust" ? "Điều chỉnh" : status === "failed" ? "Không hoàn thành" : ""; // bước rẽ nhánh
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
    if (approver) acts.push(askBtn("failed", "Không hoàn thành"));
  } else if (status === "review") {
    hint = approver ? "Việc đã báo xong. Đạt thì bấm Hoàn thành, chưa đạt thì Trả lại để làm tiếp. Bấm Không hoàn thành để đóng việc mà không đạt." : `Đang chờ ${giver} duyệt.`;
    if (approver) acts.push(btn("done", "Hoàn thành"), askBtn("failed", "Không hoàn thành"), askBtn("doing", "Trả lại"));
  } else if (approver && !reassigned) {
    if (status === "failed") acts.push(<Link key="give" href={`/tasks/new?from=${id}`} className="btn">Giao cho người khác</Link>);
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
          <li key={s.key} className={i < at || status === "done" ? "done" : i === at ? odd ? "now adj" : "now" : ""} aria-current={i === at ? "step" : undefined}>
            {odd && i === at ? odd : s.label}
          </li>
        ))}
      </ol>
      {status === "adjust" && <p className="msg warn"><b>↩ Người nhận đã điều chỉnh:</b>{"\n"}{note}</p>}
      {status === "doing" && note && <p className="msg warn"><b>↩ Bị trả lại.</b> {note}</p>}
      {status === "failed" && <p className="msg err" style={{ whiteSpace: "pre-wrap" }}><b>Không hoàn thành.</b> {note}</p>}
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
            {ask === "failed" ? "Lý do không hoàn thành *" : "Lý do, cần làm lại gì? *"}
            <textarea rows={3} required autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={ask === "failed" ? "VD: chủ đầu tư dừng hạng mục này" : "VD: thiếu ảnh nghiệm thu tầng 2"} />
          </label>
          <div className="acts">
            <button className="btn" disabled={pending || !reason.trim()}>{pending ? "Đang gửi…" : ask === "failed" ? "Đóng việc, không hoàn thành" : status !== "review" ? "Mở lại việc" : "Trả lại việc"}</button>
            <button type="button" className="btn ghost" onClick={() => setAsk(null)}>Thôi</button>
          </div>
        </form>
      ) : (
        acts.length > 0 && <div className="acts" style={{ margin: "8px 0 12px" }}>{acts}</div>
      )}
      {showScore && (
        <div className="scorebox">
          <label>
            Chấm điểm (0–10)
            <input type="number" min={0} max={10} step={0.5} inputMode="decimal" value={mark} onChange={(e) => setMark(e.target.value)} />
          </label>
          <label className="memo">
            Ghi chú
            <textarea rows={2} value={memo} onChange={(e) => setMemo(e.target.value)} />
          </label>
          <button type="button" className="btn ghost sm" disabled={pending || !dirty} onClick={() => start(async () => setErr(await saveScore()))}>
            {!dirty && (stored.mark || stored.memo) ? "✓ Đã lưu" : "Lưu điểm, ghi chú"}
          </button>
          <small className="meta">Chỉ Quản trị và trưởng phòng thấy mục này.{score?.by ? ` Người chấm gần nhất: ${score.by}.` : ""}</small>
        </div>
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
