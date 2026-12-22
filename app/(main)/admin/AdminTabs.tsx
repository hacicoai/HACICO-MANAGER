import Link from "next/link";

export default function AdminTabs({ on }: { on: "main" | "perms" }) {
  return (
    <div className="tabs">
      <Link href="/admin" className={on === "main" ? "btn sm" : "btn ghost sm"}>Nhân viên và danh mục</Link>
      <Link href="/admin/permissions" className={on === "perms" ? "btn sm" : "btn ghost sm"}>Phân quyền</Link>
    </div>
  );
}
