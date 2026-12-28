"use client";
import { useOptimistic, useState, useTransition } from "react";
import { setTaskProgress, setTaskStatus } from "@/app/actions";
import { STATUSES, type Status } from "@/lib/types";

export default function TaskQuick({ id, status, progress, canEdit }: { id: string; status: Status; progress: number; canEdit: boolean }) {
  const [pending, start] = useTransition();
  // đổi màu nút ngay khi bấm, không chờ máy chủ trả lời
  const [shown, setShown] = useOptimistic(status);
  const [pct, setPct] = useState(progress);
  const [err, setErr] = useState("");
  return (
    <div>
      <div className="steps" role="group" aria-label="Trạng thái">
        {STATUSES.filter((s) => ["todo", "doing", "review", "done"].includes(s.key)).map((s) => (
          <button
            key={s.key}
            type="button"
            className={s.key === shown ? "now" : ""}
            disabled={!canEdit || pending}
            style={{ minHeight: 40, fontSize: 14 }}
            onClick={() =>
              start(async () => {
                setShown(s.key);
                const r = await setTaskStatus(id, s.key);
                setErr(r.ok ? "" : r.error ?? "");
              })
            }
          >
            {s.label}
          </button>
        ))}
      </div>
      {canEdit && shown !== "done" && (
        <label className="lbl">
          Tiến độ: {pct}%
          <input
            type="range"
            min={0}
            max={100}
            step={10}
            value={pct}
            onChange={(e) => setPct(+e.target.value)}
            onPointerUp={() => start(() => setTaskProgress(id, pct))}
            onKeyUp={() => start(() => setTaskProgress(id, pct))}
          />
        </label>
      )}
      {err && <p className="msg err">{err}</p>}
    </div>
  );
}
