import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Đã chạy SQL 016 (quy trình giao việc) chưa */
export async function flowReady(supabase: SupabaseClient): Promise<boolean> {
  const { error } = await supabase.from("tasks").select("reassigned_to, task_scores(task_id)").limit(1);
  return !error;
}
