import Link from "next/link";
import Board from "@/components/Board";
import Filters from "@/components/Filters";
import { PinScope } from "@/components/Pin";
import PinnedTasks, { type PinTask } from "@/components/PinnedTasks";
import TaskTable from "@/components/TaskTable";
import { getLookups, getMe } from "@/lib/data";
import { getPins } from "@/lib/pins";
import { getScores } from "@/lib/scores";
import { loadTasks, type TaskFilter } from "@/lib/tasks";
import { selfMadeIds, type Task } from "@/lib/types";

export default async function BoardPage({ searchParams }: { searchParams: Promise<TaskFilter & { view?: string }> }) {
  const f = await searchParams;
  const [{ me, supabase }, lk, tasks] = await Promise.all([getMe(), getLookups(), loadTasks(f)]);
  const people = Object.fromEntries(lk.people.map((p) => [p.id, p.full_name]));
  const projects = Object.fromEntries(lk.projects.map((p) => [p.id, p.name]));
  const kanban = f.view === "the";
  // Việc đã ghim: luôn hiện trên cùng (không phụ thuộc bộ lọc), theo thứ tự ưu tiên tự xếp
  const [pinIds, scores] = await Promise.all([getPins(supabase, "task"), getScores(supabase, me.role)]);
  const missing = (pinIds ?? []).filter((id) => !tasks.some((t) => t.id === id));
  const extra = missing.length ? (((await supabase.from("tasks").select("*").in("id", missing)).data ?? []) as Task[]) : [];
  // Chỉ gửi xuống trình duyệt vài trường cần cho danh sách ghim. Dạng bảng có nút ghim
  // ở mọi dòng nên gửi cả danh sách; dạng thẻ chỉ cần các việc đang ghim.
  const pool: PinTask[] = pinIds
    ? [...(kanban ? tasks.filter((t) => pinIds.includes(t.id)) : tasks), ...extra].map(({ id, title, assignee_id, assignee_ids, project_id, due_date, status, progress }) => ({ id, title, assignee_id, assignee_ids, project_id, due_date, status, progress }))
    : [];
  const selfMade = selfMadeIds([...tasks, ...extra], lk.people);
  const staff = me.role === "staff";
  const viewHref = (v: string) => {
    const n = new URLSearchParams(Object.entries(f).filter(([k, x]) => k !== "view" && typeof x === "string" && x) as [string, string][]);
    if (v) n.set("view", v);
    return `/?${n.toString()}`;
  };
  return (
    <PinScope task={pinIds}>
      <div className="head">
        <h1>Bảng công việc</h1>
        <div className="acts">
          {staff && <Link href="/tasks/new?self=1" className="btn lime">+ Tự tạo việc</Link>}
          <Link href="/tasks/new" className={staff ? "btn ghost" : "btn lime"}>+ Giao việc mới</Link>
        </div>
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
      <PinnedTasks pool={pool} people={people} projects={projects} selfMade={selfMade} />
      {kanban ? (
        <>
          <Board tasks={tasks} people={people} projects={projects} selfMade={selfMade} />
          <p style={{ color: "var(--mute)", fontSize: 13 }}>
            Kéo thả thẻ để đổi trạng thái (trên máy tính). Trên điện thoại, mở việc để đổi trạng thái. Cột Hoàn thành chỉ hiện việc xong trong 30 ngày qua.
          </p>
        </>
      ) : (
        <>
          <TaskTable tasks={tasks} people={people} projects={projects} selfMade={selfMade} canPin={!!pinIds} scores={scores} />
          {f.status !== "done" && f.status !== "failed" && (
            <p style={{ color: "var(--mute)", fontSize: 13 }}>Việc hoàn thành hoặc không hoàn thành chỉ hiện nếu đóng trong 30 ngày qua. Chọn đúng trạng thái đó ở bộ lọc để xem tất cả.</p>
          )}
        </>
      )}
      {staff ? (
        <Link href="/tasks/new?self=1" className="btn fab">+ Tự tạo việc</Link>
      ) : (
        <Link href="/tasks/new" className="btn fab" aria-label="Giao việc mới">+ Giao việc</Link>
      )}
    </PinScope>
  );
}
