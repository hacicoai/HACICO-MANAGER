import Link from "next/link";
import { redirect } from "next/navigation";
import { saveDepartment, saveStage } from "@/app/actions";
import NewEmployeeForm from "@/components/NewEmployeeForm";
import { getLookups, getMe } from "@/lib/data";
import { ROLES } from "@/lib/types";

function ListEditor({ title, items, action, hint }: { title: string; items: { id: string; name: string; position: number }[]; action: (f: FormData) => Promise<void>; hint: string }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p className="meta" style={{ marginTop: -6 }}>{hint}</p>
      {items.map((it) => (
        <form key={it.id} action={action} className="acts" style={{ marginBottom: 6 }}>
          <input type="hidden" name="id" value={it.id} />
          <input className="inp" name="position" defaultValue={it.position} style={{ width: 64 }} aria-label="Thứ tự" />
          <input className="inp" name="name" defaultValue={it.name} style={{ flex: 1, width: "auto" }} aria-label="Tên" />
          <button className="btn ghost sm">Lưu</button>
          <button className="btn ghost sm" name="delete" value="1" style={{ color: "var(--red)" }}>Xóa</button>
        </form>
      ))}
      <form action={action} className="acts" style={{ marginTop: 10 }}>
        <input className="inp" name="position" placeholder="TT" style={{ width: 64 }} aria-label="Thứ tự" />
        <input className="inp" name="name" placeholder="Thêm mới…" style={{ flex: 1, width: "auto" }} aria-label="Tên mới" required />
        <button className="btn sm">Thêm</button>
      </form>
    </section>
  );
}

export default async function Admin() {
  const [{ me }, lk] = await Promise.all([getMe(), getLookups()]);
  if (me.role !== "admin") redirect("/");
  const dept = (id: string | null) => lk.departments.find((d) => d.id === id)?.name ?? "—";
  return (
    <>
      <div className="head"><h1>Quản trị</h1></div>
      <section className="panel">
        <h2>Nhân viên ({lk.people.filter((p) => p.active).length})</h2>
        <table className="stack">
          <thead><tr><th>Họ tên</th><th>Chức danh</th><th>Phòng ban</th><th>Quyền</th><th></th></tr></thead>
          <tbody>
            {lk.people.map((p) => (
              <tr key={p.id} style={p.active ? undefined : { opacity: 0.5 }}>
                <td>{p.full_name}{!p.active && " (đã khóa)"}</td>
                <td>{p.job_title}</td>
                <td>{dept(p.department_id)}</td>
                <td>{ROLES.find((r) => r.key === p.role)?.label}</td>
                <td><Link href={`/admin/users/${p.id}`} className="btn ghost sm">Sửa</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="panel">
        <h2>Thêm nhân viên</h2>
        <NewEmployeeForm departments={lk.departments} />
      </section>
      <div className="grid2">
        <ListEditor title="Phòng ban" items={lk.departments} action={saveDepartment} hint="Số bên trái là thứ tự hiển thị." />
        <ListEditor title="Quy trình công trình" items={lk.stages} action={saveStage} hint="Các giai đoạn mỗi công trình đi qua, theo thứ tự." />
      </div>
    </>
  );
}
