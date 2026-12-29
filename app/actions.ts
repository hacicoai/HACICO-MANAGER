"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getLookups, getMe } from "@/lib/data";
import { notify } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, todayVN } from "@/lib/format";
import { cleanPerms, DEFAULT_PERMS, permsOf, type Perm, type PermGroup } from "@/lib/perms";
import { loadPermGroups } from "@/lib/perms-data";
import { assigneesOf, isClosed, PRIORITIES, STATUSES, type Role, type Status, type Task } from "@/lib/types";
import { canAdjust, canScore, firstStatus, flowError, hasFlow, isApprover, needsReason, type Actor } from "@/lib/flow";
import { nextDates, REPEATS, repeatLabel, repeatOf } from "@/lib/repeat";
import type { TaskGroup } from "@/lib/groups";
import { hasTarget, recipients, type NoticeData, type NoticeGroup, type NoticeRow, type Targets } from "@/lib/notices";
import { loadNotices } from "@/lib/notices-data";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const orNull = (v: string) => (v ? v : null);
const hoursOrNull = (v: string) => {
  const n = Number(v.replace(",", "."));
  return v && Number.isFinite(n) && n > 0 ? Math.min(99999, Math.round(n * 100) / 100) : null;
};
const statusLabel = (s: string) => STATUSES.find((x) => x.key === s)?.label ?? s;

async function requirePerm(p: Perm) {
  const ctx = await getMe();
  if (!ctx.can(p)) throw new Error("Bạn không có quyền thực hiện thao tác này.");
  return ctx;
}
async function requireAdmin() {
  const ctx = await getMe();
  if (ctx.me.role !== "admin") throw new Error("Chỉ quản trị mới làm được thao tác này.");
  return ctx;
}

// ---------- Đăng nhập ----------
export async function signIn(_: unknown, f: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: str(f, "email"), password: str(f, "password") });
  if (error) return { error: "Sai email hoặc mật khẩu." };
  redirect("/");
}
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------- Công việc ----------
function taskFields(f: FormData) {
  const assignee_ids = [...new Set(f.getAll("assignee_ids").map(String).filter(Boolean))];
  const repeat_every = REPEATS.find((r) => r.key === str(f, "repeat_every"))?.key ?? null;
  return {
    title: str(f, "title"),
    description: str(f, "description"),
    project_id: orNull(str(f, "project_id")),
    department_id: orNull(str(f, "department_id")),
    assignee_id: assignee_ids[0] ?? null,
    assignee_ids,
    due_date: orNull(str(f, "due_date")),
    priority: str(f, "priority") || "normal",
    // repeat_monthly giữ song song để vẫn lưu được khi chưa chạy SQL 018
    repeat_monthly: repeat_every === "month",
    repeat_every,
    // có quy trình giao việc (SQL 016) thì biểu mẫu không có ô trạng thái, tiến độ
    ...(f.has("status") ? { status: str(f, "status") as Status } : {}),
    ...(f.has("progress") ? { progress: Math.max(0, Math.min(100, Number(str(f, "progress")) || 0)) } : {}),
    // chỉ gửi khi có nhập, để vẫn lưu được nếu chưa chạy SQL 006
    ...(str(f, "start_date") || f.get("had_start") ? { start_date: orNull(str(f, "start_date")) } : {}),
    // giờ dự kiến: chỉ gửi khi có nhập (cần SQL 007)
    ...(str(f, "estimate_hours") || f.get("had_est") ? { estimate_hours: hoursOrNull(str(f, "estimate_hours")) } : {}),
    // nhóm việc: biểu mẫu chỉ có ô này khi đã chạy SQL 010
    ...(f.has("group_id") ? { group_id: orNull(str(f, "group_id")) } : {}),
  };
}

type TaskFields = ReturnType<typeof taskFields> & { status_note?: string };
type SaveResult = { data: Task | null; error: { code: string; message: string } | null };

// Cột mới chưa có vì chưa chạy SQL: bỏ cột đó ra rồi lưu như cũ nếu không mất gì
// (giao một người, lặp hằng tháng), còn lại thì báo rõ thay vì âm thầm lưu thiếu.
async function saveTask(fields: TaskFields, run: (x: Partial<TaskFields>) => PromiseLike<SaveResult>): Promise<SaveResult> {
  const x: Partial<TaskFields> = { ...fields };
  for (;;) {
    const r = await run(x);
    if (r.error?.code !== "PGRST204") return r;
    if ("assignee_ids" in x && r.error.message.includes("assignee_ids")) {
      if (fields.assignee_ids.length > 1) {
        return { data: null, error: { code: "NEED_SQL", message: "Chưa giao được cho nhiều người: Giám đốc cần chạy SQL 009 trong Supabase." } };
      }
      delete x.assignee_ids;
    } else if ("repeat_every" in x && r.error.message.includes("repeat_every")) {
      if (fields.repeat_every && fields.repeat_every !== "month") {
        return { data: null, error: { code: "NEED_SQL", message: "Chưa lặp hằng ngày, hằng tuần được: Giám đốc cần chạy SQL 018 trong Supabase." } };
      }
      delete x.repeat_every;
    } else return r;
  }
}

async function insertTask(f: FormData): Promise<{ id: string } | { error: string }> {
  const { supabase, me, can } = await getMe();
  const fields: TaskFields = taskFields(f);
  if (f.has("flow")) fields.status = firstStatus(fields.assignee_ids, me.id);
  if (!fields.title) return { error: "Chưa nhập tên công việc." };
  // Giao lại một việc không hoàn thành cho người khác: tạo việc mới, việc cũ giữ nguyên kết quả của người cũ
  let from: Task | null = null;
  if (str(f, "from_task")) {
    ({ data: from } = await supabase.from("tasks").select("*").eq("id", str(f, "from_task")).maybeSingle<Task>());
    if (!from || from.status !== "failed" || !isApprover(from, actorOf(me, can))) return { error: "Bạn không giao lại được việc này." };
    if (from.reassigned_to) return { error: "Việc này đã được giao cho người khác rồi." };
    if (!fields.assignee_ids.length) return { error: "Chưa chọn người nhận việc." };
  }
  const { data, error } = await saveTask(fields, (x) =>
    supabase.from("tasks").insert({ ...x, created_by: me.id }).select().single<Task>()
  );
  if (error || !data) return { error: error?.message ?? "Chưa lưu được, thử lại." };
  if (from) {
    await supabase.from("tasks").update({ reassigned_to: data.id }).eq("id", from.id);
    // Người mới có sẵn ảnh, tài liệu của việc cũ (cùng một tệp trong kho, chỉ thêm liên kết)
    const { data: files } = await supabase.from("task_files").select("path, name, uploaded_by").eq("task_id", from.id);
    if (files?.length) await createAdminClient().from("task_files").insert(files.map((x) => ({ ...x, task_id: data.id })));
  }
  await notify(assigneesOf(data), { title: `${me.full_name} giao việc cho bạn`, body: data.title, taskId: data.id }, me.id);
  revalidatePath("/", "layout");
  return { id: data.id };
}

