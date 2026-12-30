import Link from "next/link";
import CheckInCard from "@/components/CheckInCard";
import { NavSelect } from "@/components/NavPick";
import AttTabs from "./AttTabs";
import { getLookups, getMe } from "@/lib/data";
import { getAttSettings, loadAttendance, monthParam } from "@/lib/attendance-data";
import { computeDay, fmtCong, fmtMinutes, isWorkDay, mapLink, monthDays, shiftMonth, summarize, timeVN, WEEKDAYS, weekday } from "@/lib/attendance";
import { fmtDate, todayVN } from "@/lib/format";

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const [{ supabase, me, can }, lk, sp] = await Promise.all([getMe(), getLookups(), searchParams]);
  const today = todayVN();
  const month = monthParam(sp.m, today.slice(0, 7));
  const days = monthDays(month);
  const [s, rows, todayRows] = await Promise.all([
    getAttSettings(supabase),
    loadAttendance(supabase, days[0], days[days.length - 1], me.id),
    loadAttendance(supabase, today, today, me.id),
  ]);
  const t = todayRows[0];
  const sum = summarize(rows, days, s, today);
  const by = new Map(rows.map((r) => [r.work_date, r]));
  const lead = can("attendance.view");
  const projectName = (id: string | null) => lk.projects.find((p) => p.id === id)?.name;
  const [y, m] = month.split("-");
  const shown = days.filter((d) => d <= today && (by.has(d) || isWorkDay(d, s))).reverse();
  return (
    <>
      <div className="head"><h1>Chấm công</h1></div>
      {lead && <AttTabs on="me" />}
      <section className="panel">
        <h2 style={{ textAlign: "center" }}>Hôm nay, {WEEKDAYS[weekday(today) - 1].label.toLowerCase()} {fmtDate(today)}</h2>
        <CheckInCard
          checkedIn={!!t?.check_in}
          checkedOut={!!t?.check_out}
          inTime={timeVN(t?.check_in)}
          outTime={timeVN(t?.check_out)}
          projects={lk.projects.map((p) => ({ id: p.id, name: p.name }))}
        />
        <p className="meta" style={{ justifyContent: "center", marginTop: 12 }}>
          Giờ làm: {s.work_start.slice(0, 5)} – {s.work_end.slice(0, 5)}, nghỉ trưa {s.lunch_minutes} phút. Đi muộn quá {s.grace_minutes} phút sẽ bị ghi nhận.
        </p>
      </section>

      <section className="panel">
        <div className="head" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>Tháng {m}/{y}</h2>
          <div className="acts">
            <NavSelect label="Chọn tháng" value={month} options={[...new Set([month, ...Array.from({ length: 24 }, (_, i) => shiftMonth(today.slice(0, 7), -i))])].sort().reverse().map((x) => ({ value: x, name: `Tháng ${x.slice(5)}/${x.slice(0, 4)}`, href: `/attendance?m=${x}` }))} />
            <Link className="btn ghost sm" href={`/attendance?m=${shiftMonth(month, -1)}`}>‹ Tháng trước</Link>
            {month < today.slice(0, 7) && <Link className="btn ghost sm" href={`/attendance?m=${shiftMonth(month, 1)}`}>Tháng sau ›</Link>}
          </div>
        </div>
        <div className="kpis">
          <div className="kpi"><strong>{fmtCong(sum.cong)}</strong>Công</div>
          <div className={`kpi ${sum.lateTimes ? "red" : ""}`}><strong>{sum.lateTimes}</strong>Lần đi muộn</div>
          <div className="kpi"><strong>{sum.earlyTimes}</strong>Lần về sớm</div>
          <div className={`kpi ${sum.missingOut ? "red" : ""}`}><strong>{sum.missingOut}</strong>Quên ra ca</div>
          <div className="kpi"><strong>{sum.absent}</strong>Ngày nghỉ</div>
        </div>
        <table>
          <thead><tr><th>Ngày</th><th>Vào</th><th>Ra</th><th>Công</th><th>Ghi chú</th></tr></thead>
          <tbody>
            {shown.map((d) => {
              const a = by.get(d);
              const r = computeDay(a, s);
              const notes = [
                r?.late ? `Muộn ${fmtMinutes(r.late)}` : "",
                r?.early ? `Về sớm ${fmtMinutes(r.early)}` : "",
                r?.open && d < today ? "Quên ra ca" : "",
                !a && d < today ? "Nghỉ" : "",
                a && projectName(a.project_id) ? `Tại: ${projectName(a.project_id)}` : "",
                a?.note ?? "",
                a?.edited_by ? "(quản lý đã sửa)" : "",
              ].filter(Boolean);
              const inMap = mapLink(a?.in_lat ?? null, a?.in_lng ?? null);
              const outMap = mapLink(a?.out_lat ?? null, a?.out_lng ?? null);
              return (
                <tr key={d}>
                  <td>{WEEKDAYS[weekday(d) - 1].short} {fmtDate(d).slice(0, 5)}</td>
                  <td className={r?.late ? "late" : ""}>{inMap ? <a href={inMap} target="_blank" rel="noreferrer">{timeVN(a?.check_in)}</a> : timeVN(a?.check_in)}</td>
                  <td>{outMap ? <a href={outMap} target="_blank" rel="noreferrer">{timeVN(a?.check_out)}</a> : timeVN(a?.check_out)}</td>
                  <td>{r?.cong != null ? fmtCong(r.cong) : ""}</td>
                  <td className={!a || r?.open ? "late" : ""} style={{ fontSize: 13 }}>{notes.join(" · ")}</td>
                </tr>
              );
            })}
            {!shown.length && <tr><td colSpan={5} className="empty">Chưa có dữ liệu tháng này</td></tr>}
          </tbody>
        </table>
        <p className="meta" style={{ marginTop: 8 }}>Bấm vào giờ để xem vị trí lúc chấm trên bản đồ. Quên chấm hoặc chấm sai, báo quản lý sửa.</p>
      </section>
    </>
  );
}
