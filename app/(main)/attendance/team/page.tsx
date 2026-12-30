import Link from "next/link";
import { redirect } from "next/navigation";
import { adminSetAttendance, saveAttendanceSettings } from "@/app/actions";
import ConfirmButton from "@/components/ConfirmButton";
import { FRow, ListScope } from "@/components/ListTools";
import { NavSelect } from "@/components/NavPick";
import AttTabs from "../AttTabs";
import { getLookups, getMe } from "@/lib/data";
import { getAttSettings, loadAttendance, monthParam } from "@/lib/attendance-data";
import { computeDay, fmtCong, fmtMinutes, isWorkDay, mapLink, monthDays, shiftMonth, summarize, timeVN, WEEKDAYS, weekday, type Attendance } from "@/lib/attendance";
import { fmtDate, initials, todayVN } from "@/lib/format";

function Cell({ a, d, today, s }: { a: Attendance | undefined; d: string; today: string; s: Parameters<typeof computeDay>[1] }) {
  const r = computeDay(a, s);
  const off = !isWorkDay(d, s);
  if (!r) {
    const absent = d < today && !off;
    return <td className={`${off ? "off" : ""} ${absent ? "cx" : ""}`} title={absent ? "Nghỉ / không chấm công" : undefined}>{absent ? "✗" : ""}</td>;
  }
  const tip = `Vào ${timeVN(a?.check_in)}${a?.check_out ? `, ra ${timeVN(a.check_out)}` : ""}${r.late ? `, muộn ${fmtMinutes(r.late)}` : ""}${a?.note ? ` · ${a.note}` : ""}`;
  if (r.open) return <td className={off ? "off" : ""} title={tip}>{d < today ? <span className="cx">?</span> : <span className="c1">•</span>}</td>;
  const txt = r.cong === 1 ? "1" : r.cong === 0.5 ? "½" : "0";
  return (
    <td className={off ? "off" : ""} title={tip}>
      <span className={r.cong === 1 ? "c1" : "ch"}>{txt}</span>
      {r.late ? <sup className="cx">m</sup> : null}
    </td>
  );
}

