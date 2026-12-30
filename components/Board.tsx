"use client";
import { useOptimistic, useTransition } from "react";
import { setTaskStatus } from "@/app/actions";
import TaskCard from "@/components/TaskCard";
import { hasFlow } from "@/lib/flow";
import { assigneesOf, STATUSES, type Status, type Task } from "@/lib/types";

export default function Board({
  tasks,
  people,
  projects,
  selfMade,
}: {
  tasks: Task[];
  people: Record<string, string>;
  projects: Record<string, string>;
  selfMade: string[];
}) {
  const [list, move] = useOptimistic(tasks, (cur, m: { id: string; status: Status }) =>
    cur.map((t) => (t.id === m.id ? { ...t, status: m.status } : t))
  );
  const [, start] = useTransition();
  const drop = (status: Status) => (e: React.DragEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.remove("over");
    const id = e.dataTransfer.getData("text/task");
    if (!id) return;
    start(async () => {
      move({ id, status });
      const r = await setTaskStatus(id, status);
      if (!r.ok) window.alert(r.error);
    });
  };
  // Cột Điều chỉnh, Không hoàn thành chỉ hiện khi có việc như vậy; cột Đã nhận chỉ có khi đã chạy SQL 016
  const cols = STATUSES.filter((s) =>
    s.key === "adjust" || s.key === "failed" ? list.some((t) => t.status === s.key) : s.key !== "accepted" || list.some(hasFlow)
  );
  return (
    <div className="board" style={{ "--n": cols.length } as React.CSSProperties}>
      {cols.map((s) => {
        const L = list
          .filter((t) => t.status === s.key)
          .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
        return (
          <section
            key={s.key}
            className="col"
            onDragOver={(e) => {
              e.preventDefault();
              e.currentTarget.classList.add("over");
            }}
            onDragLeave={(e) => e.currentTarget.classList.remove("over")}
            onDrop={drop(s.key)}
          >
            <h3>
              {s.label}
              <span>{L.length}</span>
            </h3>
            {L.map((t) => (
              <TaskCard
                key={t.id}
                t={t}
                assignees={assigneesOf(t).map((id) => people[id]).filter(Boolean)}
                giver={t.created_by && !assigneesOf(t).includes(t.created_by) ? people[t.created_by] : undefined}
                project={t.project_id ? projects[t.project_id] : undefined}
                selfMade={selfMade.includes(t.id)}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/task", t.id)}
              />
            ))}
          </section>
        );
      })}
    </div>
  );
}
