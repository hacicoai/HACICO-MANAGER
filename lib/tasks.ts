import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayVN } from "@/lib/format";
import type { Task } from "@/lib/types";

/** user, dept, project, status: một hoặc nhiều mục, cách nhau bằng dấu phẩy */
export type TaskFilter = { q?: string; user?: string; dept?: string; project?: string; status?: string };

const list = (v?: string) => (v ? String(v).split(",").filter(Boolean) : []);

const CLOSED = "(done,failed)";
const STATUS_KEYS = ["todo", "adjust", "accepted", "doing", "review", "done", "failed"];

/** Việc chưa xong + việc đã xong trong 30 ngày gần đây */
export async function loadTasks(f: TaskFilter, opts: { allDone?: boolean } = {}) {
  const supabase = await createClient();
  const users = list(f.user), depts = list(f.dept), projects = list(f.project);
  // open = chưa hoàn thành, overdue = quá hạn, còn lại là đúng trạng thái; chọn nhiều thì việc khớp một mục là được
  const statuses = list(f.status).flatMap((s) =>
    s === "open" ? `status.not.in.${CLOSED}`
    : s === "overdue" ? `and(status.not.in.${CLOSED},due_date.lt.${todayVN()})`
    : STATUS_KEYS.includes(s) ? `status.eq.${s}`
    : [],
  );
  // multi: lọc theo mọi người phụ trách; nếu chưa chạy SQL 009 thì lọc theo cột cũ
  const run = (multi: boolean) => {
    let q = supabase.from("tasks").select("*").order("due_date", { ascending: true, nullsFirst: false }).limit(1000);
    if (users.length) q = multi ? q.overlaps("assignee_ids", users) : q.in("assignee_id", users);
    if (depts.length) q = q.in("department_id", depts);
    if (projects.length) q = q.in("project_id", projects);
    if (f.q) q = q.ilike("title", `%${f.q.replace(/[%_,()]/g, " ")}%`);
    if (statuses.length) q = q.or(statuses.join(","));
    // Không lọc trạng thái thì việc đã đóng chỉ lấy 30 ngày gần đây; tích "Hoàn thành" / "Không hoàn thành" thì hiện tất cả
    else if (!opts.allDone) q = q.or(`status.not.in.${CLOSED},completed_at.gte.${todayVN(-30)}`);
    return q;
  };
  let { data, error } = await run(true);
  if (error && users.length) ({ data } = await run(false));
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
