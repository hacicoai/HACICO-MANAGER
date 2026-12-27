import Link from "next/link";
import { notFound } from "next/navigation";
import { updateTask } from "@/app/actions";
import TaskForm from "@/components/TaskForm";
import { getLookups, getMe } from "@/lib/data";
import { canAdjust, hasFlow, isApprover } from "@/lib/flow";
import { getGroups } from "@/lib/groups";
import type { Task } from "@/lib/types";

export default async function EditTask({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ supabase, me, can }, lk] = await Promise.all([getMe(), getLookups()]);
  const [{ data: task }, groups] = await Promise.all([supabase.from("tasks").select("*").eq("id", id).single<Task>(), getGroups(supabase)]);
  if (!task) notFound();
  const flow = hasFlow(task);
  const actor = { id: me.id, admin: me.role === "admin", manage: can("task.manage") };
  const adjusting = flow && canAdjust(task, actor);
  if (flow && !adjusting && !isApprover(task, actor)) {
    return <p className="msg">Bước này chỉ người giao việc hoặc quản lý mới sửa được phiếu. <Link href={`/tasks/${id}`}>Về trang công việc</Link></p>;
  }
  return (
    <>
      <div className="head"><h1>{adjusting ? "Điều chỉnh phiếu giao việc" : "Sửa công việc"}</h1></div>
      {task.status === "adjust" && <p className="msg warn"><b>↩ Người nhận đã điều chỉnh:</b>{"\n"}{task.status_note}</p>}
      {adjusting && <p className="msg">Sửa thẳng những chỗ chưa hợp lý. Lưu xong, việc sang trạng thái Điều chỉnh và người giao nhận thông báo để đồng ý.</p>}
      <TaskForm
        action={updateTask.bind(null, id)}
        task={task}
        departments={lk.departments}
        people={lk.people}
        projects={lk.projects}
        groups={groups}
        flow={flow}
        adjusting={adjusting}
        submitLabel={adjusting ? "Lưu điều chỉnh" : task.status === "adjust" ? "Lưu và giao lại" : "Lưu thay đổi"}
      />
    </>
  );
}