export default async function TeamAttendance({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const [{ supabase, can }, lk, sp] = await Promise.all([getMe(), getLookups(), searchParams]);
  if (!can("attendance.view")) redirect("/attendance");
  const today = todayVN();
  const month = monthParam(sp.m, today.slice(0, 7));
  const days = monthDays(month);
  const [s, rows, todayRows] = await Promise.all([
    getAttSettings(supabase),
    loadAttendance(supabase, days[0], days[days.length - 1]),
    loadAttendance(supabase, today, today),
  ]);
  const people = lk.people.filter((p) => p.active);
  const dept = (id: string | null) => lk.departments.find((d) => d.id === id)?.name ?? "";
  const projectName = (id: string | null) => lk.projects.find((p) => p.id === id)?.name ?? "";
  const todayBy = new Map(todayRows.map((r) => [r.user_id, r]));
  const inCount = todayRows.filter((r) => r.check_in).length;
  const [y, m] = month.split("-");

  return (
    <>
      <div className="head"><h1>Chấm công</h1></div>
      <AttTabs on="team" />
      <ListScope
        unit="nhân viên"
        placeholder="Tìm tên nhân viên…"
        depts={lk.departments}
        tagLabel="Hôm nay: tất cả"
        tags={[{ id: "none", name: "Hôm nay chưa chấm" }, { id: "in", name: "Hôm nay đã vào ca" }, { id: "late", name: "Hôm nay đi muộn" }]}
        items={people.map((p) => {
          const a = todayBy.get(p.id);
          return { id: p.id, q: p.full_name, dept: p.department_id, tags: [a?.check_in ? "in" : "none", ...(computeDay(a, s)?.late ? ["late"] : [])] };
        })}
      >

      <section className="panel">
        <h2>Hôm nay {fmtDate(today)}: {inCount}/{people.length} người đã vào ca</h2>
        <table className="stack">
          <thead><tr><th>Nhân viên</th><th>Vào ca</th><th>Ra ca</th><th>Nơi làm</th></tr></thead>
          <tbody>
            {people.map((p) => {
              const a = todayBy.get(p.id);
              const r = computeDay(a, s);
              const inMap = mapLink(a?.in_lat ?? null, a?.in_lng ?? null);
              const outMap = mapLink(a?.out_lat ?? null, a?.out_lng ?? null);
              return (
                <FRow key={p.id} id={p.id}>
                  <td data-l="">
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span className="avatar">{initials(p.full_name)}</span>
                      <span>{p.full_name}<span className="meta">{dept(p.department_id)}</span></span>
                    </div>
                  </td>
                  <td data-l="Vào ca" className={r?.late ? "late" : !a ? "meta" : ""}>
                    {a?.check_in ? (
                      <>
                        {timeVN(a.check_in)}
                        {r?.late ? ` (muộn ${fmtMinutes(r.late)})` : ""}{" "}
                        {inMap ? <a href={inMap} target="_blank" rel="noreferrer">Xem vị trí</a> : <span className="meta">không có vị trí</span>}
                      </>
                    ) : "Chưa chấm"}
                  </td>
                  <td data-l="Ra ca">
                    {a?.check_out ? (
                      <>
                        {timeVN(a.check_out)}{" "}
                        {outMap ? <a href={outMap} target="_blank" rel="noreferrer">Xem vị trí</a> : <span className="meta">không có vị trí</span>}
                      </>
                    ) : ""}
                  </td>
                  <td data-l="Nơi làm">{a ? projectName(a.project_id) || "Văn phòng" : ""}</td>
                </FRow>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <div className="head" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>Bảng công tháng {m}/{y}</h2>
          <div className="acts">
            <NavSelect label="Chọn tháng" value={month} options={[...new Set([month, ...Array.from({ length: 24 }, (_, i) => shiftMonth(today.slice(0, 7), -i))])].sort().reverse().map((x) => ({ value: x, name: `Tháng ${x.slice(5)}/${x.slice(0, 4)}`, href: `/attendance/team?m=${x}` }))} />
            <Link className="btn ghost sm" href={`/attendance/team?m=${shiftMonth(month, -1)}`}>‹ Tháng trước</Link>
            {month < today.slice(0, 7) && <Link className="btn ghost sm" href={`/attendance/team?m=${shiftMonth(month, 1)}`}>Tháng sau ›</Link>}
            <a className="btn sm" href={`/attendance/export?m=${month}`}>Tải file Excel</a>
          </div>
        </div>
        <p className="meta" style={{ marginTop: 0 }}>
          <span className="c1">1</span> đủ công · <span className="ch">½</span> nửa công · <span className="cx">m</span> đi muộn · <span className="cx">?</span> quên ra ca · <span className="cx">✗</span> nghỉ · ô xám là ngày nghỉ của công ty. Rê chuột (hoặc chạm) vào ô để xem giờ.
        </p>
        <div className="sheet">
          <table>
            <thead>
              <tr>
                <th>Nhân viên</th>
                {days.map((d) => (
                  <th key={d} className={isWorkDay(d, s) ? "" : "off"}>{d.slice(8)}<br /><small>{WEEKDAYS[weekday(d) - 1].short}</small></th>
                ))}
                <th>Công</th><th>Muộn</th><th>Quên ra</th><th>Nghỉ</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const mine = rows.filter((r) => r.user_id === p.id);
                const by = new Map(mine.map((r) => [r.work_date, r]));
                const sum = summarize(mine, days, s, today);
                return (
                  <FRow key={p.id} id={p.id}>
                    <td>{p.full_name}</td>
                    {days.map((d) => <Cell key={d} a={by.get(d)} d={d} today={today} s={s} />)}
                    <td><b>{fmtCong(sum.cong)}</b></td>
                    <td className={sum.lateTimes ? "late" : ""}>{sum.lateTimes || ""}</td>
                    <td className={sum.missingOut ? "late" : ""}>{sum.missingOut || ""}</td>
                    <td>{sum.absent || ""}</td>
                  </FRow>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      </ListScope>

      {can("attendance.edit") && (
        <div className="grid2">
          <section className="panel">
            <h2>Sửa hoặc bổ sung chấm công</h2>
            <p className="meta" style={{ marginTop: -6 }}>Dùng khi nhân viên quên bấm, đi công tác, điện thoại hỏng… Nhập lại giờ vào, giờ ra của ngày đó.</p>
            <form action={adminSetAttendance} style={{ display: "grid", gap: 10 }}>
              <label className="lbl">Nhân viên
                <select className="inp" name="user_id" required defaultValue="">
                  <option value="" disabled>Chọn nhân viên…</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                </select>
              </label>
              <label className="lbl">Ngày<input className="inp" type="date" name="work_date" defaultValue={today} max={today} required /></label>
              <div className="acts">
                <label className="lbl" style={{ flex: 1 }}>Giờ vào<input className="inp" type="time" name="check_in" defaultValue={s.work_start.slice(0, 5)} /></label>
                <label className="lbl" style={{ flex: 1 }}>Giờ ra<input className="inp" type="time" name="check_out" defaultValue={s.work_end.slice(0, 5)} /></label>
              </div>
              <label className="lbl">Lý do<input className="inp" name="note" placeholder="VD: quên chấm, đi công tác" /></label>
              <div className="acts">
                <button className="btn">Lưu</button>
                <ConfirmButton ask="Xóa giờ chấm công của nhân viên này trong ngày đã chọn?" className="btn ghost" name="delete" value="1" style={{ color: "var(--red)" }} formNoValidate>Xóa ngày này</ConfirmButton>
              </div>
            </form>
          </section>
          <section className="panel">
            <h2>Giờ làm việc của công ty</h2>
            <form action={saveAttendanceSettings} style={{ display: "grid", gap: 10 }}>
              <div className="acts">
                <label className="lbl" style={{ flex: 1 }}>Giờ vào<input className="inp" type="time" name="work_start" defaultValue={s.work_start.slice(0, 5)} required /></label>
                <label className="lbl" style={{ flex: 1 }}>Giờ ra<input className="inp" type="time" name="work_end" defaultValue={s.work_end.slice(0, 5)} required /></label>
              </div>
              <div className="acts">
                <label className="lbl" style={{ flex: 1 }}>Nghỉ trưa (phút, từ 12:00)<input className="inp" type="number" min={0} max={240} name="lunch_minutes" defaultValue={s.lunch_minutes} /></label>
                <label className="lbl" style={{ flex: 1 }}>Cho phép muộn (phút)<input className="inp" type="number" min={0} max={120} name="grace_minutes" defaultValue={s.grace_minutes} /></label>
              </div>
              <div className="lbl">Ngày làm việc
                <div className="daychk">
                  {WEEKDAYS.map((w) => (
                    <label key={w.n}><input type="checkbox" name="work_days" value={w.n} defaultChecked={s.work_days.split(",").includes(String(w.n))} />{w.label}</label>
                  ))}
                </div>
              </div>
              <p className="meta" style={{ margin: 0 }}>Làm đủ 7/8 giờ chuẩn tính 1 công, đủ một nửa số đó tính ½ công.</p>
              <div><button className="btn">Lưu giờ làm việc</button></div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