export async function createTask(f: FormData): Promise<{ error?: string }> {
  const r = await insertTask(f);
  if ("error" in r) return r;
  redirect(`/tasks/${r.id}`);
}

/** Giao việc xong ở lại trang đang xem (dùng ở trang Dự án) */
export async function createTaskHere(f: FormData): Promise<{ error?: string }> {
  const r = await insertTask(f);
  return "error" in r ? r : {};
}

/** Tiêu đề thông báo khi việc chuyển bước */
function stepTitle(before: Task, after: Task, name: string): string {
  switch (after.status) {
    case "review": return `Việc chờ duyệt: ${after.title}`;
    case "accepted": return `${name} đã nhận việc`;
    case "adjust": return `${name} đã điều chỉnh phiếu giao việc, chờ bạn đồng ý`;
    case "todo": if (before.status === "adjust") return `${name} đã sửa phiếu và giao lại việc`; break;
    case "doing":
      if (before.status === "review") return `${name} trả lại việc, cần làm tiếp`;
      if (before.status === "adjust") return `${name} đồng ý điều chỉnh, bắt đầu làm việc`;
      if (before.status === "done" || before.status === "failed") return `${name} mở lại việc`;
      return `${name} bắt đầu làm việc`;
    case "failed": return `${name} đánh giá việc không hoàn thành`;
    case "done": if (before.status === "review") return `${name} đã duyệt hoàn thành`; break;
  }
  return `${name} chuyển sang "${statusLabel(after.status)}"`;
}

async function afterChange(before: Task, after: Task, actor: { id: string; full_name: string }, reason = "") {
  const had = assigneesOf(before);
  const added = assigneesOf(after).filter((x) => !had.includes(x));
  if (added.length) {
    await notify(added, { title: `${actor.full_name} giao việc cho bạn`, body: after.title, taskId: after.id }, actor.id);
  }
  if (after.status !== before.status) {
    await notify(
      // người mới được giao đã có thông báo riêng ở trên
      [after.created_by, ...assigneesOf(after)].filter((x) => !x || !added.includes(x)),
      {
        title: stepTitle(before, after, actor.full_name),
        body: reason ? `${after.title}: ${reason.slice(0, 140)}` : after.title,
        taskId: after.id,
      },
      actor.id
    );
    // Kỳ này không hoàn thành thì việc kỳ sau vẫn tự tạo
    if (isClosed(after) && !isClosed(before)) await createNextRepeat(after);
  }
}

/** Việc lặp lại vừa đóng: tạo việc cho kỳ kế tiếp */
async function createNextRepeat(t: Task) {
  const every = repeatOf(t);
  if (!every) return;
  const admin = createAdminClient();
  const next = nextDates(every, t.start_date ?? null, t.due_date, todayVN());
  // Mở lại việc rồi đóng lần nữa thì không tạo trùng kỳ đã có
  if (next.due) {
    let q = admin.from("tasks").select("id").eq("title", t.title).eq("due_date", next.due).neq("id", t.id);
    q = t.repeat_every ? q.eq("repeat_every", t.repeat_every) : q.eq("repeat_monthly", true);
    q = t.project_id ? q.eq("project_id", t.project_id) : q.is("project_id", null);
    q = t.assignee_id ? q.eq("assignee_id", t.assignee_id) : q.is("assignee_id", null);
    const { data: same } = await q.limit(1);
    if (same?.length) return;
  }
  const { error } = await admin.from("tasks").insert({
    title: t.title,
    description: t.description,
    project_id: t.project_id,
    department_id: t.department_id,
    assignee_id: t.assignee_id,
    ...(t.assignee_ids ? { assignee_ids: t.assignee_ids } : {}),
    created_by: t.created_by,
    ...(hasFlow(t) ? { status: firstStatus(assigneesOf(t), t.created_by) } : {}),
    priority: t.priority,
    due_date: next.due,
    ...(next.start ? { start_date: next.start } : {}),
    ...(t.group_id ? { group_id: t.group_id } : {}),
    ...(t.estimate_hours != null ? { estimate_hours: t.estimate_hours } : {}),
    repeat_monthly: t.repeat_monthly,
    ...(t.repeat_every ? { repeat_every: t.repeat_every } : {}),
  });
  if (error) console.error("Không tạo được việc lặp lại kỳ sau:", error.message);
}

const actorOf = (me: { id: string; role: Role }, can: (p: Perm) => boolean): Actor => ({ id: me.id, admin: me.role === "admin", manage: can("task.manage") });

/** Các chỗ khác nhau giữa phiếu cũ và phiếu người nhận vừa sửa, mỗi chỗ một dòng */
async function ticketChanges(a: Task, b: TaskFields): Promise<string[]> {
  const lk = await getLookups();
  const nameOf = (list: { id: string; name: string }[]) => (v: unknown) => list.find((x) => x.id === v)?.name ?? "(không)";
  const text = (v: unknown) => (v ? `“${String(v).slice(0, 300)}”` : "(trống)");
  const date = (v: unknown) => (v ? fmtDate(String(v)) : "(trống)");
  const rows: [keyof TaskFields & keyof Task, string, (v: unknown) => string][] = [
    ["title", "Tên công việc", text],
    ["description", "Mô tả", text],
    ["project_id", "Dự án", nameOf(lk.projects)],
    ["department_id", "Phòng ban", nameOf(lk.departments)],
    ["start_date", "Ngày bắt đầu", date],
    ["due_date", "Hạn", date],
    ["priority", "Ưu tiên", (v) => PRIORITIES.find((p) => p.key === v)?.label ?? ""],
    ["estimate_hours", "Giờ dự kiến", (v) => (v == null ? "(trống)" : String(Number(v)))],
    ["repeat_every", "Lặp lại", (v) => repeatLabel(v as string | null)],
  ];
  // xuống dòng trong ô mô tả gửi lên là \r\n, trong cơ sở dữ liệu có thể là \n
  const norm = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n/g, "\n") : v ?? null);
  const old = { ...a, repeat_every: repeatOf(a) };
  const out = rows
    .filter(([k, , show]) => k in b && norm(old[k]) !== norm(b[k]) && show(old[k]) !== show(b[k]))
    .map(([k, label, show]) => `${label}: ${show(old[k])} → ${show(b[k])}`);
  if ("group_id" in b && (a.group_id ?? null) !== (b.group_id ?? null)) out.push("Nhóm việc: đã đổi");
  return out;
}

/** Người nhận sửa thẳng phiếu giao việc: lưu phần sửa, chuyển sang Điều chỉnh và báo người giao */
async function adjustTask(before: Task, fields: TaskFields, why: string, me: { id: string; full_name: string }): Promise<{ error?: string }> {
  if (!fields.title) return { error: "Chưa nhập tên công việc." };
  const changes = await ticketChanges(before, fields);
  if (!changes.length) return { error: "Bạn chưa sửa gì trên phiếu. Nếu phiếu đã hợp lý thì quay lại bấm Nhận việc." };
  const note = [...changes, ...(why ? [`Lý do: ${why.slice(0, 1000)}`] : [])].join("\n");
  const supabase = await createClient();
  const { data: after, error } = await saveTask(fields, ({ assignee_id: _a, assignee_ids: _b, progress: _p, ...content }) => // không đổi người phụ trách
    supabase
      .from("tasks")
      .update({ ...content, status: "adjust", status_note: note })
      .eq("id", before.id)
      .eq("status", before.status)
      .select()
      .maybeSingle<Task>()
  );
  if (error) return { error: error.message };
  if (!after) return { error: "Việc này vừa có người chuyển bước. Tải lại trang để xem mới nhất." };
  await supabase.from("task_comments").insert({ task_id: before.id, author_id: me.id, body: `Đã điều chỉnh phiếu giao việc:\n${note}` });
  await afterChange(before, after, me, note);
  revalidatePath("/", "layout");
  redirect(`/tasks/${before.id}`);
}

