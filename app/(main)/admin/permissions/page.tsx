import { redirect } from "next/navigation";
import AdminTabs from "../AdminTabs";
import PermissionBoard from "@/components/PermissionBoard";
import { getLookups, getMe } from "@/lib/data";
import { loadPermGroups } from "@/lib/perms-data";

export default async function Permissions() {
  const [{ supabase, me }, lk] = await Promise.all([getMe(), getLookups()]);
  if (me.role !== "admin") redirect("/");
  const groups = await loadPermGroups(supabase);
  return (
    <>
      <div className="head"><h1>Quản trị</h1></div>
      <AdminTabs on="perms" />
      {groups ? (
        <PermissionBoard initial={groups} people={lk.people.filter((p) => p.active)} />
      ) : (
        <div className="panel">
          <p className="msg err">
            Phân quyền theo nhóm chưa bật. Mở Supabase → SQL Editor, dán nội dung file <b>012_nhom_quyen.sql</b> rồi bấm Run.
          </p>
        </div>
      )}
    </>
  );
}
