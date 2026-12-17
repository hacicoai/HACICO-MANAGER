import { notFound, redirect } from "next/navigation";
import { updateEmployee } from "@/app/actions";
import { getLookups, getMe } from "@/lib/data";
import { ROLES } from "@/lib/types";

export default async function EditUser({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ me }, lk] = await Promise.all([getMe(), getLookups()]);
  if (me.role !== "admin") redirect("/");
  const p = lk.people.find((x) => x.id === id);
  if (!p) notFound();
  return (
    <>
      <div className="head"><h1>Sửa nhân viên</h1></div>
      <form action={updateEmployee.bind(null, id)} className="f panel">
        <div className="two">
          <label>Họ tên<input name="full_name" defaultValue={p.full_name} required /></label>
          <label>Chức danh<input name="job_title" defaultValue={p.job_title} /></label>
        </div>
        <div className="two">
          <label>
            Phòng ban
            <select name="department_id" defaultValue={p.department_id ?? ""}>
              <option value="">(Chưa xếp)</option>
              {lk.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <label>
            Quyền
            <select name="role" defaultValue={p.role}>
              {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
          </label>
        </div>
        <div className="two">
          <label>Số điện thoại<input name="phone" defaultValue={p.phone} /></label>
          <label>Đặt mật khẩu mới (để trống nếu không đổi)<input name="new_password" autoComplete="new-password" /></label>
        </div>
        <label className="check"><input type="checkbox" name="active" defaultChecked={p.active} /> Đang làm việc (bỏ chọn để khóa tài khoản khi nghỉ việc)</label>
        <div className="acts"><button className="btn">Lưu</button></div>
      </form>
    </>
  );
}
