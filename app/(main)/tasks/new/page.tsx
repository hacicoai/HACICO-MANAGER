import { createTask } from "@/app/actions";
import TaskForm from "@/components/TaskForm";
import { getLookups, getMe } from "@/lib/data";
import { flowReady } from "@/lib/flow-data";
import { getGroups } from "@/lib/groups";
import { todayVN } from "@/lib/format";

export default async function NewTask({ searchParams }: { searchParams: Promise<{ project?: string; group?: string; self?: string }> }) {
  const { project, group, self } = await searchParams;
  const [{ me, supabase }, lk] = await Promise.all([getMe(), getLookups()]);
  const [groups, flow] = await Promise.all([getGroups(supabase), flowReady(supabase)]);
  return (
    <>
      <div className="head"><h1>{self ? "Tự tạo việc" : "Giao việc mới"}</h1></div>
      {self && <p className="msg">Việc này do bạn làm, làm xong bạn tự bấm Hoàn thành, không phải chờ người khác duyệt. Quản trị sẽ thấy ký hiệu “Tự tạo” cạnh tên việc.</p>}
      <TaskForm
        action={createTask}
        departments={lk.departments}
        people={lk.people}
        projects={lk.projects}
        groups={groups}
        defaults={{ project_id: project ?? null, group_id: group ?? null, department_id: me.department_id, due_date: todayVN(7) }}
        selfId={self ? me.id : undefined}
        flow={flow}
        submitLabel={self ? "Tạo việc" : "Giao việc"}
      />
    </>
  );
}
