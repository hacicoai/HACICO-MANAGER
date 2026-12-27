import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayVN } from "@/lib/format";
import type { Task } from "@/lib/types";

export type TaskFilter = { q?: string; user?: string; dept?: string; project?: string; status?: string };

const CLOSED = "(done,failed)";
const STATUS_KEYS = ["todo", "adjust", "accepted", "doing", "review", "done", "failed"];

/** Việc chưa xong + việc đã xong trong 30 ngày gần đây */
export async function loadTasks(f: TaskFilter, opts: { allDone?: boolean } = {}) {
  const supabase = await createClient();
  // multi: lọc theo mọi người phụ trách; nếu chưa chạy SQL 009 thì lọc theo cột cũ
  const run = (multi: boolean) => {
    let q = supabase.from("tasks").select("*").order("due_date", { ascending: true, nullsFirst: false }).limit(1000);
    if (f.user) q = multi ? q.contains("assignee_ids", [f.user]) : q.eq("assignee_id", f.user);
    if (f.dept) q = q.eq("department_id", f.dept);
    if (f.project) q = q.eq("project_id", f.project);
    if (f.q) q = q.ilike("title", `%${f.q.replace(/[%_,()]/g, " ")}%`);
    // Lọc trạng thái: open = chưa hoàn thành, overdue = quá hạn, còn lại là đúng trạng thái
    if (f.status === "open") q = q.not("status", "in", CLOSED);
    else if (f.status === "overdue") q = q.not("status", "in", CLOSED).lt("due_date", todayVN());
    else if (f.status && STATUS_KEYS.includes(f.status)) q = q.eq("status", f.status);
    // Khi lọc riêng "Hoàn thành" / "Không hoàn thành" thì hiện mọi việc đã xong, không chỉ 30 ngày
    if (!opts.allDone && f.status !== "done" && f.status !== "failed") q = q.or(`status.not.in.${CLOSED},completed_at.gte.${todayVN(-30)}`);
    return q;
  };
  let { data, error } = await run(true);
  if (error && f.user) ({ data } = await run(false));
  return (data ?? []) as Task[];
}

/** Việc đang mở được giao cho một người, kể cả khi giao chung với người khác */
export async function loadOpenTasksOf(userId: string) {
  const supabase = await createClient();
  const base = () => supabase.from("tasks").select("*").not("status", "in", CLOSED).order("due_date", { ascending: true, nullsFirst: false }).limit(200);
  const r = await base().contains("assignee_ids", [userId]);
  const { data } = r.error ? await base().eq("assignee_id", userId) : r;
  return (data ?? []) as Task[];
}
