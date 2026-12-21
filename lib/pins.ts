import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PinKind = "project" | "task";

/** Danh sách id đã ghim của người đang đăng nhập, theo thứ tự ưu tiên (đầu = ưu tiên nhất).
 *  Chưa chạy SQL 008 thì trả về null (ẩn tính năng ghim). */
export async function getPins(supabase: SupabaseClient, kind: PinKind): Promise<string[] | null> {
  const { data, error } = await supabase.from("pins").select("item_id").eq("kind", kind).order("position").order("created_at");
  if (error) return null;
  return (data ?? []).map((r) => r.item_id as string);
}
