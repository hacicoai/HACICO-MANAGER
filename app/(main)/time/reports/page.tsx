import Link from "next/link";
import { addReportComment } from "@/app/actions";
import { FItem, ListScope } from "@/components/ListTools";
import { NavDate, NavSelect } from "@/components/NavPick";
import TimeTabs, { NeedSql } from "../TimeTabs";
import { getLookups, getMe } from "@/lib/data";
import { fmtDate, fmtDateTime, initials, todayVN } from "@/lib/format";
import { addDays, dayVN, entryHours, fmtHours, sumHours, type DailyReport, type ReportComment, type TimeEntry } from "@/lib/timelog";
import { hasTimelog, loadEntries } from "@/lib/timelog-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { selfMadeIds, type Profile, type Task } from "@/lib/types";

const WD = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
const wdName = (d: string) => WD[new Date(`${d}T00:00:00Z`).getUTCDay()];

export default async function DailyReports({ searchParams }: { searchParams: Promise<{ d?: string; dept?: string }> }) {
  const [{ supabase, me, can }, lk, sp] = await Promise.all([getMe(), getLookups(), searchParams]);
  if (!(await hasTimelog(supabase))) {
    return (
      <>
        <div className="head"><h1>Giờ làm</h1></div>
        <NeedSql />
      </>
    );
  }
  const today = todayVN();
  const lead = can("time.view");
  // Lãnh đạo: xem từng ngày cả công ty. Nhân viên: 14 ngày gần nhất của mình.
  const to = lead ? (sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) && sp.d <= today ? sp.d : today) : today;
  const from = lead ? to : addDays(today, -13);
  const [entries, { data: reps }] = await Promise.all([
    loadEntries(supabase, from, to, lead ? {} : { userId: me.id }),
    supabase.from("daily_reports").select("*").gte("report_date", from).lte("report_date", to).order("report_date", { ascending: false }),
  ]);
  const reports = (reps ?? []) as DailyReport[];
  const { data: cm } = reports.length
    ? await supabase.from("daily_report_comments").select("*").in("report_id", reports.map((r) => r.id)).order("created_at")
    : { data: [] };
  const comments = (cm ?? []) as ReportComment[];
  const taskIds = [...new Set(entries.map((e) => e.task_id))];
  const { data: tk } = taskIds.length ? await createAdminClient().from("tasks").select("*").in("id", taskIds) : { data: [] };
  const selfMade = selfMadeIds((tk ?? []) as Task[], lk.people);
  const title = (id: string) => (tk ?? []).find((t) => t.id === id)?.title ?? "Công việc";
  const name = (uid: string | null) => lk.people.find((p) => p.id === uid)?.full_name ?? "—";

  const Card = ({ who, day }: { who: Profile; day: string }) => {
    const r = reports.find((x) => x.user_id === who.id && x.report_date === day);
    const E = entries.filter((e) => e.user_id === who.id && dayVN(e.started_at) === day);
    const byTask = new Map<string, number>();
    for (const e of E) byTask.set(e.task_id, (byTask.get(e.task_id) ?? 0) + entryHours(e));
    const C = r ? comments.filter((c) => c.report_id === r.id) : [];
    return (
      <div className="report">
        <h3>
          {lead ? (
            <>
              <span className="avatar">{initials(who.full_name)}</span>
              {who.full_name}
            </>
          ) : (
            <>{wdName(day)} {fmtDate(day)}</>
          )}
          <span className="tag">{fmtHours(sumHours(E))} giờ</span>
          {r ? <span className="tag">Đã gửi {fmtDateTime(r.submitted_at).slice(6)}</span> : <span className="tag pri-high">Chưa gửi báo cáo</span>}
          {C.length > 0 && <span className="meta">{C.length} nhận xét</span>}
        </h3>
        {byTask.size > 0 && (
          <div className="meta">
            {[...byTask].map(([id, h]) => (
              <Link key={id} href={`/tasks/${id}`} className="tag" style={{ textDecoration: "none" }}>
                {title(id)}: {fmtHours(h)} giờ{selfMade.includes(id) ? " · ✎ Tự tạo" : ""}
              </Link>
            ))}
          </div>
        )}
        {r?.summary && <p>{r.summary}</p>}
        {r?.note && <p><b>Ghi chú:</b> {r.note}</p>}
        {C.map((c) => (
          <div key={c.id} className="comment" style={{ marginLeft: 12 }}>
            <div className="meta"><b style={{ color: "var(--ink)" }}>{name(c.author_id)}</b> · {fmtDateTime(c.created_at)}</div>
            <p>{c.body}</p>
          </div>
        ))}
        {lead && r && (
          <form action={addReportComment.bind(null, r.id)} className="acts" style={{ marginTop: 6 }}>
            <input name="body" className="inp" placeholder="Nhận xét…" required style={{ flex: 1, minHeight: 38, padding: "6px 10px", border: "1px solid var(--line)", borderRadius: 8, background: "var(--card)" }} />
            <button className="btn sm">Gửi</button>
          </form>
        )}
      </div>
    );
  };

  if (!lead) {
    const days = Array.from({ length: 14 }, (_, i) => addDays(today, -i)).filter(
      (d) => d === today || reports.some((r) => r.report_date === d) || entries.some((e) => dayVN(e.started_at) === d)
    );
    return (
      <>
        <div className="head"><h1>Giờ làm</h1></div>
        <TimeTabs on="reports" />
        <section className="panel">
          <h2>Báo cáo ngày của tôi (14 ngày gần đây)</h2>
          {days.map((d) => <Card key={d} who={me} day={d} />)}
          <p className="meta" style={{ marginTop: 8 }}><Link href="/time#bao-cao">Viết báo cáo hôm nay</Link></p>
        </section>
      </>
    );
  }

  const people = lk.people.filter((p) => p.active && (!sp.dept || p.department_id === sp.dept));
  const sent = people.filter((p) => reports.some((r) => r.user_id === p.id)).length;
  const q = (d: string) => `/time/reports?d=${d}${sp.dept ? `&dept=${sp.dept}` : ""}`;
  return (
    <>
      <div className="head"><h1>Giờ làm</h1></div>
      <TimeTabs on="reports" />
      <section className="panel">
        <div className="head" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>{wdName(to)} {fmtDate(to)}: {sent}/{people.length} người đã gửi</h2>
          <div className="acts">
            <Link className="btn ghost sm" href={q(addDays(to, -1))}>‹ Ngày trước</Link>
            {to < today && <Link className="btn ghost sm" href={q(addDays(to, 1))}>Ngày sau ›</Link>}
            {to < today && <Link className="btn ghost sm" href={q(today)}>Hôm nay</Link>}
            <NavDate label="Chọn ngày" value={to} max={today} href={`/time/reports?${sp.dept ? `dept=${sp.dept}&` : ""}d=`} />
            <NavSelect label="Phòng ban" value={sp.dept ?? ""} options={[{ id: "", name: "Tất cả phòng ban" }, ...lk.departments].map((d) => ({ value: d.id, name: d.name, href: `/time/reports?d=${to}${d.id ? `&dept=${d.id}` : ""}` }))} />
          </div>
        </div>
        <p className="meta">Giờ được tính tự động từ các lần bấm Bắt đầu / Dừng trên công việc. Nhân viên gửi báo cáo ở tab “Hôm nay của tôi”.</p>
        <ListScope
          unit="nhân viên"
          placeholder="Tìm tên nhân viên…"
          tagLabel="Đã gửi và chưa gửi"
          tags={[{ id: "sent", name: "Đã gửi báo cáo" }, { id: "none", name: "Chưa gửi báo cáo" }]}
          items={people.map((p) => ({ id: p.id, q: p.full_name, tags: [reports.some((r) => r.user_id === p.id) ? "sent" : "none"] }))}
        >
        {[...people]
          .sort((a, b) => Number(reports.some((r) => r.user_id === b.id)) - Number(reports.some((r) => r.user_id === a.id)))
          .map((p) => <FItem key={p.id + to} ids={[p.id]}><Card who={p} day={to} /></FItem>)}
        </ListScope>
        {!people.length && <p className="empty">Chưa có nhân sự.</p>}
      </section>
    </>
  );
}
