import Link from "next/link";

export default function AttTabs({ on }: { on: "me" | "team" }) {
  return (
    <div className="tabs">
      <Link href="/attendance" className={on === "me" ? "btn sm" : "btn ghost sm"}>Của tôi</Link>
      <Link href="/attendance/team" className={on === "team" ? "btn sm" : "btn ghost sm"}>Cả công ty</Link>
    </div>
  );
}
