import type { SupabaseClient } from "@supabase/supabase-js";

export type TaskGroup = { id: string; project_id: string; parent_id: string | null; name: string; position: number };

/** Các nhóm việc, đã xếp theo thứ tự. Chưa chạy SQL 010 thì trả về null (ẩn tính năng nhóm). */
export async function getGroups(supabase: SupabaseClient, projectId?: string): Promise<TaskGroup[] | null> {
  let q = supabase.from("task_groups").select("id, project_id, parent_id, name, position").order("position").order("created_at");
  if (projectId) q = q.eq("project_id", projectId);
  const { data, error } = await q;
  return error ? null : (data as TaskGroup[]);
}

export const childrenOf = (groups: TaskGroup[], parent: string | null) =>
  groups.filter((g) => g.parent_id === parent).sort((a, b) => a.position - b.position);

/** Trải cây thành danh sách theo thứ tự hiển thị, kèm cấp (0 = ngoài cùng) */
export function flatten(groups: TaskGroup[], parent: string | null = null, depth = 0): { g: TaskGroup; depth: number }[] {
  return childrenOf(groups, parent).flatMap((g) => [{ g, depth }, ...flatten(groups, g.id, depth + 1)]);
}

/** id của nhóm và mọi nhóm bên trong nó */
export const subtree = (groups: TaskGroup[], id: string) => [id, ...flatten(groups, id).map((x) => x.g.id)];

/** Tên đầy đủ: "Tầng 1 › Sprinkler" */
export function groupPath(groups: TaskGroup[], id: string | null | undefined): string {
  const names: string[] = [];
  let g = groups.find((x) => x.id === id);
  while (g) {
    names.unshift(g.name);
    const up: string | null = g.parent_id;
    g = groups.find((x) => x.id === up);
  }
  return names.join(" › ");
}

/** Tên thụt lề theo cấp, dùng trong ô chọn */
export const indentName = (name: string, depth: number) => "\u00a0\u00a0\u00a0\u00a0".repeat(depth) + (depth ? "└ " : "") + name;
