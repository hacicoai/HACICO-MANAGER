import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, startOfDayVN, type TimeEntry } from "@/lib/timelog";

/** Lần bấm giờ đang chạy của một người (null nếu không có hoặc chưa chạy SQL 007) */
export async function getRunning(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from("time_entries")
    .select("id, user_id, task_id, started_at, ended_at, tasks(title)")
    .eq("user_id", userId)
    .is("ended_at", null)
    .maybeSingle();
  if (!data) return null;
  const t = data.tasks as unknown as { title: string } | null;
  return { ...(data as unknown as TimeEntry), title: t?.title ?? "" };
}

/** Các lần bấm giờ bắt đầu trong khoảng ngày [from, to] (giờ VN) */
export async function loadEntries(
  supabase: SupabaseClient,
  from: string,
  to: string,
  opts: { userId?: string; taskId?: string } = {}
): Promise<TimeEntry[]> {
  let q = supabase
    .from("time_entries")
    .select("id, user_id, task_id, started_at, ended_at")
    .gte("started_at", startOfDayVN(from))
    .lt("started_at", startOfDayVN(addDays(to, 1)))
    .order("started_at")
    .limit(5000);
  if (opts.userId) q = q.eq("user_id", opts.userId);
  if (opts.taskId) q = q.eq("task_id", opts.taskId);
  const { data } = await q;
  return (data ?? []) as TimeEntry[];
}

/** Mọi lần bấm giờ của các công việc (để tính tổng giờ từng việc) */
export async function loadTaskEntries(supabase: SupabaseClient, taskIds: string[]): Promise<TimeEntry[]> {
  if (!taskIds.length) return [];
  const out: TimeEntry[] = [];
  for (let i = 0; i < taskIds.length; i += 150) {
    const { data } = await supabase
      .from("time_entries")
      .select("id, user_id, task_id, started_at, ended_at")
      .in("task_id", taskIds.slice(i, i + 150))
      .order("started_at")
      .limit(5000);
    out.push(...((data ?? []) as TimeEntry[]));
  }
  return out;
}

/** Đã chạy SQL 007 chưa */
export async function hasTimelog(supabase: SupabaseClient) {
  const { error } = await supabase.from("time_entries").select("id", { head: true, count: "exact" }).limit(1);
  return !error;
}
