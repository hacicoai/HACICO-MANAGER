import { repeatLabel, repeatOf } from "@/lib/repeat";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BellSync } from "@/components/Bell";
import ConfirmButton from "@/components/ConfirmButton";
import { addComment, deleteTask, deleteTimeEntry } from "@/app/actions";
import TimerButton from "@/components/TimerButton";
import { PinButton, PinScope } from "@/components/Pin";
import { getPins } from "@/lib/pins";
import { getScores } from "@/lib/scores";
import { createAdminClient } from "@/lib/supabase/admin";
import { entryHours, fmtHours, sumHours, type TimeEntry } from "@/lib/timelog";
import { getRunning, hasTimelog } from "@/lib/timelog-data";
import FileUpload from "@/components/FileUpload";
import SelfTag from "@/components/SelfTag";
import TaskFlow from "@/components/TaskFlow";
import TaskQuick from "@/components/TaskQuick";
import { getLookups, getMe } from "@/lib/data";
import { fmtDate, fmtDateTime, initials, isLate } from "@/lib/format";
import { canScore, hasFlow, isApprover, isDoer } from "@/lib/flow";
import { getGroups, groupPath } from "@/lib/groups";
import { assigneesOf, isClosed, PRIORITIES, selfMadeIds, type Task } from "@/lib/types";

