"use client";
import { useActionState } from "react";
import { createEmployee } from "@/app/actions";
import UserGroups from "@/components/UserGroups";
import type { PermGroup } from "@/lib/perms";
import { ROLES, type Department } from "@/lib/types";

export default function NewEmployeeForm({ departments, isAdmin, groups }: { departments: Department[]; isAdmin: boolean; groups: PermGroup[] | null }) {
  const [state, action, pending] = useActionState(createEmployee, null);
  return (
    <form action={action} className="f">
      <div className="two">
        <label>Họ tên *<input name="full_name" required /></label>
        <label>Chức danh<input name="job_title" placeholder="Ví dụ: Kỹ sư thiết kế báo cháy" /></label>
      </div>
      <div className="two">
        <label>Email đăng nhập *<input name="email" type="email" required placeholder="ten@hacico.vn" /></label>
        <label>Mật khẩu ban đầu *<input name="password" required minLength={6} autoComplete="new-password" /></label>
      </div>
      <div className="two">
        <label>
          Phòng ban
          <select name="department_id" defaultValue="">
            <option value="">(Chưa xếp)</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        {isAdmin && <label>
          Chức vụ
          <select name="role" defaultValue="staff">
            {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </label>}
      </div>
      {isAdmin && <UserGroups groups={groups} />}
      <label>Số điện thoại<input name="phone" type="tel" /></label>
      {state?.error && <p className="msg err">{state.error}</p>}
      {state?.ok && <p className="msg">{state.ok} Gửi email và mật khẩu này cho nhân viên để đăng nhập.</p>}
      <div className="acts"><button className="btn" disabled={pending}>Tạo tài khoản</button></div>
    </form>
  );
}
