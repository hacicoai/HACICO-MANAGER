import Link from "next/link";
import { getMe } from "@/lib/data";
import { initials } from "@/lib/format";
import NavLinks from "@/components/NavLinks";
import Bell from "@/components/Bell";
import SwRegister from "@/components/SwRegister";
import { RunningStrip } from "@/components/TimerButton";
import { getRunning } from "@/lib/timelog-data";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const { supabase, me } = await getMe();
  const [{ count }, running] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id).is("read_at", null),
    getRunning(supabase, me.id),
  ]);
  const links = [
    { href: "/", label: "Công việc" },
    { href: "/projects", label: "Công trình" },
    { href: "/attendance", label: "Chấm công" },
    { href: "/time", label: "Giờ làm" },
    { href: "/people", label: "Nhân sự" },
    { href: "/dashboard", label: "Tổng quan" },
    ...(me.role === "admin" ? [{ href: "/admin", label: "Quản trị" }] : []),
  ];
  return (
    <>
      <header className="top">
        <div className="wrap bar">
          <Link href="/" className="brand">HACICO</Link>
          <NavLinks links={links} />
          <Bell userId={me.id} initial={count ?? 0} />
          <Link href="/account" className="avatar" title={me.full_name}>
            {initials(me.full_name)}
          </Link>
        </div>
      </header>
      {running && <RunningStrip running={running} />}
      <main className="wrap">{children}</main>
      <SwRegister />
    </>
  );
}
