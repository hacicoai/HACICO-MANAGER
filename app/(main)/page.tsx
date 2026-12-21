import Link from "next/link";
import Board from "@/components/Board";
import Filters from "@/components/Filters";
import TaskTable from "@/components/TaskTable";
import { getLookups, getMe } from "@/lib/data";
import { loadTasks, type TaskFilter } from "@/lib/tasks";

export default async function BoardPage({ searchParams }: { searchParams: Promise<TaskFilter & { view?: string }> }) {
  const f = await searchParams;
  const [{ me }, lk, tasks] = await Promise.all([getMe(), getLookups(), loadTasks(f)]);
  const people = Object.fromEntries(lk.people.map((p) => [p.id, p.full_name]));
  const projects = Object.fromEntries(lk.projects.map((p) => [p.id, p.name]));
  const kanban = f.view === "the";
  const viewHref = (v: string) => {
    const n = new URLSearchParams(Object.entries(f).filter(([k, x]) => k !== "view" && typeof x === "string" && x) as [string, string][]);
    if (v) n.set("view", v);
    return `/?${n.toString()}`;
  };
  return (
    <>
      <div className="head">
        <h1>Bảng công việc</h1>
        <Link href="/tasks/new" className="btn lime">+ Giao việc mới</Link>
      </div>
      <Filters
        meId={me.id}
        departments={lk.departments}
        people={lk.people.filter((p) => p.active).map((p) => ({ id: p.id, name: p.full_name }))}
        projects={lk.projects}
      />
      <div className="acts" style={{ marginBottom: 10 }}>
        <Link href={viewHref("")} className={kanban ? "btn ghost sm" : "btn sm"} aria-current={!kanban ? "true" : undefined}>Dạng bảng</Link>
        <Link href={viewHref("the")} className={kanban ? "btn sm" : "btn ghost sm"} aria-current={kanban ? "true" : undefined}>Dạng thẻ (kéo thả)</Link>
      </div>
      {kanban ? (
        <>
          <Board tasks={tasks} people={people} projects={projects} />
          <p style={{ color: "var(--mute)", fontSize: 13 }}>
            Kéo thả thẻ để đổi trạng thái (trên máy tính). Trên điện thoại, mở việc để đổi trạng thái. Cột Hoàn thành chỉ hiện việc xong trong 30 ngày qua.
          </p>
        </>
      ) : (
        <>
          <TaskTable tasks={tasks} people={people} projects={projects} />
          {f.status !== "done" && (
            <p style={{ color: "var(--mute)", fontSize: 13 }}>Việc đã hoàn thành chỉ hiện những việc xong trong 30 ngày qua. Chọn trạng thái “Hoàn thành” để xem tất cả.</p>
          )}
        </>
      )}
      <Link href="/tasks/new" className="btn fab" aria-label="Giao việc mới">+ Giao việc</Link>
    </>
  );
}
