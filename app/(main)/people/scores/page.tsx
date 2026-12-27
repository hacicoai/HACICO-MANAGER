import Link from "next/link";
import { notFound } from "next/navigation";
import { getLookups, getMe } from "@/lib/data";
import { flowReady } from "@/lib/flow-data";
import { dayVN, todayVN } from "@/lib/format";
import { loadClosedTasks } from "@/lib/scores";
import { assigneesOf } from "@/lib/types";

const num = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

/** Tổng điểm của nhân viên theo tháng (?p=2026-12) hoặc năm (?p=2026), tính theo ngày việc được đóng */
export default async function ScoresPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const [{ me, supabase }, lk, sp] = await Promise.all([getMe(), getLookups(), searchParams]);
  if (me.role === "staff") notFound();
  if (!(await flowReady(supabase))) {
    return <><div className="head"><h1>Điểm nhân viên</h1></div><p className="msg">Chưa bật chấm điểm: cần chạy SQL 016 trong Supabase.</p></>;
  }
  const today = todayVN();
  const p = /^20\d\d(-(0[1-9]|1[0-2]))?$/.test(sp.p ?? "") ? sp.p! : today.slice(0, 7);
  const y = +p.slice(0, 4), m = p.length > 4 ? +p.slice(5) : 0; // m = 0: xem cả năm
  const ym = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}`;
  const from = m ? p : ym(y, 1);
  const next = m ? (m === 12 ? ym(y + 1, 1) : ym(y, m + 1)) : ym(y + 1, 1);
  const prevP = m ? (m === 1 ? ym(y - 1, 12) : ym(y, m - 1)) : String(y - 1);
  const nextP = m ? next : String(y + 1);
  const tasks = await loadClosedTasks(from, next);

  // Quản trị thấy mọi người; trưởng phòng thấy người phòng mình, không thấy điểm của chính mình
  const people = lk.people.filter((u) => me.role === "admin" || (!!me.department_id && u.department_id === me.department_id && u.id !== me.id));
  const rows = people
    .map((u) => {
      // việc trưởng phòng cùng làm thì chỉ Quản trị chấm và xem
      const L = tasks.filter((t) => assigneesOf(t).includes(u.id) && (me.role === "admin" || !assigneesOf(t).includes(me.id)));
      const done = L.filter((t) => t.status === "done");
      const scored = done.filter((t) => t.score !== null);
      const sum = (list: typeof scored) => list.reduce((a, t) => a + (t.score ?? 0), 0);
      return {
        u,
        total: sum(scored),
        n: scored.length,
        wait: done.length - scored.length,
        failed: L.length - done.length,
        months: m ? [] : Array.from({ length: 12 }, (_, i) => {
          const M = scored.filter((t) => dayVN(new Date(t.completed_at)).slice(0, 7) === ym(y, i + 1));
          return M.length ? sum(M) : null;
        }),
      };
    })
    .filter((r) => r.u.active || r.n || r.wait || r.failed)
    .sort((a, b) => b.total - a.total || b.n - a.n || a.u.full_name.localeCompare(b.u.full_name, "vi"));
  const dept = (id: string | null) => lk.departments.find((d) => d.id === id)?.name;
  return (
    <>
      <div className="head">
        <h1>Điểm nhân viên {m ? `tháng ${m}/${y}` : `năm ${y}`}</h1>
        <div className="acts"><Link href="/people" className="btn ghost sm">Về Nhân sự</Link></div>
      </div>
      <div className="acts" style={{ marginBottom: 10 }}>
        <Link href={`/people/scores?p=${m ? p : y === +today.slice(0, 4) ? today.slice(0, 7) : ym(y, 1)}`} className={m ? "btn sm" : "btn ghost sm"}>Theo tháng</Link>
        <Link href={`/people/scores?p=${y}`} className={m ? "btn ghost sm" : "btn sm"}>Theo năm</Link>
        <Link href={`/people/scores?p=${prevP}`} className="btn ghost sm">← {m ? "Tháng" : "Năm"} trước</Link>
        <Link href={`/people/scores?p=${nextP}`} className="btn ghost sm">{m ? "Tháng" : "Năm"} sau →</Link>
      </div>
      <section className="panel" style={{ overflowX: "auto" }}>
        {rows.length ? (
          <table className="stack">
            <thead>
              <tr>
                <th>Nhân viên</th><th className="num">Tổng điểm</th><th className="num">Việc đã chấm</th><th className="num">Điểm trung bình</th>
                <th className="num">Chưa chấm</th><th className="num">Không hoàn thành</th>
                {!m && Array.from({ length: 12 }, (_, i) => <th key={i} className="num">T{i + 1}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.u.id}>
                  <td data-l="Nhân viên">{r.u.full_name}{dept(r.u.department_id) && <div className="meta">{dept(r.u.department_id)}</div>}</td>
                  <td data-l="Tổng điểm" className="num"><b>{num(r.total)}</b></td>
                  <td data-l="Việc đã chấm" className="num">{r.n}</td>
                  <td data-l="Điểm trung bình" className="num">{r.n ? num(r.total / r.n) : "—"}</td>
                  <td data-l="Chưa chấm" className="num">{r.wait || "—"}</td>
                  <td data-l="Không hoàn thành" className={`num ${r.failed ? "late" : ""}`}>{r.failed || "—"}</td>
                  {r.months.map((v, i) => <td key={i} data-l={`Tháng ${i + 1}`} className="num">{v === null ? "—" : num(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="empty">{me.role === "manager" && !me.department_id ? "Bạn chưa được xếp vào phòng ban nào." : "Chưa có nhân viên nào."}</p>}
      </section>
      <p className="meta">
        Tính theo ngày việc được bấm Hoàn thành. Việc nhiều người cùng làm thì mỗi người đều được tính điểm đó. Việc Không hoàn thành đếm riêng, không cộng điểm. Chỉ Quản trị và trưởng phòng thấy trang này.
      </p>
    </>
  );
}