export default async function TaskPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [{ supabase, me, can }, lk] = await Promise.all([getMe(), getLookups()]);
  const { data: t } = await supabase.from("tasks").select("*").eq("id", id).single<Task>();
  if (!t) notFound();
  // Mở việc bằng đường nào (chuông, bảng công việc, thông báo điện thoại) cũng tắt mọi thông báo của việc đó
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).eq("task_id", id).is("read_at", null);
  // Người xem được việc thì xem được toàn bộ giờ đã bấm cho việc đó
  const [{ data: comments }, { data: files }, { data: ents }, running, timelog, pins, groups, scores, { data: prev }, { data: nextT }] = await Promise.all([
    supabase.from("task_comments").select("*").eq("task_id", id).order("created_at"),
    supabase.from("task_files").select("*").eq("task_id", id).order("created_at"),
    createAdminClient().from("time_entries").select("id, user_id, task_id, started_at, ended_at").eq("task_id", id).order("started_at", { ascending: false }).limit(500),
    getRunning(supabase, me.id),
    hasTimelog(supabase),
    getPins(supabase, "task"),
    t.group_id ? getGroups(supabase, t.project_id ?? undefined) : null,
    getScores(supabase, me.role, id),
    // việc cũ / việc mới khi giao lại cho người khác; người không được xem việc kia thì không có liên kết
    supabase.from("tasks").select("id, title, assignee_id, assignee_ids").eq("reassigned_to", id).limit(1).maybeSingle<Task>(),
    supabase.from("tasks").select("id, title, assignee_id, assignee_ids").eq("id", t.reassigned_to ?? id).maybeSingle<Task>(),
  ]);
  const entries = (ents ?? []) as TimeEntry[];
  const logged = sumHours(entries);
  const est = t.estimate_hours != null ? Number(t.estimate_hours) : null;
  const signed = files?.length
    ? (await supabase.storage.from("task-files").createSignedUrls(files.map((f) => f.path), 3600)).data ?? []
    : [];
  const name = (uid: string | null) => lk.people.find((p) => p.id === uid)?.full_name ?? "—";
  const lead = can("task.manage");
  const actor = { id: me.id, admin: me.role === "admin", manage: lead };
  const flow = hasFlow(t);
  const canEdit = flow ? isApprover(t, actor) : lead || assigneesOf(t).includes(me.id) || t.created_by === me.id;
  const canDelete = lead || t.created_by === me.id;
  const project = lk.projects.find((p) => p.id === t.project_id);
  const rows: [string, React.ReactNode][] = [
    ["Người phụ trách", assigneesOf(t).map(name).join(", ") || "—"],
    selfMadeIds([t], lk.people).length
      ? ["Người tạo", <span key="s">{name(t.created_by)} <SelfTag /></span>]
      : ["Người giao", name(t.created_by)],
    ...(t.reassigned_to ? [["Đã giao lại cho", nextT ? <Link key="n" href={`/tasks/${nextT.id}`}>{assigneesOf(nextT).map(name).join(", ") || "người khác"}</Link> : "người khác"] as [string, React.ReactNode]] : []),
    ...(prev ? [["Giao lại từ", <Link key="p" href={`/tasks/${prev.id}`}>việc của {assigneesOf(prev).map(name).join(", ") || "người khác"}</Link>] as [string, React.ReactNode]] : []),
    ["Dự án", project ? <Link href={`/projects#${project.id}`}>{project.name}</Link> : "—"],
    ...(t.group_id && groups ? [["Nhóm việc", groupPath(groups, t.group_id)] as [string, React.ReactNode]] : []),
    ["Phòng ban", lk.departments.find((d) => d.id === t.department_id)?.name ?? "—"],
    ["Ngày bắt đầu", fmtDate(t.start_date) || "—"],
    ["Hạn", <span key="d" className={isLate(t) ? "late" : ""}>{fmtDate(t.due_date) || "—"}{isLate(t) ? " (trễ hạn)" : ""}</span>],
    ["Ưu tiên", PRIORITIES.find((p) => p.key === t.priority)?.label],
    ["Lặp lại", repeatLabel(repeatOf(t))],
  ];
  return (
    <>
      <BellSync id={id} />
      <div className="head">
        <h1>{t.title}</h1>
        <div className="acts">
          {pins && <PinScope task={pins}><PinButton kind="task" id={id} label /></PinScope>}
          {canEdit && <Link href={`/tasks/${id}/edit`} className="btn ghost sm">Sửa</Link>}
          {canDelete && (
            <form action={deleteTask.bind(null, id)}>
              <ConfirmButton ask={`Xóa việc “${t.title}”? Trao đổi, tệp và giờ đã bấm của việc này cũng mất, không lấy lại được.`} className="btn ghost sm" style={{ color: "var(--red)" }}>Xóa</ConfirmButton>
            </form>
          )}
        </div>
      </div>
      <div className="grid2">
        <div>
          <div className="panel">
            {flow ? (
              <TaskFlow id={id} status={t.status} progress={t.progress} note={t.status_note ?? ""} doer={isDoer(t, actor)} approver={canEdit} doers={assigneesOf(t).map(name).join(", ")} reassigned={!!t.reassigned_to} giver={t.created_by ? name(t.created_by) : "người giao"} score={scores && canScore(t, me, lk.people) ? { score: scores[id]?.score ?? null, note: scores[id]?.note ?? "", by: scores[id]?.by ? name(scores[id].by) : "" } : undefined} />
            ) : (
              <TaskQuick id={id} status={t.status} progress={t.progress} canEdit={canEdit} />
            )}
            {t.description && <p style={{ whiteSpace: "pre-wrap" }}>{t.description}</p>}
            <table><tbody>
              {rows.map(([k, v]) => (
                <tr key={k}><th style={{ width: "9em" }}>{k}</th><td>{v}</td></tr>
              ))}
            </tbody></table>
          </div>
          {timelog && (
            <div className="panel">
              <h2>Bấm giờ</h2>
              <div className="acts" style={{ justifyContent: "space-between", marginBottom: 10 }}>
                <div>
                  Đã làm <b className={est != null && logged > est ? "overh" : ""}>{fmtHours(logged)} giờ</b>
                  {est != null ? <> / dự kiến {fmtHours(est)} giờ{logged > est ? ` (vượt ${fmtHours(logged - est)} giờ)` : ""}</> : <span className="meta"> · chưa đặt giờ dự kiến</span>}
                </div>
                {!isClosed(t) && t.status !== "adjust" && <TimerButton taskId={id} running={running} />}
              </div>
              {est != null && est > 0 && (
                <div className="hbar" style={{ marginBottom: 10 }}><i className={logged > est ? "overh" : ""} style={{ width: `${Math.min(100, (logged / est) * 100)}%` }} /></div>
              )}
              {entries.length > 0 ? (
                <table className="stack">
                  <thead><tr><th>Người làm</th><th>Bắt đầu</th><th>Kết thúc</th><th>Số giờ</th>{can("time.edit") && <th></th>}</tr></thead>
                  <tbody>
                    {entries.slice(0, 50).map((e) => (
                      <tr key={e.id}>
                        <td data-l="Người làm">{name(e.user_id)}</td>
                        <td data-l="Bắt đầu">{fmtDateTime(e.started_at)}</td>
                        <td data-l="Kết thúc">{e.ended_at ? fmtDateTime(e.ended_at) : <b>đang chạy</b>}</td>
                        <td data-l="Số giờ">{fmtHours(entryHours(e))}</td>
                        {can("time.edit") && (
                          <td data-l="">
                            <form action={deleteTimeEntry.bind(null, e.id)}>
                              <ConfirmButton ask={`Xóa lần bấm giờ ${fmtDateTime(e.started_at)} của ${name(e.user_id)}?`} className="btn ghost sm" title="Xóa lần bấm giờ sai">Xóa</ConfirmButton>
                            </form>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="meta">Chưa ai bấm giờ cho việc này. Mỗi lần bấm Bắt đầu và Dừng sẽ tự ghi lại, không cần nhập tay số giờ.</p>
              )}
            </div>
          )}
          <div className="panel">
            <h2>Ảnh và tài liệu</h2>
            {files && files.length > 0 && (
              <div className="files" style={{ marginBottom: 10 }}>
                {files.map((f, i) => {
                  const url = signed[i]?.signedUrl ?? undefined;
                  const img = /\.(jpe?g|png|webp|gif|heic)$/i.test(f.name);
                  return (
                    <a key={f.id} href={url} target="_blank" rel="noreferrer">
                      {img && url ? <img src={url} alt={f.name} /> : null}
                      <span>{f.name}</span>
                    </a>
                  );
                })}
              </div>
            )}
            <FileUpload taskId={id} />
          </div>
        </div>
        <div className="panel">
          <h2>Trao đổi</h2>
          <div className="comments">
            {(comments ?? []).map((c) => (
              <div key={c.id} className="comment">
                <div className="meta">
                  <span className="avatar" style={{ width: 24, height: 24, fontSize: 10.5 }}>{initials(name(c.author_id))}</span>
                  <b style={{ color: "var(--ink)" }}>{name(c.author_id)}</b> · {fmtDateTime(c.created_at)}
                </div>
                <p style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{c.body}</p>
              </div>
            ))}
            {!comments?.length && <p className="empty">Chưa có trao đổi nào.</p>}
          </div>
          <form action={addComment.bind(null, id)} className="f" style={{ marginTop: 12 }}>
            <textarea name="body" rows={3} placeholder="Viết trao đổi, báo cáo tiến độ… Mọi người liên quan sẽ nhận thông báo." required />
            <div className="acts"><button className="btn">Gửi</button></div>
          </form>
        </div>
      </div>
    </>
  );
}
