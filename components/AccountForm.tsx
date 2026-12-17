"use client";
import { useActionState } from "react";
import { updateMyAccount } from "@/app/actions";

export default function AccountForm({ name, phone }: { name: string; phone: string }) {
  const [state, action, pending] = useActionState(updateMyAccount, null);
  return (
    <form action={action} className="f panel">
      <div className="two">
        <label>Họ tên<input name="full_name" defaultValue={name} /></label>
        <label>Số điện thoại<input name="phone" type="tel" defaultValue={phone} /></label>
      </div>
      <label>Đổi mật khẩu (để trống nếu không đổi)<input name="password" type="password" autoComplete="new-password" /></label>
      {state?.error && <p className="msg err">{state.error}</p>}
      {state?.ok && <p className="msg">{state.ok}</p>}
      <div className="acts"><button className="btn" disabled={pending}>Lưu</button></div>
    </form>
  );
}
