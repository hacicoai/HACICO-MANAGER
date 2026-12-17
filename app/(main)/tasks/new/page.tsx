import { createTask } from "@/app/actions";
import TaskForm from "@/components/TaskForm";
import { getLookups, getMe } from "@/lib/data";
import { todayVN } from "@/lib/format";

export default async function NewTask({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  const [{ me }, lk] = await Promise.all([getMe(), getLookups()]);
  return (
    <>
      <div className="head"><h1>Giao việc mới</h1></div>
      <TaskForm
        action={createTask}
        departments={lk.departments}
        people={lk.people}
        projects={lk.projects}
        defaults={{ project_id: project ?? null, department_id: me.department_id, due_date: todayVN(7) }}
        submitLabel="Giao việc"
      />
    </>
  );
}
