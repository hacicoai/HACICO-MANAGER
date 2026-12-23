import MaterialForm from "@/components/MaterialForm";
import { getLookups } from "@/lib/data";

export default async function NewMaterial({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const [{ project }, lk] = await Promise.all([searchParams, getLookups()]);
  return (
    <>
      <div className="head"><h1>Đặt vật tư</h1></div>
      {project && !lk.projects.some((p) => p.id === project) && (
        <p className="msg">Bạn chưa được xem dự án vừa chọn nên phiếu đang để “Mua chung”. Nhờ Quản trị cấp quyền xem dự án nếu cần đặt cho dự án đó.</p>
      )}
      <MaterialForm projects={lk.projects.map((p) => ({ id: p.id, name: p.name }))} projectId={project} />
    </>
  );
}