export async function updateTask(id: string, f: FormData): Promise<{ error?: string }> {
  const { supabase, me, can } = await getMe();
  const { data: before } = await supabase.from("tasks").select("*").eq("id", id).single<Task>();
  if (!before) return { error: "Không tìm thấy công việc." };
  const fields: TaskFields = taskFields(f);
  if (hasFlow(before)) {
    if (canAdjust(before, actorOf(me, can))) return adjustTask(before, fields, str(f, "adjust_note"), me);
    if (!isApprover(before, actorOf(me, can))) return { error: "Bước này chỉ người giao việc hoặc quản lý mới sửa được phiếu. Cần đổi gì, bạn nhắn trong phần Trao đổi." };
    delete fields.status; // trang mở sẵn từ trước khi có quy trình vẫn gửi ô trạng thái
    // Không đồng ý với phần người nhận điều chỉnh nên sửa lại, hoặc đổi hẳn sang người khác: việc quay về bước Giao việc
    const had = assigneesOf(before);
    const swapped = !isClosed(before) && fields.assignee_ids.length > 0 && !fields.assignee_ids.some((x) => had.includes(x));
    if (before.status === "adjust" || swapped) {
      fields.status = firstStatus(fields.assignee_ids, before.created_by);
      fields.status_note = "";
    }
  }
  const { data: after, error } = await saveTask(fields, (x) =>
    supabase.from("tasks").update(x).eq("id", id).select().single<Task>()
  );
  if (error?.code === "NEED_SQL") return { error: error.message };
  if (error || !after) return { error: "Bạn không có quyền sửa công việc này." };
  await afterChange(before, after, me);
  revalidatePath("/", "layout");
  redirect(`/tasks/${id}`);
}

