"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BELL_EVENT } from "@/components/Bell";
import { createClient } from "@/lib/supabase/client";

export type Notif = { id: string; title: string; body: string; href: string; day: string; time: string; unread: boolean };

/** Danh sách thông báo theo ngày. Bấm vào thông báo nào là thông báo đó được đánh dấu đã đọc. */
export default function NotifList({ userId, items, empty }: { userId: string; items: Notif[]; empty: string }) {
  const [read, setRead] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const isNew = (n: Notif) => n.unread && !read.includes(n.id);
  // Ghi thẳng từ trình duyệt (chỉ sửa được thông báo của mình), không phải tải lại trang
  const mark = async (id?: string) => {
    const q = createClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
    const { error } = await (id ? q.eq("id", id) : q);
    if (!error) window.dispatchEvent(new Event(BELL_EVENT));
    return !error;
  };
  // Bấm Quay lại thì trình duyệt hiện bản cũ của trang: hỏi lại xem những thông báo nào vẫn chưa đọc
  useEffect(() => {
    const ids = items.filter((n) => n.unread).map((n) => n.id);
    if (!ids.length) return;
    let live = true;
    createClient().from("notifications").select("id").eq("user_id", userId).is("read_at", null).order("created_at", { ascending: false }).limit(1000)
      .then(({ data }) => {
        if (!live || !data || data.length >= 1000) return;
        const still = new Set(data.map((r) => r.id as string));
        setRead((L) => [...new Set([...L, ...ids.filter((id) => !still.has(id))])]);
      });
    return () => { live = false; };
  }, [items, userId]);
  const all = async () => {
    setBusy(true);
    setErr("");
    if (await mark()) setRead(items.map((n) => n.id));
    else setErr("Mất kết nối, chưa đánh dấu được. Thử lại sau.");
    setBusy(false);
  };
  return (
    <>
      {items.some(isNew) && (
        <div className="acts" style={{ marginBottom: 10 }}>
          <button type="button" className="btn ghost sm" disabled={busy} onClick={all}>✓ Đánh dấu đã đọc hết</button>
        </div>
      )}
      {err && <p className="msg err" role="alert">{err}</p>}
      <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
        {items.map((n, i) => (
          <div key={n.id}>
            {n.day !== items[i - 1]?.day && <h2 className="notif-day">{n.day}</h2>}
            <Link href={n.href} className={`notif ${isNew(n) ? "unread" : ""}`} onClick={() => {
              if (!isNew(n)) return;
              setRead((L) => [...L, n.id]);
              mark(n.id);
            }}>
              <div>
                <strong>{n.title}</strong>
                {n.body && <div>{n.body}</div>}
                <div className="meta">{n.time}</div>
              </div>
            </Link>
          </div>
        ))}
        {!items.length && <p className="empty">{empty}</p>}
      </div>
    </>
  );
}
