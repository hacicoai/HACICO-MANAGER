import Link from "next/link";
import Board from "@/components/Board";
import Filters from "@/components/Filters";
import { getLookups, getMe } from "@/lib/data";
import { loadTasks, type TaskFilter } from "@/lib/tasks";

export default async function BoardPage({ searchParams }: { searchParams: Promise<TaskFilter> }) {
  const f = await searchParams;
  const [{ me }, lk, tasks] = await Promise.all([getMe(), getLookups(), loadTasks(f)]);
  const people = Object.fromEntries(lk.people.map((p) => [p.id, p.full_name]));
  const projects = Object.fromEntries(lk.projects.map((p) => [p.id, p.name]));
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
      <Board tasks={tasks} people={people} projects={projects} />
      <p style={{ color: "var(--mute)", fontSize: 13 }}>
        Kéo thả thẻ để đổi trạng thái (trên máy tính). Trên điện thoại, mở việc để đổi trạng thái. Cột Hoàn thành chỉ hiện việc xong trong 30 ngày qua.
      </p>
      <Link href="/tasks/new" className="btn fab" aria-label="Giao việc mới">+ Giao việc</Link>
    </>
  );
}
