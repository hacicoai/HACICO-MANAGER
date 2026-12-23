import Link from "next/link";
import MaterialList from "@/components/MaterialList";
import { loadMaterials } from "@/lib/materials-data";
import { getLookups } from "@/lib/data";

export default async function Materials({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  const [list, lk] = await Promise.all([loadMaterials(project), getLookups()]);
  if (!list) {
    return (
      <>
        <div className="head"><h1>Vật tư</h1></div>
        <div className="panel">
          <p className="msg err">
            Tab Vật tư chưa bật. Giám đốc mở Supabase → SQL Editor, dán nội dung file <b>013_vat_tu.sql</b> rồi bấm Run.
          </p>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="head">
        <h1>Vật tư</h1>
        <Link href={project ? `/materials/new?project=${project}` : "/materials/new"} className="btn lime">+ Đặt vật tư</Link>
      </div>
      <MaterialList key={project ?? ""} list={list} project={project ?? ""} projects={lk.projects.map((p) => ({ id: p.id, name: p.name }))} />
    </>
  );
}
