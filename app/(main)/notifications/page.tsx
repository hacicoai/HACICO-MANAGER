import Link from "next/link";
import { markAllRead } from "@/app/actions";
import PushToggle from "@/components/PushToggle";
import { getMe } from "@/lib/data";
import { fmtDateTime } from "@/lib/format";

export default async function Notifications() {
  const { supabase, me } = await getMe();
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", me.id)
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <>
      <div className="head">
        <h1>Thông báo</h1>
        <form action={markAllRead}><button className="btn ghost sm">Đánh dấu đã đọc hết</button></form>
      </div>
      <PushToggle />
      <div className="panel" style={{ padding: 0 }}>
        {(data ?? []).map((n) => (
          <Link key={n.id} href={n.task_id ? `/tasks/${n.task_id}?n=${n.id}` : n.url ? n.url : /báo cáo ngày/.test(n.title) ? "/time/reports" : "#"} className={`notif ${n.read_at ? "" : "unread"}`}>
            <div>
              <strong>{n.title}</strong>
              {n.body && <div>{n.body}</div>}
              <div className="meta">{fmtDateTime(n.created_at)}</div>
            </div>
          </Link>
        ))}
        {!data?.length && <p className="empty">Chưa có thông báo.</p>}
      </div>
    </>
  );
}