export async function setTaskStatus(id: string, status: Status, why = ""): Promise<{ ok: boolean; error?: string }> {
  const { supabase, me, can } = await getMe();
  const { data: before } = await supabase.from("tasks").select("*").eq("id", id).single<Task>();
  if (!before || before.status === status) return { ok: true };
  const flow = hasFlow(before);
  const ask = flow && needsReason(before.status, status);
  const reason = ask ? why.trim().slice(0, 1000) : "";
  if (flow) {
    const no = flowError(before, status, actorOf(me, can));
    if (no) return { ok: false, error: no };
    if (ask && !reason) return { ok: false, error: "Bước này cần ghi lý do. Hãy mở việc đó ra để ghi." };
  }
  // chỉ đổi nếu việc vẫn đang ở bước vừa xem, tránh hai người bấm cùng lúc
  const { data: after, error } = await supabase
    .from("tasks")
    .update(flow ? { status, status_note: reason } : { status })
    .eq("id", id)
    .eq("status", before.status)
    .select()
    .maybeSingle<Task>();
  if (error) return { ok: false, error: "Bạn không có quyền sửa công việc này." };
  if (!after) return { ok: false, error: "Việc này vừa có người chuyển bước. Tải lại trang để xem mới nhất." };
  if (reason) {
    const label = status === "failed" ? "Không hoàn thành" : isClosed(before) ? "Mở lại việc" : "Trả lại việc";
    await supabase.from("task_comments").insert({ task_id: id, author_id: me.id, body: `${label}: ${reason}` });
  }
  // Việc đã đóng thì dừng đồng hồ đang bấm giờ cho việc đó
  if (isClosed(after)) await createAdminClient().from("time_entries").update({ ended_at: new Date().toISOString() }).eq("task_id", id).is("ended_at", null);
  await afterChange(before, after, me, reason);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Chấm điểm (thang 10) và ghi chú cho một việc. Bỏ trống cả hai = xóa. Nhân viên không thấy, không có thông báo. */
export async function setTaskScore(taskId: string, score: number | null, note: string): Promise<{ ok: boolean; error?: string }> {
  const { supabase, me } = await getMe();
  if (score !== null && !(score >= 0 && score <= 10)) return { ok: false, error: "Điểm phải từ 0 đến 10." };
  const [{ data: t }, { people }] = await Promise.all([supabase.from("tasks").select("*").eq("id", taskId).maybeSingle<Task>(), getLookups()]);
  if (!t || !canScore(t, me, people)) return { ok: false, error: "Chỉ quản trị và trưởng phòng của phòng này mới chấm điểm được." };
  const text = note.trim().slice(0, 2000);
  const { error } =
    score === null && !text
      ? await supabase.from("task_scores").delete().eq("task_id", taskId)
      : await supabase.from("task_scores").upsert({ task_id: taskId, score: score === null ? null : Math.round(score * 10) / 10, note: text, scored_by: me.id, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.code === "PGRST205" ? "Chưa chấm điểm được: cần chạy lại SQL 016 trong Supabase." : error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setTaskProgress(id: string, progress: number) {
  const { supabase } = await getMe();
  const p = Math.max(0, Math.min(100, Math.round(progress)));
  const patch: { progress: number; status?: Status } = { progress: p };
  const { data: t } = await supabase.from("tasks").select("*").eq("id", id).single<Task>();
  if (t && !hasFlow(t) && t.status === "todo" && p > 0) patch.status = "doing";
  await supabase.from("tasks").update(patch).eq("id", id);
  revalidatePath("/", "layout");
}

export async function deleteTask(id: string) {
  const { supabase } = await getMe();
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function addComment(taskId: string, f: FormData) {
  const { supabase, me } = await getMe();
  const body = str(f, "body");
  if (!body) return;
  await supabase.from("task_comments").insert({ task_id: taskId, author_id: me.id, body });
  const { data: t } = await supabase.from("tasks").select("*").eq("id", taskId).single<Task>();
  const { data: others } = await supabase.from("task_comments").select("author_id").eq("task_id", taskId);
  await notify(
    [...(t ? assigneesOf(t) : []), t?.created_by, ...(others ?? []).map((o) => o.author_id)],
    { title: `${me.full_name} bình luận: ${t?.title ?? ""}`, body: body.slice(0, 140), taskId },
    me.id
  );
  revalidatePath(`/tasks/${taskId}`);
}

export async function addTaskFile(taskId: string, path: string, name: string) {
  const { supabase, me } = await getMe();
  await supabase.from("task_files").insert({ task_id: taskId, uploaded_by: me.id, path, name });
  const { data: t } = await supabase.from("tasks").select("*").eq("id", taskId).single<Task>();
  await notify([...(t ? assigneesOf(t) : []), t?.created_by], { title: `${me.full_name} thêm ảnh/tệp: ${t?.title ?? ""}`, body: name, taskId }, me.id);
  revalidatePath(`/tasks/${taskId}`);
}

// ---------- Thông báo ----------
export async function markAllRead() {
  const { supabase, me } = await getMe();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
  revalidatePath("/", "layout");
}
export async function markRead(id: string) {
  const { supabase } = await getMe();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
}
export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  const { me } = await getMe();
  const admin = createAdminClient();
  await admin
    .from("push_subscriptions")
    .upsert({ user_id: me.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, { onConflict: "endpoint" });
  return { ok: true };
}
export async function removePushSubscription(endpoint: string) {
  const { supabase } = await getMe();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
}
export async function sendTestPush() {
  const { me } = await getMe();
  await notify([me.id], { title: "Thông báo thử", body: "Điện thoại / máy tính này đã nhận được thông báo." });
}

// ---------- Dự án ----------
function projectFields(f: FormData) {
  return {
    name: str(f, "name"),
    client: str(f, "client"),
    address: str(f, "address"),
    kind: str(f, "kind") || "construction",
    workflow_id: orNull(str(f, "workflow_id")),
    stage_id: orNull(str(f, "stage_id")),
    manager_id: orNull(str(f, "manager_id")),
    end_date: orNull(str(f, "end_date")),
  };
}
export async function createProject(f: FormData) {
  const { supabase } = await requirePerm("project.manage");
  const fields = projectFields(f);
  if (!fields.name) throw new Error("Chưa nhập tên dự án.");
  const { data, error } = await supabase.from("projects").insert(fields).select("id").single();
  if (error) throw new Error(error.message);
  await saveViewers(supabase, data.id, f);
  revalidatePath("/", "layout");
}
// Lưu danh sách "Người được xem dự án này" (bỏ qua nếu chưa chạy SQL 005)
async function saveViewers(supabase: Awaited<ReturnType<typeof getMe>>["supabase"], projectId: string, f: FormData) {
  const ids = [...new Set(f.getAll("viewers").map(String).filter(Boolean))];
  const { error } = await supabase.from("project_viewers").delete().eq("project_id", projectId);
  if (error) return;
  if (ids.length) await supabase.from("project_viewers").insert(ids.map((user_id) => ({ project_id: projectId, user_id })));
}
export async function updateProject(id: string, f: FormData) {
  const { supabase } = await requirePerm("project.manage");
  const { error } = await supabase.from("projects").update(projectFields(f)).eq("id", id);
  if (error) throw new Error(error.message);
  await saveViewers(supabase, id, f);
  revalidatePath("/", "layout");
}
export async function setProjectStage(id: string, stageId: string) {
  const { supabase, me } = await requirePerm("project.manage");
  const { data: p } = await supabase.from("projects").update({ stage_id: stageId }).eq("id", id).select("name, manager_id").single();
  const { data: s } = await supabase.from("stages").select("name").eq("id", stageId).single();
  if (p) await notify([p.manager_id], { title: `${p.name}: chuyển sang giai đoạn "${s?.name ?? ""}"` }, me.id);
  revalidatePath("/projects");
}
export async function archiveProject(id: string) {
  const { supabase } = await requirePerm("project.manage");
  await supabase.from("projects").update({ archived: true }).eq("id", id);
  revalidatePath("/", "layout");
  redirect("/projects");
}

/** Xóa hẳn dự án: chỉ Quản trị, và chỉ khi dự án không còn việc nào (xóa dự án có việc sẽ làm các việc đó mất tên dự án) */
export async function deleteProject(id: string): Promise<{ error?: string }> {
  const { supabase, me } = await getMe();
  if (me.role !== "admin") return { error: "Chỉ Quản trị mới xóa được dự án." };
  const { count, error: countError } = await supabase.from("tasks").select("id", { count: "exact", head: true }).eq("project_id", id);
  if (countError || count === null) return { error: "Chưa kiểm tra được công việc của dự án nên chưa xóa. Hãy thử lại." };
  if (count) return { error: `Dự án đang có ${count} việc nên chưa xóa được. Tải lại trang để xem các việc đó.` };
  // Phiếu vật tư giữ hồ sơ mua hàng nên dự án có phiếu cũng không xóa được (chưa chạy SQL 013 thì count = null)
  const { count: materials } = await supabase.from("material_requests").select("id", { count: "exact", head: true }).eq("project_id", id);
  if (materials) return { error: `Dự án đang có ${materials} phiếu vật tư nên không xóa được. Hãy bấm Sửa rồi chọn Lưu trữ dự án.` };
  const { data, error } = await supabase.from("projects").delete().eq("id", id).select("id");
  if (error) {
    console.error("Không xóa được dự án:", error);
    return { error: "Có lỗi khi xóa, dự án vẫn còn. Hãy thử lại." };
  }
  if (!data.length) return { error: "Không xóa được: dự án có thể đã bị xóa trước đó. Tải lại trang để xem danh sách mới nhất." };
  revalidatePath("/", "layout");
  return {};
}

// ---------- Quản trị ----------
export async function createEmployee(_: unknown, f: FormData) {
  const { me, can } = await getMe();
  if (!can("people.manage")) return { error: "Bạn không có quyền thêm nhân viên." };
  const isAdmin = me.role === "admin";
  const email = str(f, "email").toLowerCase();
  const password = str(f, "password");
  const full_name = str(f, "full_name");
  if (!email || !full_name) return { error: "Cần nhập họ tên và email đăng nhập." };
  if (password.length < 6) return { error: "Mật khẩu tối thiểu 6 ký tự." };
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (error || !data.user) return { error: error?.message.includes("already") ? "Email này đã có tài khoản." : error?.message };
  await admin
    .from("profiles")
    .update({
      full_name,
      job_title: str(f, "job_title"),
      phone: str(f, "phone"),
      department_id: orNull(str(f, "department_id")),
      role: isAdmin ? str(f, "role") || "staff" : "staff", // chỉ Quản trị cấp được chức vụ
    })
    .eq("id", data.user.id);
  const groupErr = isAdmin ? await saveUserGroups(data.user.id, f) : null;
  revalidatePath("/admin");
  if (groupErr) return { error: `Đã tạo tài khoản cho ${full_name} nhưng chưa thêm được vào nhóm quyền: ${groupErr}` };
  return { ok: `Đã tạo tài khoản cho ${full_name}.` };
}

export async function updateEmployee(id: string, f: FormData): Promise<{ ok?: string; error?: string }> {
  const { me, can } = await getMe();
  if (!can("people.manage")) return { error: "Bạn không có quyền sửa nhân viên." };
  const admin = createAdminClient();
  const isAdmin = me.role === "admin";
  const { data: target } = await admin.from("profiles").select("id, role").eq("id", id).maybeSingle<{ id: string; role: Role }>();
  if (!target) return { error: "Không tìm thấy nhân viên." };
  if (!isAdmin && target.role === "admin") return { error: "Chỉ Quản trị sửa được tài khoản Quản trị." };
  const role = isAdmin ? str(f, "role") || "staff" : target.role; // chỉ Quản trị đổi được chức vụ
  const active = f.get("active") === "on";
  if (id === me.id && (role !== me.role || !active)) return { error: "Không thể tự khóa hoặc tự đổi chức vụ của chính mình." };
  const pw = str(f, "new_password");
  if (pw && pw.length < 6) return { error: "Mật khẩu tối thiểu 6 ký tự." };
  if (pw && !isAdmin && id !== me.id && !(await canResetPassword(target))) {
    return { error: "Người này có quyền mà bạn không có, chỉ Quản trị đặt lại được mật khẩu." };
  }
  const { error } = await admin
    .from("profiles")
    .update({
      full_name: str(f, "full_name"),
      job_title: str(f, "job_title"),
      phone: str(f, "phone"),
      department_id: orNull(str(f, "department_id")),
      role,
      active,
    })
    .eq("id", id);
  if (error) return { error: error.message };
  if (pw) {
    const r = await admin.auth.admin.updateUserById(id, { password: pw });
    if (r.error) return { error: `Đã lưu thông tin nhưng chưa đổi được mật khẩu: ${r.error.message}` };
  }
  const groupErr = isAdmin && f.get("had_groups") ? await saveUserGroups(id, f) : null;
  if (groupErr) return { error: `Đã lưu thông tin nhưng chưa lưu được nhóm quyền: ${groupErr}` };
  revalidatePath("/", "layout");
  return { ok: "Đã lưu." };
}

// Biết mật khẩu là dùng được quyền của người đó, nên chỉ cho đặt lại khi mình đã có đủ các quyền ấy
async function canResetPassword(target: { id: string; role: Role }) {
  const { can } = await getMe();
  const groups = await loadPermGroups(createAdminClient());
  const theirs = groups ? permsOf(target, groups) : DEFAULT_PERMS[target.role];
  return theirs.every(can);
}

/** Xếp một người vào các nhóm quyền đã tích trong biểu mẫu nhân viên (chỉ Quản trị) */
async function saveUserGroups(userId: string, f: FormData): Promise<string | null> {
  if (!f.get("had_groups")) return null;
  const { supabase } = await requireAdmin();
  const ids = [...new Set(f.getAll("perm_groups").map(String).filter(Boolean))];
  const { data: old, error } = await supabase.from("permission_group_members").select("group_id").eq("user_id", userId);
  if (error) return error.message;
  const had = (old ?? []).map((r) => r.group_id as string);
  const add = ids.filter((x) => !had.includes(x));
  const drop = had.filter((x) => !ids.includes(x));
  if (add.length) {
    const r = await supabase.from("permission_group_members").insert(add.map((group_id) => ({ group_id, user_id: userId })));
    if (r.error) return r.error.message;
  }
  if (drop.length) {
    const r = await supabase.from("permission_group_members").delete().eq("user_id", userId).in("group_id", drop);
    if (r.error) return r.error.message;
  }
  return null;
}

// ---------- Phân quyền theo nhóm (cần SQL 012, chỉ Quản trị) ----------
// Trả luôn danh sách mới để màn hình tự cập nhật, không chờ tải lại trang.
type PermResult = { error?: string; data?: PermGroup[] | null };

/** Sửa quyền của chức vụ / nhóm, hoặc tạo nhóm mới (id = null) */
export async function savePermGroup(id: string | null, g: { name: string; perms: string[]; member_ids: string[] }): Promise<PermResult> {
  const { supabase, me } = await getMe();
  if (me.role !== "admin") return { error: "Chỉ Quản trị phân quyền được." };
  const name = g.name.trim();
  if (!name) return { error: "Chưa nhập tên nhóm." };
  const all = await loadPermGroups(supabase);
  if (!all) return { error: "Chưa đọc được nhóm quyền. Thử lại sau." };
  const cur = id ? all.find((x) => x.id === id) : undefined;
  if (id && !cur) return { error: "Không tìm thấy nhóm, có thể đã bị xóa." };
  if (all.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return { error: `Đã có nhóm tên “${name}”.` };
  const perms = cleanPerms(g.perms);
  const { data, error } = id
    ? await supabase.from("permission_groups").update(cur!.role ? { perms } : { name, perms }).eq("id", id).select("id").maybeSingle()
    : await supabase.from("permission_groups").insert({ name, perms }).select("id").single();
  if (error || !data) return { error: error?.message ?? "Chưa lưu được, thử lại." };
  if (!cur?.role) {
    const had = cur?.member_ids ?? [];
    const add = [...new Set(g.member_ids)].filter((x) => !had.includes(x));
    const drop = had.filter((x) => !g.member_ids.includes(x));
    const rs = [
      add.length ? await supabase.from("permission_group_members").insert(add.map((user_id) => ({ group_id: data.id, user_id }))) : null,
      drop.length ? await supabase.from("permission_group_members").delete().eq("group_id", data.id).in("user_id", drop) : null,
    ];
    const bad = rs.find((r) => r?.error)?.error;
    if (bad) return { error: `Đã lưu quyền nhưng chưa lưu được người trong nhóm: ${bad.message}`, data: await loadPermGroups(supabase) };
  }
  revalidatePath("/", "layout");
  return { data: await loadPermGroups(supabase) };
}

export async function deletePermGroup(id: string): Promise<PermResult> {
  const { supabase, me } = await getMe();
  if (me.role !== "admin") return { error: "Chỉ Quản trị phân quyền được." };
  const { data, error } = await supabase.from("permission_groups").delete().eq("id", id).is("role", null).select("id");
  if (error || !data?.length) return { error: error?.message ?? "Không tìm thấy nhóm, có thể đã bị xóa." };
  revalidatePath("/", "layout");
  return { data: await loadPermGroups(supabase) };
}

export async function saveDepartment(f: FormData) {
  const { supabase } = await requirePerm("catalog.manage");
  const id = str(f, "id");
  const name = str(f, "name");
  if (f.get("delete") === "1" && id) await supabase.from("departments").delete().eq("id", id);
  else if (id) await supabase.from("departments").update({ name, position: Number(str(f, "position")) || 0 }).eq("id", id);
  else if (name) await supabase.from("departments").insert({ name, position: Number(str(f, "position")) || 99 });
  revalidatePath("/", "layout");
}
export async function saveStage(f: FormData) {
  const { supabase } = await requirePerm("catalog.manage");
  const id = str(f, "id");
  const name = str(f, "name");
  if (f.get("delete") === "1" && id) await supabase.from("stages").delete().eq("id", id);
  else if (id) await supabase.from("stages").update({ name, position: Number(str(f, "position")) || 0 }).eq("id", id);
  else if (name) await supabase.from("stages").insert({ name, position: Number(str(f, "position")) || 99, workflow_id: orNull(str(f, "workflow_id")) });
  revalidatePath("/", "layout");
}

export async function saveWorkflow(f: FormData) {
  const { supabase } = await requirePerm("catalog.manage");
  const id = str(f, "id");
  const name = str(f, "name");
  const position = Number(str(f, "position")) || 0;
  let error;
  if (f.get("delete") === "1" && id) ({ error } = await supabase.from("workflows").delete().eq("id", id));
  else if (id) ({ error } = await supabase.from("workflows").update({ name, position }).eq("id", id));
  else if (name) ({ error } = await supabase.from("workflows").insert({ name, position: position || 99 }));
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function saveProjectKind(f: FormData) {
  const { supabase } = await requirePerm("catalog.manage");
  const id = str(f, "id");
  const name = str(f, "name");
  const position = Number(str(f, "position")) || 0;
  let error;
  if (f.get("delete") === "1" && id) {
    const { count } = await supabase.from("projects").select("id", { count: "exact", head: true }).eq("kind", id);
    if (count) redirect(`/admin?loai_dang_dung=${count}#loai-cong-trinh`);
    ({ error } = await supabase.from("project_kinds").delete().eq("id", id));
  } else if (id) ({ error } = await supabase.from("project_kinds").update({ name, position }).eq("id", id));
  else if (name) ({ error } = await supabase.from("project_kinds").insert({ name, position: position || 99 }));
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

// ---------- Tài khoản cá nhân ----------
export async function updateMyAccount(_: unknown, f: FormData) {
  const { supabase, me } = await getMe();
  const admin = createAdminClient();
  await admin.from("profiles").update({ full_name: str(f, "full_name") || me.full_name, phone: str(f, "phone") }).eq("id", me.id);
  const pw = str(f, "password");
  if (pw) {
    if (pw.length < 6) return { error: "Mật khẩu tối thiểu 6 ký tự." };
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return { error: error.message };
  }
  revalidatePath("/", "layout");
  return { ok: "Đã lưu." };
}

// ---------- Chấm công ----------
type Pos = { lat: number; lng: number; acc: number } | null;
const cleanPos = (p: Pos) =>
  p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180
    ? { lat: p.lat, lng: p.lng, acc: Number.isFinite(p.acc) ? Math.round(p.acc) : null }
    : null;

export async function checkIn(pos: Pos, projectId: string | null): Promise<{ ok: boolean; error?: string }> {
  const { me } = await getMe();
  const admin = createAdminClient();
  const p = cleanPos(pos);
  const today = todayVN();
  const { data: cur } = await admin.from("attendance").select("id, check_in").eq("user_id", me.id).eq("work_date", today).maybeSingle();
  if (cur?.check_in) return { ok: false, error: "Hôm nay bạn đã vào ca rồi." };
  const { error } = await admin.from("attendance").upsert(
    { user_id: me.id, work_date: today, check_in: new Date().toISOString(), in_lat: p?.lat ?? null, in_lng: p?.lng ?? null, in_acc: p?.acc ?? null, project_id: projectId || null },
    { onConflict: "user_id,work_date" }
  );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/attendance", "layout");
  return { ok: true };
}

export async function checkOut(pos: Pos): Promise<{ ok: boolean; error?: string }> {
  const { me } = await getMe();
  const admin = createAdminClient();
  const p = cleanPos(pos);
  const { data: cur } = await admin.from("attendance").select("id, check_in, check_out").eq("user_id", me.id).eq("work_date", todayVN()).maybeSingle();
  if (!cur?.check_in) return { ok: false, error: "Hôm nay bạn chưa vào ca." };
  const { error } = await admin
    .from("attendance")
    .update({ check_out: new Date().toISOString(), out_lat: p?.lat ?? null, out_lng: p?.lng ?? null, out_acc: p?.acc ?? null })
    .eq("id", cur.id);
  if (error) return { ok: false, error: error.message };
  // Ra ca thì dừng luôn việc đang bấm giờ (bỏ qua nếu chưa chạy SQL 007)
  await admin.from("time_entries").update({ ended_at: new Date().toISOString() }).eq("user_id", me.id).is("ended_at", null);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveAttendanceSettings(f: FormData) {
  const { supabase } = await requirePerm("attendance.edit");
  const days = f.getAll("work_days").map(String).filter((d) => /^[1-7]$/.test(d));
  const { error } = await supabase.from("attendance_settings").upsert({
    id: 1,
    work_start: str(f, "work_start") || "08:00",
    work_end: str(f, "work_end") || "17:00",
    lunch_minutes: Math.max(0, Math.min(240, Number(str(f, "lunch_minutes")) || 0)),
    grace_minutes: Math.max(0, Math.min(120, Number(str(f, "grace_minutes")) || 0)),
    work_days: days.join(","),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/attendance", "layout");
}

// Sửa / bổ sung chấm công (quên bấm, đi công tác...)
export async function adminSetAttendance(f: FormData) {
  const { me } = await requirePerm("attendance.edit");
  const admin = createAdminClient();
  const userId = str(f, "user_id");
  const date = str(f, "work_date");
  if (!userId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Chưa chọn nhân viên hoặc ngày.");
  if (f.get("delete") === "1") {
    await admin.from("attendance").delete().eq("user_id", userId).eq("work_date", date);
  } else {
    const tin = str(f, "check_in"), tout = str(f, "check_out");
    if (!tin) throw new Error("Chưa nhập giờ vào.");
    const at = (t: string) => new Date(`${date}T${t.slice(0, 5)}:00+07:00`).toISOString();
    const { error } = await admin.from("attendance").upsert(
      { user_id: userId, work_date: date, check_in: at(tin), check_out: tout ? at(tout) : null, note: str(f, "note"), edited_by: me.id },
      { onConflict: "user_id,work_date" }
    );
    if (error) throw new Error(error.message);
  }
  revalidatePath("/attendance", "layout");
}

// ---------- Bấm giờ theo công việc ----------
const NEED_007 = "Chưa bật tính năng bấm giờ: Giám đốc cần chạy SQL 007 trong Supabase.";

export async function startTimer(taskId: string): Promise<{ ok: boolean; error?: string }> {
  const { supabase, me } = await getMe();
  // chỉ bấm giờ được cho việc mình xem được
  const { data: t } = await supabase.from("tasks").select("*").eq("id", taskId).maybeSingle<Task>();
  if (!t) return { ok: false, error: "Không tìm thấy công việc." };
  if (isClosed(t)) return { ok: false, error: "Việc này đã đóng, không bấm giờ được nữa." };
  if (t.status === "adjust") return { ok: false, error: "Việc đang chờ người giao điều chỉnh, chưa bấm giờ được." };
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const stop = await admin.from("time_entries").update({ ended_at: now }).eq("user_id", me.id).is("ended_at", null);
  if (stop.error) return { ok: false, error: NEED_007 };
  const { error } = await admin.from("time_entries").insert({ user_id: me.id, task_id: taskId, started_at: now });
  if (error) return { ok: false, error: error.message };
  // Bấm giờ là đã nhận và bắt đầu làm: chuyển bước và báo người giao
  if ((t.status === "todo" || t.status === "accepted") && assigneesOf(t).includes(me.id)) {
    const { data: after } = await admin.from("tasks").update({ status: "doing" }).eq("id", taskId).eq("status", t.status).select().maybeSingle<Task>();
    if (after) await afterChange(t, after, me);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function stopTimer(): Promise<{ ok: boolean; error?: string }> {
  const { me } = await getMe();
  const admin = createAdminClient();
  const { error } = await admin.from("time_entries").update({ ended_at: new Date().toISOString() }).eq("user_id", me.id).is("ended_at", null);
  if (error) return { ok: false, error: NEED_007 };
  revalidatePath("/", "layout");
  return { ok: true };
}

// Xóa lần bấm giờ sai (VD quên dừng qua đêm)
export async function deleteTimeEntry(id: string) {
  const { supabase } = await requirePerm("time.edit");
  const admin = createAdminClient();
  // chỉ xóa được trong việc mình xem được
  const { data: e } = await admin.from("time_entries").select("task_id").eq("id", id).maybeSingle();
  const { data: t } = e ? await supabase.from("tasks").select("id").eq("id", e.task_id).maybeSingle() : { data: null };
  if (!t) throw new Error("Không tìm thấy lần bấm giờ này.");
  await admin.from("time_entries").delete().eq("id", id);
  revalidatePath("/", "layout");
}

// ---------- Báo cáo cuối ngày ----------
export async function saveDailyReport(f: FormData) {
  const { supabase, me } = await getMe();
  const summary = str(f, "summary");
  const note = str(f, "note");
  if (!summary && !note) throw new Error("Chưa nhập nội dung báo cáo.");
  const date = todayVN();
  const admin = createAdminClient();
  const { data: old } = await supabase.from("daily_reports").select("id").eq("user_id", me.id).eq("report_date", date).maybeSingle();
  const { error } = await admin
    .from("daily_reports")
    .upsert({ user_id: me.id, report_date: date, summary, note, submitted_at: new Date().toISOString() }, { onConflict: "user_id,report_date" });
  if (error) throw new Error(NEED_007);
  // Báo cho trưởng phòng cùng phòng (lần gửi đầu tiên trong ngày)
  if (!old && me.department_id) {
    const { data: leads } = await admin.from("profiles").select("id").eq("department_id", me.department_id).eq("role", "manager").eq("active", true);
    await notify((leads ?? []).map((l) => l.id), { title: `${me.full_name} đã gửi báo cáo ngày`, body: summary.slice(0, 140), url: "/time/reports" }, me.id);
  }
  revalidatePath("/time", "layout");
}

export async function addReportComment(reportId: string, f: FormData) {
  const { me } = await requirePerm("time.view");
  const body = str(f, "body");
  if (!body) return;
  const admin = createAdminClient();
  const { data: r } = await admin.from("daily_reports").select("user_id, report_date").eq("id", reportId).single();
  if (!r) throw new Error("Không tìm thấy báo cáo.");
  await admin.from("daily_report_comments").insert({ report_id: reportId, author_id: me.id, body });
  await notify([r.user_id], { title: `${me.full_name} nhận xét báo cáo ngày ${r.report_date.slice(8, 10)}/${r.report_date.slice(5, 7)}`, body: body.slice(0, 140), url: `/time/reports?d=${r.report_date}` }, me.id);
  revalidatePath("/time", "layout");
}

// ---------- Ghim dự án / công việc (mỗi người ghim riêng) ----------
const NEED_008 = "Chưa bật tính năng ghim: Giám đốc cần chạy SQL 008 trong Supabase.";
type PinKind = "project" | "task";

async function pinIds(kind: PinKind) {
  const { supabase, me } = await getMe();
  const { data, error } = await supabase.from("pins").select("item_id").eq("user_id", me.id).eq("kind", kind).order("position").order("created_at");
  return { supabase, me, error, ids: (data ?? []).map((r) => r.item_id as string) };
}

/** Ghim (pin = true) hoặc bỏ ghim (pin = false) */
export async function togglePin(kind: PinKind, id: string, pin: boolean): Promise<{ ok: boolean; error?: string }> {
  if (kind !== "project" && kind !== "task") return { ok: false, error: "Sai loại ghim." };
  const { supabase, me, error, ids } = await pinIds(kind);
  if (error) return { ok: false, error: NEED_008 };
  if (pin === ids.includes(id)) return { ok: true };
  if (!pin) {
    const r = await supabase.from("pins").delete().eq("user_id", me.id).eq("kind", kind).eq("item_id", id);
    if (r.error) return { ok: false, error: r.error.message };
  } else {
    // chỉ ghim được thứ mình xem được
    const { data } = await supabase.from(kind === "project" ? "projects" : "tasks").select("id").eq("id", id).maybeSingle();
    if (!data) return { ok: false, error: "Không tìm thấy mục cần ghim." };
    // ghim mới xếp cuối danh sách ghim
    const r = await supabase.from("pins").insert({ user_id: me.id, kind, item_id: id, position: ids.length });
    if (r.error) return { ok: false, error: r.error.message };
  }
  return { ok: true }; // giao diện đã tự đổi ngay khi bấm, không cần tải lại trang
}

/** Lưu thứ tự ưu tiên các mục đã ghim (đầu danh sách = ưu tiên nhất) */
export async function setPinOrder(kind: PinKind, order: string[]): Promise<{ ok: boolean; error?: string }> {
  const { supabase, me, error, ids } = await pinIds(kind);
  if (error) return { ok: false, error: NEED_008 };
  // chỉ xếp những mục đang ghim; mục ghim chưa có trong danh sách gửi lên thì xếp cuối
  const L = [...order.filter((id) => ids.includes(id)), ...ids.filter((id) => !order.includes(id))];
  const r = await supabase
    .from("pins")
    .upsert(L.map((item_id, position) => ({ user_id: me.id, kind, item_id, position })), { onConflict: "user_id,kind,item_id" });
  if (r.error) return { ok: false, error: r.error.message };
  return { ok: true };
}

// ---------- Nhóm việc trong dự án (cần SQL 010) ----------
type GroupResult = { ok: boolean; error?: string; group?: TaskGroup };
const GROUP_COLS = "id, project_id, parent_id, name, position";
const groupError = (m?: string) =>
  !m || m.includes("row-level security") ? "Bạn không có quyền sửa nhóm việc của dự án này." : m.replaceAll("công trình", "dự án"); // câu báo lỗi trong SQL 010 còn dùng tên cũ

/** Vị trí cuối cùng trong nhóm cha */
async function nextGroupPosition(supabase: Awaited<ReturnType<typeof getMe>>["supabase"], projectId: string, parentId: string | null) {
  const q = supabase.from("task_groups").select("position").eq("project_id", projectId);
  const { data } = await (parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null)).order("position", { ascending: false }).limit(1);
  return (data?.[0]?.position ?? 0) + 1;
}

export async function createTaskGroup(projectId: string, parentId: string | null, name: string): Promise<GroupResult> {
  const { supabase } = await getMe();
  const n = name.trim();
  if (!n) return { ok: false, error: "Chưa nhập tên nhóm." };
  const position = await nextGroupPosition(supabase, projectId, parentId);
  const { data, error } = await supabase
    .from("task_groups")
    .insert({ project_id: projectId, parent_id: parentId, name: n, position })
    .select(GROUP_COLS)
    .single<TaskGroup>();
  if (error || !data) return { ok: false, error: groupError(error?.message) };
  revalidatePath("/projects");
  return { ok: true, group: data };
}

export async function renameTaskGroup(id: string, name: string): Promise<GroupResult> {
  const { supabase } = await getMe();
  const n = name.trim();
  if (!n) return { ok: false, error: "Chưa nhập tên nhóm." };
  const { data, error } = await supabase.from("task_groups").update({ name: n }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: groupError(error?.message) };
  revalidatePath("/projects");
  return { ok: true };
}

/** Chuyển nhóm (cùng mọi thứ bên trong) vào nhóm khác; parentId = null là đưa ra ngoài cùng */
export async function moveTaskGroup(id: string, parentId: string | null): Promise<GroupResult> {
  const { supabase } = await getMe();
  const { data: g } = await supabase.from("task_groups").select("project_id").eq("id", id).maybeSingle();
  if (!g) return { ok: false, error: "Không tìm thấy nhóm." };
  const position = await nextGroupPosition(supabase, g.project_id, parentId);
  const { data, error } = await supabase.from("task_groups").update({ parent_id: parentId, position }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: groupError(error?.message) };
  revalidatePath("/projects");
  return { ok: true };
}

/** Lưu thứ tự các nhóm cùng cấp */
export async function setTaskGroupOrder(ids: string[]): Promise<GroupResult> {
  const { supabase } = await getMe();
  const rs = await Promise.all(ids.map((id, i) => supabase.from("task_groups").update({ position: i + 1 }).eq("id", id).select("id")));
  const bad = rs.find((r) => r.error || !r.data?.length);
  if (bad) return { ok: false, error: groupError(bad.error?.message) };
  revalidatePath("/projects");
  return { ok: true };
}

/** Xóa nhóm; việc và nhóm con bên trong chuyển lên nhóm cha */
export async function deleteTaskGroup(id: string): Promise<GroupResult> {
  const { supabase } = await getMe();
  const { error } = await supabase.rpc("delete_task_group", { gid: id });
  if (error) return { ok: false, error: groupError(error.message) };
  revalidatePath("/projects");
  return { ok: true };
}

/** Đưa các việc vào một nhóm; groupId = null là bỏ khỏi nhóm */
export async function setTasksGroup(taskIds: string[], groupId: string | null): Promise<GroupResult> {
  const { supabase } = await getMe();
  const { data, error } = await supabase.from("tasks").update({ group_id: groupId }).in("id", taskIds).select("id, group_id");
  if (error) return { ok: false, error: error.message };
  revalidatePath("/projects");
  const moved = (data ?? []).filter((t) => t.group_id === groupId).length;
  if (moved < taskIds.length) return { ok: false, error: `Có ${taskIds.length - moved} việc chưa chuyển được (không có quyền sửa, hoặc nhóm vừa bị xóa). Tải lại trang để xem danh sách mới nhất.` };
  return { ok: true };
}

// ---------- Bảng thông báo (cần SQL 011) ----------
// Mỗi thao tác trả luôn danh sách mới để màn hình tự cập nhật, không chờ tải lại trang.
type NoticeResult = { error?: string; data?: NoticeData | null };
const noticeError = (m?: string) =>
  !m || m.includes("row-level security") ? "Bạn không có quyền làm thao tác này." : m.replaceAll("công trình", "dự án"); // câu báo lỗi trong SQL 010 còn dùng tên cũ
const noticeUrl = (id: string) => `/notices?id=${id}`;

async function noticeAudience(t: Targets) {
  const { supabase } = await getMe();
  const [{ people }, { data }] = await Promise.all([
    getLookups(),
    supabase.from("notice_groups").select("id, name, member_ids, created_by"),
  ]);
  return recipients(t, people, (data ?? []) as NoticeGroup[]).map((p) => p.id);
}

/** Đăng thông báo mới (id = null) hoặc sửa thông báo đã đăng */
export async function saveNotice(id: string | null, n: { title: string; body: string } & Targets): Promise<NoticeResult> {
  const { supabase, me, can } = await getMe();
  if (!can("notice.post")) return { error: "Bạn chưa có quyền đăng thông báo." };
  const title = n.title.trim();
  const body = n.body.trim();
  if (!title) return { error: "Chưa nhập tiêu đề." };
  if (!hasTarget(n)) return { error: "Chưa chọn nơi nhận thông báo." };
  const targets: Targets = n.to_all
    ? { to_all: true, department_ids: [], group_ids: [], user_ids: [] }
    : { to_all: false, department_ids: n.department_ids, group_ids: n.group_ids, user_ids: n.user_ids };
  let had: string[] = [];
  if (id) {
    const { data: before } = await supabase.from("announcements").select("*").eq("id", id).maybeSingle<NoticeRow>();
    if (!before) return { error: "Không tìm thấy thông báo, có thể đã bị xóa." };
    had = await noticeAudience(before);
  }
  const { data, error } = id
    ? await supabase.from("announcements").update({ title, body, ...targets, edited_at: new Date().toISOString() }).eq("id", id).select("id").maybeSingle()
    : await supabase.from("announcements").insert({ title, body, ...targets, author_id: me.id }).select("id").single();
  if (error || !data) return { error: noticeError(error?.message) };
  // Sửa thông báo thì chỉ báo chuông cho người mới được thêm
  const fresh = (await noticeAudience(targets)).filter((x) => !had.includes(x));
  await notify(fresh, { title: `Thông báo: ${title}`, body: body.slice(0, 140) || `${me.full_name} vừa đăng`, url: noticeUrl(data.id) }, me.id);
  return { data: await loadNotices() };
}

export async function deleteNotice(id: string): Promise<NoticeResult> {
  const { supabase } = await getMe();
  const { data, error } = await supabase.from("announcements").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: noticeError(error?.message) };
  await createAdminClient().from("notifications").delete().eq("url", noticeUrl(id));
  return { data: await loadNotices() };
}

/** Đánh dấu đã đọc, đồng thời tắt chuông của thông báo đó */
export async function markNoticeRead(id: string): Promise<{ ok: boolean }> {
  const { supabase, me } = await getMe();
  const [r] = await Promise.all([
    supabase.from("announcement_reads").upsert({ announcement_id: id, user_id: me.id }, { onConflict: "announcement_id,user_id", ignoreDuplicates: true }),
    supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).eq("url", noticeUrl(id)).is("read_at", null),
  ]);
  return { ok: !r.error };
}

/** Tạo (id = null) hoặc sửa nhóm người nhận */
export async function saveNoticeGroup(id: string | null, name: string, member_ids: string[]): Promise<NoticeResult> {
  const { supabase, me } = await getMe();
  const n = name.trim();
  if (!n) return { error: "Chưa nhập tên nhóm." };
  if (!member_ids.length) return { error: "Chưa chọn người trong nhóm." };
  const { data, error } = id
    ? await supabase.from("notice_groups").update({ name: n, member_ids }).eq("id", id).select("id")
    : await supabase.from("notice_groups").insert({ name: n, member_ids, created_by: me.id }).select("id");
  if (error || !data?.length) return { error: noticeError(error?.message) };
  return { data: await loadNotices() };
}

export async function deleteNoticeGroup(id: string): Promise<NoticeResult> {
  const { supabase } = await getMe();
  const { data, error } = await supabase.from("notice_groups").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: noticeError(error?.message) };
  return { data: await loadNotices() };
}
