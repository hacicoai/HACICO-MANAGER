"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Báo cho chuông đếm lại số chưa đọc (không cần tải lại trang) */
export const BELL_EVENT = "hacico:bell";

/** Đặt ở trang vừa tắt bớt thông báo (mở việc, mở phiếu vật tư): trang hiện xong thì chuông đếm lại */
export function BellSync({ id }: { id: string }) {
  useEffect(() => {
    window.dispatchEvent(new Event(BELL_EVENT));
  }, [id]);
  return null;
}

export default function Bell({ userId, initial }: { userId: string; initial: number }) {
  const [n, setN] = useState(initial);
  const router = useRouter();
  useEffect(() => setN(initial), [initial]);
  useEffect(() => {
    const recount = async () => {
      const { count, error } = await createClient().from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null);
      if (!error && count !== null) setN(count);
    };
    window.addEventListener(BELL_EVENT, recount);
    return () => window.removeEventListener(BELL_EVENT, recount);
  }, [userId]);
  useEffect(() => {
    const supabase = createClient();
    const ch = supabase
      .channel("notif-" + userId)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => {
          setN((x) => x + 1);
          router.refresh();
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId, router]);
  return (
    <Link href="/notifications" className="bell" aria-label={`Thông báo (${n} chưa đọc)`}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {n > 0 && <b>{n > 99 ? "99+" : n}</b>}
    </Link>
  );
}
