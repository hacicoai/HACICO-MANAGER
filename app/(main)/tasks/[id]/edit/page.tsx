import { notFound } from "next/navigation";
import { updateTask } from "@/app/actions";
import TaskForm from "@/components/TaskForm";
import { getLookups, getMe } from "@/lib/data";
import type { Task } from "@/lib/types";

export default async function EditTask({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ supabase }, lk] = await Promise.all([getMe(), getLookups()]);
  const { data: task } = await supabase.from("tasks").select("*").eq("id", id).single<Task>();
  if (!task) notFound();
  return (
    <>
      <div className="head"><h1>Sửa công việc</h1></div>
      <TaskForm
        action={updateTask.bind(null, id)}
        task={task}
        departments={lk.departments}
        people={lk.people}
        projects={lk.projects}
        submitLabel="Lưu thay đổi"
      />
    </>
  );
}
