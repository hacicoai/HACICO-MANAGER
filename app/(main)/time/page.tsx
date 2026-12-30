import Link from "next/link";
import { saveDailyReport } from "@/app/actions";
import TimerButton, { Elapsed } from "@/components/TimerButton";
import TimeTabs, { NeedSql } from "./TimeTabs";
import { getLookups, getMe } from "@/lib/data";
import { fmtDate, fmtDateTime, fmtShort, initials, isLate, todayVN } from "@/lib/format";
import { entryHours, fmtHours, sumHours, type DailyReport, type ReportComment } from "@/lib/timelog";
import { getRunning, hasTimelog, loadEntries, loadTaskEntries } from "@/lib/timelog-data";
import { loadOpenTasksOf } from "@/lib/tasks";
import type { Task } from "@/lib/types";

export default async function TimeToday() {
  const [{ supabase, me }, lk] = await Promise.all([getMe(), getLookups()]);
  if (!(await hasTimelog(supabase))) {
    return (
      <>
        <div className="head"><h1>Giờ làm</h1></div>
        <NeedSql />
      </>
    );
  }
  const today = todayVN();
  const [running, todayEntries, tasks, { data: rep }] = await Promise.all([
    getRunning(supabase, me.id),
    loadEntries(supabase, today, today, { userId: me.id }),
    loadOpenTasksOf(me.id),
    supabase.from("daily_reports").select("*").eq("user_id", me.id).eq("report_date", today).maybeSingle<DailyReport>(),
  ]);
  // việc đã bấm giờ hôm nay nhưng không còn trong danh sách (đã xong, việc người khác)
  const extraIds = [...new Set(todayEntries.map((e) => e.task_id))].filter((id) => !tasks.some((t) => t.id === id));
  const { data: extra } = extraIds.length ? await supabase.from("tasks").select("*").in("id", extraIds) : { data: [] };
  const allTasks = [...tasks, ...((extra ?? []) as Task[])];
  const allEntries = await loadTaskEntries(supabase, tasks.map((t) => t.id));
  const { data: comments } = rep
    ? await supabase.from("daily_report_comments").select("*").eq("report_id", rep.id).order("created_at")
    : { data: [] };

  const title = (id: string) => allTasks.find((t) => t.id === id)?.title ?? "Công việc";
  const project = (t: Task | undefined) => lk.projects.find((p) => p.id === t?.project_id)?.name;
  const name = (uid: string | null) => lk.people.find((p) => p.id === uid)?.full_name ?? "—";
  const todayTotal = sumHours(todayEntries);
  const byTask = new Map<string, number>();
  for (const e of todayEntries) byTask.set(e.task_id, (byTask.get(e.task_id) ?? 0) + entryHours(e));
  const autoSummary = [...byTask].map(([id, h]) => `- ${title(id)}: ${fmtHours(h)} giờ`).join("\n");

  return (
    <>
      <div className="head"><h1>Giờ làm</h1></div>
      <TimeTabs on="today" />

      <section className="panel" style={{ textAlign: "center" }}>
        <h2>Hôm nay {fmtDate(today)}: {fmtHours(todayTotal)} giờ</h2>
        {running ? (
          <div className="clock">
            <div className="meta" style={{ justifyContent: "center" }}>Đang bấm giờ</div>
            <Link href={`/tasks/${running.task_id}`} style={{ fontWeight: 600, fontSize: 18 }}>{running.title}</Link>
            <div className="clock-now"><Elapsed since={running.started_at} /></div>
            <TimerButton taskId={running.task_id} running={running} big />
          </div>
        ) : (
          <p className="meta" style={{ justifyContent: "center" }}>
            {todayTotal ? "Không có việc nào đang chạy." : "Hôm nay chưa bấm giờ."} Chọn một việc bên dưới rồi bấm Bắt đầu.
          </p>
        )}
      </section>

      <div className="grid2">
        <section className="panel">
          <div className="head" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>Việc của tôi ({tasks.length})</h2>
            {me.role === "staff" && <Link href="/tasks/new?self=1" className="btn ghost sm">+ Tự tạo việc</Link>}
          </div>
          {tasks.map((t) => {
            const total = sumHours(allEntries.filter((e) => e.task_id === t.id));
            const est = t.estimate_hours != null ? Number(t.estimate_hours) : null;
            const over = est != null && total > est;
            return (
              <div key={t.id} className="report" style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <div style={{ flex: 1 }}>
                  <Link href={`/tasks/${t.id}`} style={{ fontWeight: 600 }}>{t.title}</Link>
                  <div className="meta">
                    {project(t) && <span>{project(t)}</span>}
                    {t.due_date && <span className={isLate(t) ? "late" : ""}>hạn {fmtShort(t.due_date)}{isLate(t) ? " (trễ)" : ""}</span>}
                    {byTask.get(t.id) ? <span>hôm nay {fmtHours(byTask.get(t.id)!)} giờ</span> : null}
                    <span className={over ? "overh" : ""}>
                      tổng {fmtHours(total)}{est != null ? ` / ${fmtHours(est)}` : ""} giờ{over ? " (vượt dự kiến)" : ""}
                    </span>
                  </div>
                </div>
                <TimerButton taskId={t.id} running={running} />
              </div>
            );
          })}
          {!tasks.length && <p className="empty">Bạn chưa được giao việc nào đang mở.</p>}
        </section>

        <div>
          <section className="panel">
            <h2>Chi tiết bấm giờ hôm nay</h2>
            {todayEntries.length ? (
              <table className="stack">
                <thead><tr><th>Công việc</th><th>Từ</th><th>Đến</th><th>Số giờ</th></tr></thead>
                <tbody>
                  {todayEntries.map((e) => (
                    <tr key={e.id}>
                      <td data-l="Công việc"><Link href={`/tasks/${e.task_id}`}>{title(e.task_id)}</Link></td>
                      <td data-l="Từ">{fmtDateTime(e.started_at).slice(6)}</td>
                      <td data-l="Đến">{e.ended_at ? fmtDateTime(e.ended_at).slice(6) : <b>đang chạy</b>}</td>
                      <td data-l="Số giờ">{fmtHours(entryHours(e))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty">Hôm nay chưa bấm giờ.</p>
            )}
          </section>

          <section className="panel" id="bao-cao">
            <h2>Báo cáo cuối ngày</h2>
            {rep && <p className="msg">Đã gửi lúc {fmtDateTime(rep.submitted_at).slice(6)}. Có thể sửa và gửi lại trong ngày.</p>}
            <form action={saveDailyReport} className="f" style={{ marginTop: 8 }}>
              <label>
                Tổng kết trong ngày (đã làm được gì)
                <textarea name="summary" rows={5} defaultValue={rep?.summary ?? autoSummary} placeholder="Ví dụ: Lắp xong tủ báo cháy tầng 2, mai đi dây tầng 3." />
              </label>
              <label>
                Ghi chú cuối ngày (vướng mắc, việc ngày mai)
                <textarea name="note" rows={3} defaultValue={rep?.note ?? ""} />
              </label>
              <div className="acts">
                <button className="btn">{rep ? "Cập nhật báo cáo" : "Gửi báo cáo ngày"}</button>
                <span className="meta">Quản lý xem và nhận xét, không cần duyệt.</span>
              </div>
            </form>
            {(comments ?? []).length > 0 && (
              <div className="comments" style={{ marginTop: 12 }}>
                <h3 style={{ fontSize: 16 }}>Nhận xét của quản lý</h3>
                {((comments ?? []) as ReportComment[]).map((c) => (
                  <div key={c.id} className="comment">
                    <div className="meta">
                      <span className="avatar" style={{ width: 24, height: 24, fontSize: 10.5 }}>{initials(name(c.author_id))}</span>
                      <b style={{ color: "var(--ink)" }}>{name(c.author_id)}</b> · {fmtDateTime(c.created_at)}
                    </div>
                    <p style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{c.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
