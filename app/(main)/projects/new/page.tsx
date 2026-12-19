import { redirect } from "next/navigation";
import { createProject } from "@/app/actions";
import ProjectForm from "@/components/ProjectForm";
import { getLookups, getMe } from "@/lib/data";

export default async function NewProject() {
  const [{ me }, lk] = await Promise.all([getMe(), getLookups()]);
  if (me.role === "staff") redirect("/projects");
  return (
    <>
      <div className="head"><h1>Thêm công trình</h1></div>
      <ProjectForm action={createProject} stages={lk.stages} workflows={lk.workflows} kinds={lk.kinds} people={lk.people} submitLabel="Tạo công trình" />
    </>
  );
}
