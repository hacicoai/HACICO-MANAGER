"use client";
import { useOptimistic, useTransition } from "react";
import { setProjectStage } from "@/app/actions";
import type { Stage } from "@/lib/types";

export default function StageBar({ projectId, stageId, stages, canEdit }: { projectId: string; stageId: string | null; stages: Stage[]; canEdit: boolean }) {
  const [cur, setCur] = useOptimistic(stageId);
  const [, start] = useTransition();
  const idx = stages.findIndex((s) => s.id === cur);
  return (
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
  );
}

