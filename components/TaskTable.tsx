import Link from "next/link";
import { PinButton } from "@/components/Pin";
import { fmtDate, isLate } from "@/lib/format";
import { assigneesOf, STATUSES, type Task } from "@/lib/types";

export default function TaskTable({ tasks, people, projects, canPin }: { tasks: Task[]; people: Record<string, string>; projects: Record<string, string>; canPin?: boolean }) {
  if (!tasks.length) return <p className="empty">Không có công việc nào.</p>;
  return (
    <section className="panel" style={{ overflowX: "auto" }}>
      <table className="stack">
        <thead>
          <tr>
            <th>STT</th><th>Tên công việc</th><th>Người thực hiện</th><th>Dự án</th>
            <th>Bắt đầu</th><th>Kết thúc</th><th>Trạng thái</th><th>Tỉ lệ hoàn thành</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t, i) => {
            const st = STATUSES.find((s) => s.key === t.status);
            const pct = t.status === "done" ? 100 : t.progress ?? 0;
            return (
              <tr key={t.id}>
                <td data-l="STT">{i + 1}</td>
                <td data-l="Công việc">
                  <span className="ttl">
                    {canPin && <PinButton kind="task" id={t.id} />}
                    <Link href={`/tasks/${t.id}`}>{t.title}</Link>
                  </span>
                </td>
                <td data-l="Thực hiện">{assigneesOf(t).map((id) => people[id]).filter(Boolean).join(", ") || "—"}</td>
                <td data-l="Dự án">{(t.project_id && projects[t.project_id]) || "—"}</td>
                <td data-l="Bắt đầu">{t.start_date ? fmtDate(t.start_date) : "—"}</td>
                <td data-l="Kết thúc" className={isLate(t) ? "late" : ""}>{t.due_date ? fmtDate(t.due_date) : "—"}</td>
                <td data-l="Trạng thái">
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <i style={{ width: 8, height: 8, borderRadius: "50%", background: st?.color, display: "inline-block" }} />
                    {st?.label}
                  </span>
                </td>
                <td data-l="Hoàn thành">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className="track" style={{ height: 8, width: 70, flex: "none" }}>
                      <i style={{ width: `${pct}%`, background: "#00875a" }} />
                    </div>
                    <b>{pct}%</b>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
