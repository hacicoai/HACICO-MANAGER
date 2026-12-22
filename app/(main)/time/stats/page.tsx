import Link from "next/link";
import TimeTabs, { NeedSql } from "../TimeTabs";
import { getLookups, getMe } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { fmtDate, fmtShort, todayVN } from "@/lib/format";
import { addDays, dayVN, entryHours, fmtHours, PERIODS, periodRange, sumHours, type TimeEntry } from "@/lib/timelog";
import { hasTimelog, loadEntries, loadTaskEntries } from "@/lib/timelog-data";
import SelfTag from "@/components/SelfTag";
import { selfMadeIds, type Task } from "@/lib/types";

function Bar({ v, max, over }: { v: number; max: number; over?: boolean }) {
  return <div className="hbar"><i className={over ? "overh" : ""} style={{ width: `${max ? Math.min(100, (v / max) * 100) : 0}%` }} /></div>;
}

export default async function TimeStats({ searchParams }: { searchParams: Promise<{ p?: string; dept?: string }> }) {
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
  const { key, from, to } = periodRange(sp.p, today);
  const people = lk.people.filter((p) => (lead ? p.active || p.id === me.id : p.id === me.id) && (!sp.dept || p.department_id === sp.dept));
  const ids = new Set(people.map((p) => p.id));
  const entries = (await loadEntries(supabase, from, to, lead ? {} : { userId: me.id })).filter((e) => ids.has(e.user_id));
  const taskIds = [...new Set(entries.map((e) => e.task_id))];
  const admin = createAdminClient();
  const { data: tk } = taskIds.length ? await admin.from("tasks").select("*").in("id", taskIds) : { data: [] };
  const tasks = (tk ?? []) as Task[];
  const selfMade = selfMadeIds(tasks, lk.people);
  // tổng giờ từ trước tới nay của các việc này (để so với giờ dự kiến)
  const allEnt = lead ? await loadTaskEntries(admin, taskIds) : await loadTaskEntries(supabase, taskIds);
  const task = (id: string) => tasks.find((t) => t.id === id);
  const projName = (id: string | null | undefined) => lk.projects.find((p) => p.id === id)?.name ?? "(Không thuộc dự án)";

  const total = sumHours(entries);
  const byPerson = people
    .map((p) => {
      const E = entries.filter((e) => e.user_id === p.id);
      return { p, h: sumHours(E), days: new Set(E.map((e) => dayVN(e.started_at))).size, n: E.length };
    })
    .sort((a, b) => b.h - a.h);
  const maxP = Math.max(0, ...byPerson.map((x) => x.h));

  const projMap = new Map<string, { h: number; users: Set<string> }>();
  for (const e of entries) {
    const k = task(e.task_id)?.project_id ?? "";
    const v = projMap.get(k) ?? { h: 0, users: new Set<string>() };
    v.h += entryHours(e);
    v.users.add(e.user_id);
    projMap.set(k, v);
  }
  const byProject = [...projMap].sort((a, b) => b[1].h - a[1].h);
  const maxJ = Math.max(0, ...byProject.map((x) => x[1].h));

  const byTask = taskIds
    .map((id) => {
      const t = task(id);
      const all = sumHours(allEnt.filter((e) => e.task_id === id));
      const est = t?.estimate_hours != null ? Number(t.estimate_hours) : null;
      return { id, t, h: sumHours(entries.filter((e) => e.task_id === id)), all, est, over: est != null && all > est };
    })
    .sort((a, b) => Number(b.over) - Number(a.over) || b.h - a.h);
  const overCount = byTask.filter((x) => x.over).length;
  const doneOk = byTask.filter((x) => x.t?.status === "done" && x.est != null && !x.over).length;

  const days: string[] = [];
  for (let d = from; d <= to && d <= today; d = addDays(d, 1)) days.push(d);
  const cell = (uid: string, d: string) => sumHours(entries.filter((e: TimeEntry) => e.user_id === uid && dayVN(e.started_at) === d));
  const q = (p: string) => `/time/stats?p=${p}${sp.dept ? `&dept=${sp.dept}` : ""}`;

  return (
    <>
      <div className="head"><h1>Giờ làm</h1></div>
      <TimeTabs on="stats" />
      <div className="acts" style={{ marginBottom: 14 }}>
        {PERIODS.map((p) => (
          <Link key={p.key} href={q(p.key)} className={p.key === key ? "btn sm" : "btn ghost sm"}>{p.label}</Link>
        ))}
        {lead && (
          <form className="acts">
            <input type="hidden" name="p" value={key} />
            <select name="dept" defaultValue={sp.dept ?? ""} className="btn ghost sm" aria-label="Phòng ban">
              <option value="">Tất cả phòng ban</option>
              {lk.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <button className="btn ghost sm">Lọc</button>
          </form>
        )}
        <span className="meta">{fmtDate(from)} – {fmtDate(to)}</span>
      </div>

      <div className="kpis">
        <div className="kpi"><strong>{fmtHours(total)}</strong>Giờ đã ghi trong kỳ</div>
        {lead && <div className="kpi"><strong>{byPerson.filter((x) => x.h).length}/{people.length}</strong>Người có bấm giờ</div>}
        <div className="kpi"><strong>{taskIds.length}</strong>Công việc có làm</div>
        <div className={`kpi ${overCount ? "red" : ""}`}><strong>{overCount}</strong>Việc vượt giờ dự kiến</div>
        <div className="kpi"><strong>{doneOk}</strong>Việc xong đúng giờ dự kiến</div>
      </div>

      <div className="grid2">
        <section className="panel">
          <h2>Theo nhân sự</h2>
          <table className="stack">
            <thead><tr><th>Nhân sự</th><th>Số giờ</th><th>Ngày có làm</th><th style={{ width: "30%" }}></th></tr></thead>
            <tbody>
              {byPerson.map(({ p, h, days: d }) => (
                <tr key={p.id}>
                  <td data-l="Nhân sự">{p.full_name}</td>
                  <td data-l="Số giờ"><b>{fmtHours(h)}</b></td>
                  <td data-l="Ngày có làm">{d}</td>
                  <td data-l=""><Bar v={h} max={maxP} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel">
          <h2>Theo dự án</h2>
          <table className="stack">
            <thead><tr><th>Dự án</th><th>Số giờ</th><th>Số người</th><th style={{ width: "30%" }}></th></tr></thead>
            <tbody>
              {byProject.map(([pid, v]) => (
                <tr key={pid || "none"}>
                  <td data-l="Dự án">{pid ? <Link href={`/projects#${pid}`}>{projName(pid)}</Link> : projName(null)}</td>
                  <td data-l="Số giờ"><b>{fmtHours(v.h)}</b></td>
                  <td data-l="Số người">{v.users.size}</td>
                  <td data-l=""><Bar v={v.h} max={maxJ} /></td>
                </tr>
              ))}
              {!byProject.length && <tr><td colSpan={4} className="empty">Chưa có giờ nào trong kỳ này.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>

      <section className="panel">
        <h2>Theo công việc</h2>
        <table className="stack">
          <thead><tr><th>Công việc</th><th>Dự án</th><th>Giờ trong kỳ</th><th>Tổng đã ghi / dự kiến</th><th></th></tr></thead>
          <tbody>
            {byTask.map((x) => (
              <tr key={x.id}>
                <td data-l="Công việc"><Link href={`/tasks/${x.id}`}>{x.t?.title ?? "Công việc"}</Link>{selfMade.includes(x.id) && <> <SelfTag /></>}</td>
                <td data-l="Dự án">{projName(x.t?.project_id)}</td>
                <td data-l="Giờ trong kỳ">{fmtHours(x.h)}</td>
                <td data-l="Tổng / dự kiến" className={x.over ? "overh" : ""}>
                  {fmtHours(x.all)} / {x.est != null ? fmtHours(x.est) : "chưa đặt"}
                  {x.over ? ` (vượt ${fmtHours(x.all - x.est!)})` : ""}
                </td>
                <td data-l="">{x.est ? <Bar v={x.all} max={x.est} over={x.over} /> : null}</td>
              </tr>
            ))}
            {!byTask.length && <tr><td colSpan={5} className="empty">Chưa có giờ nào trong kỳ này.</td></tr>}
          </tbody>
        </table>
      </section>

      {days.length > 0 && (
        <section className="panel">
          <h2>Bảng giờ từng ngày</h2>
          <div className="sheet">
            <table>
              <thead>
                <tr>
                  <th>Nhân sự</th>
                  {days.map((d) => <th key={d}>{fmtShort(d)}</th>)}
                  <th>Tổng</th>
                </tr>
              </thead>
              <tbody>
                {byPerson.map(({ p, h }) => (
                  <tr key={p.id}>
                    <td>{p.full_name}</td>
                    {days.map((d) => {
                      const v = cell(p.id, d);
                      return <td key={d}>{v ? fmtHours(v) : ""}</td>;
                    })}
                    <td><b>{fmtHours(h)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
