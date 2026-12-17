import Link from "next/link";
import { notFound } from "next/navigation";
import { addComment, deleteTask } from "@/app/actions";
import FileUpload from "@/components/FileUpload";
import TaskQuick from "@/components/TaskQuick";
import { getLookups, getMe } from "@/lib/data";
import { fmtDate, fmtDateTime, initials, isLate } from "@/lib/format";
import { PRIORITIES, type Task } from "@/lib/types";

export default async function TaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ n?: string }>;
}) {
  const { id } = await params;
  const { n } = await searchParams;
  const [{ supabase, me }, lk] = await Promise.all([getMe(), getLookups()]);
  if (n) await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n).is("read_at", null);
  const { data: t } = await supabase.from("tasks").select("*").eq("id", id).single<Task>();
  if (!t) notFound();
  const [{ data: comments }, { data: files }] = await Promise.all([
    supabase.from("task_comments").select("*").eq("task_id", id).order("created_at"),
    supabase.from("task_files").select("*").eq("task_id", id).order("created_at"),
  ]);
  const signed = files?.length
    ? (await supabase.storage.from("task-files").createSignedUrls(files.map((f) => f.path), 3600)).data ?? []
    : [];
  const name = (uid: string | null) => lk.people.find((p) => p.id === uid)?.full_name ?? "—";
  const lead = me.role !== "staff";
  const canEdit = lead || t.assignee_id === me.id || t.created_by === me.id;
  const canDelete = lead || t.created_by === me.id;
  const project = lk.projects.find((p) => p.id === t.project_id);
  const rows: [string, React.ReactNode][] = [
    ["Người phụ trách", name(t.assignee_id)],
    ["Người giao", name(t.created_by)],
    ["Công trình", project ? <Link href={`/projects#${project.id}`}>{project.name}</Link> : "—"],
    ["Phòng ban", lk.departments.find((d) => d.id === t.department_id)?.name ?? "—"],
    ["Hạn", <span key="d" className={isLate(t) ? "late" : ""}>{fmtDate(t.due_date) || "—"}{isLate(t) ? " (trễ hạn)" : ""}</span>],
    ["Ưu tiên", PRIORITIES.find((p) => p.key === t.priority)?.label],
    ["Lặp lại", t.repeat_monthly ? "Hằng tháng" : "Không"],
  ];
  return (
    <>
      <div className="head">
        <h1>{t.title}</h1>
        <div className="acts">
          {canEdit && <Link href={`/tasks/${id}/edit`} className="btn ghost sm">Sửa</Link>}
          {canDelete && (
            <form action={deleteTask.bind(null, id)}>
              <button className="btn ghost sm" style={{ color: "var(--red)" }}>Xóa</button>
            </form>
          )}
        </div>
      </div>
      <div className="grid2">
        <div>
          <div className="panel">
            <TaskQuick id={id} status={t.status} progress={t.progress} canEdit={canEdit} />
            {t.description && <p style={{ whiteSpace: "pre-wrap" }}>{t.description}</p>}
            <table><tbody>
              {rows.map(([k, v]) => (
                <tr key={k}><th style={{ width: "9em" }}>{k}</th><td>{v}</td></tr>
              ))}
            </tbody></table>
          </div>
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
