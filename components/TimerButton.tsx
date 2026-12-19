"use client";
import { useEffect, useState, useTransition } from "react";
import { startTimer, stopTimer } from "@/app/actions";
import { fmtClock } from "@/lib/timelog";

/** Đồng hồ chạy từ một thời điểm */
export function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{now == null ? "…" : fmtClock((now - Date.parse(since)) / 1000)}</span>;
}

/**
 * Nút Bắt đầu / Dừng bấm giờ cho một công việc.
 * running: lần bấm giờ đang chạy của người dùng (có thể của việc khác).
 */
export default function TimerButton({
  taskId,
  running,
  big,
}: {
  taskId: string;
  running: { task_id: string; started_at: string; title: string } | null;
  big?: boolean;
}) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const mine = running?.task_id === taskId;
  const go = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      setErr(r.ok ? "" : r.error ?? "Có lỗi, thử lại.");
    });
  return (
    <span style={{ display: "inline-grid", gap: 6, justifyItems: big ? "center" : "start" }}>
      {mine ? (
        <button type="button" className={`btn danger ${big ? "big-btn" : "sm"}`} disabled={pending} onClick={() => go(stopTimer)}>
          ■ Dừng{big ? null : <> · <Elapsed since={running.started_at} /></>}
        </button>
      ) : (
        <button
          type="button"
          className={`btn ${big ? "big-btn" : "sm"}`}
          disabled={pending}
          title={running ? `Bấm Bắt đầu sẽ dừng việc đang chạy: ${running.title}` : "Bấm để ghi giờ cho việc này"}
          onClick={() => go(() => startTimer(taskId))}
        >
          ▶ Bắt đầu
        </button>
      )}
      {!mine && running && big && <small className="meta">Đang chạy việc khác: {running.title}. Bấm Bắt đầu sẽ dừng việc đó.</small>}
      {err && <small className="msg err">{err}</small>}
    </span>
  );
}

/** Dải nhỏ dưới thanh menu: đang bấm giờ việc gì */
export function RunningStrip({ running }: { running: { task_id: string; started_at: string; title: string } }) {
  const [pending, start] = useTransition();
  return (
    <div className="runstrip">
      <div className="wrap">
        <span>⏱</span>
        <a href={`/tasks/${running.task_id}`}>{running.title || "Công việc"}</a>
        <b><Elapsed since={running.started_at} /></b>
        <button type="button" className="btn danger sm" disabled={pending} onClick={() => start(async () => void (await stopTimer()))}>
          ■ Dừng
        </button>
      </div>
    </div>
  );
}
