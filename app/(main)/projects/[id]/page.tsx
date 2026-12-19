import { notFound, redirect } from "next/navigation";
import { archiveProject, updateProject } from "@/app/actions";
import ProjectForm from "@/components/ProjectForm";
import { getLookups, getMe } from "@/lib/data";

export default async function EditProject({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ me, supabase }, lk] = await Promise.all([getMe(), getLookups()]);
  if (me.role === "staff") redirect("/projects");
  const p = lk.projects.find((x) => x.id === id);
  if (!p) notFound();
  const { data: v } = await supabase.from("project_viewers").select("user_id").eq("project_id", id);
  const viewers = (v ?? []).map((r: { user_id: string }) => r.user_id);
  return (
    <>
      <div className="head"><h1>Sửa công trình</h1></div>
      <ProjectForm action={updateProject.bind(null, id)} p={p} stages={lk.stages} workflows={lk.workflows} kinds={lk.kinds} people={lk.people} viewers={viewers} submitLabel="Lưu" />
      <form action={archiveProject.bind(null, id)}>
        <button className="btn ghost sm">Lưu trữ công trình (ẩn khỏi danh sách)</button>
      </form>
    </>
  );
}
