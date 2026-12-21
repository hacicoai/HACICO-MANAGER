import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayVN } from "@/lib/format";
import type { Task } from "@/lib/types";

export type TaskFilter = { q?: string; user?: string; dept?: string; project?: string; status?: string };

const STATUS_KEYS = ["todo", "doing", "review", "done"];

/** Việc chưa xong + việc đã xong trong 30 ngày gần đây */
export async function loadTasks(f: TaskFilter, opts: { allDone?: boolean } = {}) {
  const supabase = await createClient();
  let q = supabase.from("tasks").select("*").order("due_date", { ascending: true, nullsFirst: false }).limit(1000);
  if (f.user) q = q.eq("assignee_id", f.user);
  if (f.dept) q = q.eq("department_id", f.dept);
  if (f.project) q = q.eq("project_id", f.project);
  if (f.q) q = q.ilike("title", `%${f.q.replace(/[%_,()]/g, " ")}%`);
  // Lọc trạng thái: open = chưa hoàn thành, overdue = quá hạn, còn lại là đúng trạng thái
  if (f.status === "open") q = q.neq("status", "done");
  else if (f.status === "overdue") q = q.neq("status", "done").lt("due_date", todayVN());
  else if (f.status && STATUS_KEYS.includes(f.status)) q = q.eq("status", f.status);
  // Khi lọc riêng "Hoàn thành" thì hiện mọi việc đã xong, không chỉ 30 ngày
  if (!opts.allDone && f.status !== "done") q = q.or(`status.neq.done,completed_at.gte.${todayVN(-30)}`);
  const { data } = await q;
  return (data ?? []) as Task[];
}
