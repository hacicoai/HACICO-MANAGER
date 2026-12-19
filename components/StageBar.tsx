"use client";
import { useOptimistic, useTransition } from "react";
import { setProjectStage } from "@/app/actions";
import { stagePct } from "@/lib/format";
import type { Stage } from "@/lib/types";

export default function StageBar({ projectId, stageId, stages, canEdit }: { projectId: string; stageId: string | null; stages: Stage[]; canEdit: boolean }) {
  const [cur, setCur] = useOptimistic(stageId);
  const [, start] = useTransition();
  const idx = stages.findIndex((s) => s.id === cur);
  const pct = stagePct(stages.length, idx);
  return (
    <>
    <div className="steps" role="group" aria-label="Giai đoạn">
      {stages.map((s, i) => (
        <button
          key={s.id}
          type="button"
          disabled={!canEdit}
          className={i < idx ? "done" : i === idx ? "now" : ""}
          onClick={() =>
            start(async () => {
              setCur(s.id);
              await setProjectStage(projectId, s.id);
            })
          }
        >
          {s.name}
        </button>
      ))}
    </div>
    <div className="track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Tiến độ theo quy trình">
      <i style={{ width: `${pct}%`, background: "#00875a" }} />
    </div>
    <div className="meta" style={{ marginTop: 4 }}>
      {idx >= 0 ? `Bước ${idx + 1}/${stages.length} · hoàn thành ${pct}% theo quy trình` : "Chưa chọn bước hiện tại"}
    </div>
    </>
  );
}

