import Link from "next/link";

export default function TimeTabs({ on }: { on: "today" | "reports" | "stats" }) {
  const tabs = [
    { k: "today", href: "/time", label: "Hôm nay của tôi" },
    { k: "reports", href: "/time/reports", label: "Báo cáo ngày" },
    { k: "stats", href: "/time/stats", label: "Báo cáo thời gian" },
  ];
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <Link key={t.k} href={t.href} className={on === t.k ? "btn sm" : "btn ghost sm"}>{t.label}</Link>
      ))}
    </div>
  );
}

export function NeedSql() {
  return (
    <div className="panel">
      <p className="msg err">
        Tính năng bấm giờ và báo cáo ngày chưa bật. Giám đốc mở Supabase → SQL Editor, dán nội dung file{" "}
        <b>007_bam_gio_bao_cao.sql</b> rồi bấm Run.
      </p>
    </div>
  );
}
