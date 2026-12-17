"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function Bell({ userId, initial }: { userId: string; initial: number }) {
  const [n, setN] = useState(initial);
  const router = useRouter();
  useEffect(() => setN(initial), [initial]);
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
