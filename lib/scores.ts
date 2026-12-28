import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Role, Task } from "@/lib/types";

export type Score = { score: number | null; note: string; by: string | null };

/** Điểm và ghi chú theo mã việc (cơ sở dữ liệu tự lọc theo quyền). null = nhân viên, hoặc chưa chạy SQL 016 */
export async function getScores(supabase: SupabaseClient, role: Role, taskId?: string): Promise<Record<string, Score> | null> {
  if (role === "staff") return null;
  let q = supabase.from("task_scores").select("task_id, score, note, scored_by").order("updated_at", { ascending: false }).limit(1000);
  if (taskId) q = q.eq("task_id", taskId);
  const { data, error } = await q;
  if (error) return null;
  return Object.fromEntries(data.map((r) => [r.task_id, { score: r.score == null ? null : Number(r.score), note: r.note, by: r.scored_by }]));
}

export type ClosedTask = Pick<Task, "id" | "status" | "assignee_id" | "assignee_ids"> & { completed_at: string; score: number | null };

/**
 * Việc đã đóng trong khoảng [from, to), dạng "2026-12", kèm điểm. Đọc bằng quyền máy chủ để tổng điểm không thiếu
 * việc trong dự án mà trưởng phòng không được xem, nên nơi gọi phải tự lọc theo quyền và chỉ hiện con số tổng.
 */
export async function loadClosedTasks(from: string, to: string): Promise<ClosedTask[]> {
  const admin = createAdminClient();
  const out: ClosedTask[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await admin
      .from("tasks")
      .select("id, status, assignee_id, assignee_ids, completed_at, task_scores(score)")
      .in("status", ["done", "failed"])
      .gte("completed_at", `${from}-01T00:00:00+07:00`)
      .lt("completed_at", `${to}-01T00:00:00+07:00`)
      .order("id")
      .range(i, i + 999);
    if (error) throw new Error(error.message);
    for (const { task_scores: s, ...t } of data) {
      const row = (Array.isArray(s) ? s[0] : s) as { score: number | null } | null | undefined;
      out.push({ ...(t as Omit<ClosedTask, "score">), score: row?.score == null ? null : Number(row.score) });
    }
    if (data.length < 1000) return out;
  }
}
