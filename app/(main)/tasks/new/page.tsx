import { createTask } from "@/app/actions";
import Link from "next/link";
import TaskForm from "@/components/TaskForm";
import { getLookups, getMe } from "@/lib/data";
import { isApprover } from "@/lib/flow";
import { assigneesOf, type Task } from "@/lib/types";
import { flowReady } from "@/lib/flow-data";
import { getGroups } from "@/lib/groups";
import { todayVN } from "@/lib/format";

export default async function NewTask({ searchParams }: { searchParams: Promise<{ project?: string; group?: string; self?: string; from?: string }> }) {
  const { project, group, self, from } = await searchParams;
  const [{ me, supabase, can }, lk] = await Promise.all([getMe(), getLookups()]);
  const [groups, flow] = await Promise.all([getGroups(supabase), flowReady(supabase)]);
  // Giao lại một việc không hoàn thành: điền sẵn nội dung cũ, chọn người mới
  const { data: old } = from ? await supabase.from("tasks").select("*").eq("id", from).maybeSingle<Task>() : { data: null };
  if (from && (!old || old.status !== "failed" || old.reassigned_to || !isApprover(old, { id: me.id, admin: me.role === "admin", manage: can("task.manage") }))) {
    return <p className="msg">Việc này không giao lại được, hoặc đã giao cho người khác rồi. <Link href={`/tasks/${from}`}>Về trang công việc</Link></p>;
  }
  const oldName = old && assigneesOf(old).map((id) => lk.people.find((p) => p.id === id)?.full_name).filter(Boolean).join(", ");
  return (
    <>
      <div className="head"><h1>{old ? "Giao cho người khác" : self ? "Tự tạo việc" : "Giao việc mới"}</h1></div>
      {old && <p className="msg">Chọn người nhận mới và xem lại hạn. Người mới bắt đầu từ bước Nhận việc; lần không hoàn thành vẫn ghi cho {oldName || "người cũ"}.</p>}
      {self && <p className="msg">Việc này do bạn làm, làm xong bạn tự bấm Hoàn thành, không phải chờ người khác duyệt. Quản trị sẽ thấy ký hiệu “Tự tạo” cạnh tên việc.</p>}
      <TaskForm
        action={createTask}
        departments={lk.departments}
        people={lk.people}
        projects={lk.projects}
        groups={groups}
        fromTask={old?.id}
        defaults={old ? { title: old.title, description: old.description, project_id: old.project_id, group_id: old.group_id, department_id: old.department_id, priority: old.priority, estimate_hours: old.estimate_hours, due_date: old.due_date && old.due_date >= todayVN() ? old.due_date : todayVN(7) } : { project_id: project ?? null, group_id: group ?? null, department_id: me.department_id, due_date: todayVN(7) }}
        selfId={self ? me.id : undefined}
        flow={flow}
        submitLabel={self ? "Tạo việc" : "Giao việc"}
      />
    </>
  );
}
