import LoginForm from "./LoginForm";

export const metadata = { title: "Đăng nhập – HACICO" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <div className="login">
      <div className="box">
        <h1 style={{ fontSize: 28 }}>HACICO</h1>
        <p style={{ color: "var(--mute)", marginTop: 4 }}>Quản lý công việc nội bộ</p>
        {e === "inactive" && <p className="msg err">Tài khoản đã bị khóa. Liên hệ quản trị.</p>}
        {e === "noprofile" && <p className="msg err">Tài khoản chưa có hồ sơ nhân sự. Liên hệ quản trị.</p>}
        {e === "db" && <p className="msg err">Không đọc được dữ liệu (lỗi cấu hình cơ sở dữ liệu). Liên hệ quản trị.</p>}
        <LoginForm />
      </div>
    </div>
  );
}
