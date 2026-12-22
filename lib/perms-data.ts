import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanPerms, type PermGroup } from "@/lib/perms";

/** Mọi nhóm quyền kèm thành viên: hai chức vụ trước, nhóm tự lập sau. Chưa chạy SQL 012 thì trả về null. */
export async function loadPermGroups(supabase: SupabaseClient): Promise<PermGroup[] | null> {
  const { data, error } = await supabase
    .from("permission_groups")
    .select("id, name, role, perms, permission_group_members(user_id)")
    .order("role", { nullsFirst: false })
    .order("created_at");
  if (error) {
    console.error("Không đọc được nhóm quyền:", error);
    return null;
  }
  type Row = Omit<PermGroup, "perms" | "member_ids"> & { perms: string[]; permission_group_members: { user_id: string }[] };
  return (data as Row[]).map(({ permission_group_members: m, perms, ...g }) => ({ ...g, perms: cleanPerms(perms), member_ids: m.map((x) => x.user_id) }));
}
