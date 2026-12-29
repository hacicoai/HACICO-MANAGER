import Link from "next/link";
import NotifList from "@/components/NotifList";
import PushToggle from "@/components/PushToggle";
import { getMe } from "@/lib/data";
import { dayVN, fmtDate, fmtDateTime, todayVN } from "@/lib/format";

const PAGE = 100;

export default async function Notifications({ searchParams }: { searchParams: Promise<{ xem?: string; n?: string }> }) {
  const [{ supabase, me }, sp] = await Promise.all([getMe(), searchParams]);
  const onlyNew = sp.xem === "chua-doc";
  const limit = Math.min(1000, Math.max(PAGE, Math.floor(Number(sp.n)) || PAGE));
  const base = supabase.from("notifications").select("*", { count: "exact" }).eq("user_id", me.id).order("created_at", { ascending: false }).limit(limit);
  const { data, count } = await (onlyNew ? base.is("read_at", null) : base);
  const today = todayVN(), yesterday = todayVN(-1);
  const items = (data ?? []).map((n) => {
    const d = dayVN(new Date(n.created_at));
    return {
      id: n.id as string,
      title: n.title as string,
      body: (n.body ?? "") as string,
      href: n.task_id ? `/tasks/${n.task_id}` : n.url ? n.url : /báo cáo ngày/.test(n.title) ? "/time/reports" : "/notifications",
      day: d === today ? "Hôm nay" : d === yesterday ? "Hôm qua" : fmtDate(d),
      time: fmtDateTime(n.created_at),
      unread: !n.read_at,
    };
  });
  return (
    <>
      <div className="head"><h1>Thông báo</h1></div>
      <PushToggle />
      <div className="tabs" style={{ marginTop: 14 }}>
        <Link href="/notifications" className={onlyNew ? "btn ghost sm" : "btn sm"} aria-current={onlyNew ? undefined : "true"}>Tất cả</Link>
        <Link href="/notifications?xem=chua-doc" className={onlyNew ? "btn sm" : "btn ghost sm"} aria-current={onlyNew ? "true" : undefined}>Chưa đọc</Link>
      </div>
      <NotifList key={sp.xem ?? ""} userId={me.id} items={items} empty={onlyNew ? "Đã đọc hết thông báo." : "Chưa có thông báo."} />
      {(count ?? 0) > items.length && limit < 1000 && (
        <div className="acts" style={{ justifyContent: "center" }}>
          <Link href={`/notifications?${onlyNew ? "xem=chua-doc&" : ""}n=${limit + PAGE}`} scroll={false} className="btn ghost">Xem thông báo cũ hơn</Link>
        </div>
      )}
    </>
  );
}
