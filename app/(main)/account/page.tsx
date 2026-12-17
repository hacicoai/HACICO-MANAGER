import { signOut } from "@/app/actions";
import AccountForm from "@/components/AccountForm";
import PushToggle from "@/components/PushToggle";
import { getMe } from "@/lib/data";
import { ROLES } from "@/lib/types";

export default async function Account() {
  const { me, email } = await getMe();
  return (
    <>
      <div className="head">
        <h1>Tài khoản của tôi</h1>
        <form action={signOut}><button className="btn ghost sm">Đăng xuất</button></form>
      </div>
      <p className="meta">{email} · {ROLES.find((r) => r.key === me.role)?.label}</p>
      <PushToggle />
      <AccountForm name={me.full_name} phone={me.phone} />
    </>
  );
}
