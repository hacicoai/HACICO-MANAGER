"use client";
import Link from "next/link";
import { PinButton, PinMove, usePins } from "@/components/Pin";
import SelfTag from "@/components/SelfTag";
import { fmtDate, isLate } from "@/lib/format";
import { assigneesOf, STATUSES, type Task } from "@/lib/types";

export type PinTask = Pick<Task, "id" | "title" | "assignee_id" | "assignee_ids" | "project_id" | "due_date" | "status" | "progress">;

// Danh sách việc đã ghim, hiện trên cùng bảng công việc; ↑ ↓ để xếp ưu tiên.
export default function PinnedTasks({ pool, people, projects, selfMade }: { pool: PinTask[]; people: Record<string, string>; projects: Record<string, string>; selfMade: string[] }) {
  const ids = usePins("task");
  const tasks = ids.map((id) => pool.find((t) => t.id === id)).filter((t): t is PinTask => !!t);
  if (!tasks.length) return null;
  return (
    <section className="panel pinned" style={{ overflowX: "auto" }}>
      <h2 style={{ marginTop: 0 }}>★ Việc đã ghim ({tasks.length})</h2>
      <table className="stack">
        <thead>
          <tr>
            <th>Ưu tiên</th><th>Tên công việc</th><th>Người thực hiện</th><th>Dự án</th>
            <th>Kết thúc</th><th>Trạng thái</th><th>Hoàn thành</th><th>Xếp</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t, i) => {
            const st = STATUSES.find((s) => s.key === t.status);
            const pct = t.status === "done" ? 100 : t.progress ?? 0;
            return (
              <tr key={t.id} style={t.status === "done" ? { opacity: 0.6 } : undefined}>
                <td data-l="Ưu tiên"><b>{i + 1}</b></td>
                <td data-l="Công việc">
                  <span className="ttl">
                    <PinButton kind="task" id={t.id} />
                    <Link href={`/tasks/${t.id}`}>{t.title}</Link>
                    {selfMade.includes(t.id) && <SelfTag />}
                  </span>
                </td>
                <td data-l="Thực hiện">{assigneesOf(t).map((id) => people[id]).filter(Boolean).join(", ") || "—"}</td>
                <td data-l="Dự án">{(t.project_id && projects[t.project_id]) || "—"}</td>
                <td data-l="Kết thúc" className={t.status !== "done" && isLate(t) ? "late" : ""}>{t.due_date ? fmtDate(t.due_date) : "—"}</td>
                <td data-l="Trạng thái">{st?.label}</td>
                <td data-l="Hoàn thành"><b>{pct}%</b></td>
                <td data-l="Xếp"><PinMove kind="task" id={t.id} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
