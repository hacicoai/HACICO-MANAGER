"use client";
import { useActionState } from "react";
import { signIn } from "@/app/actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="f" style={{ marginTop: 18 }}>
      <label>
        Email đăng nhập
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        Mật khẩu
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {state?.error && <p className="msg err">{state.error}</p>}
      <button className="btn" disabled={pending}>
        {pending ? "Đang đăng nhập…" : "Đăng nhập"}
      </button>
      <p style={{ fontSize: 13, color: "var(--mute)", margin: 0 }}>Quên mật khẩu? Liên hệ quản trị để đặt lại.</p>
    </form>
  );
}
