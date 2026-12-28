import Link from "next/link";
import SelfTag from "@/components/SelfTag";
import { getLookups } from "@/lib/data";
import { fmtDate, isLate, todayVN } from "@/lib/format";
import { loadTasks } from "@/lib/tasks";
import { assigneesOf, isClosed, selfMadeIds, STATUSES, type Task } from "@/lib/types";

function Track({ L }: { L: Task[] }) {
  const n = L.length || 1;
  return (
    <div className="track">
      {STATUSES.map((s) => (
        <i key={s.key} style={{ width: `${(L.filter((t) => t.status === s.key).length / n) * 100}%`, background: s.color }} />
      ))}
    </div>
  );
}

export default async function Dashboard() {
  const [lk, tasks] = await Promise.all([getLookups(), loadTasks({})]);
  const open = tasks.filter((t) => !isClosed(t));
  const late = open.filter(isLate).sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
  const selfMade = selfMadeIds(open, lk.people);
  const today = todayVN(), wk = todayVN(7);
  const soon = open.filter((t) => t.due_date && t.due_date >= today && t.due_date <= wk);
  const review = open.filter((t) => t.status === "review" || t.status === "adjust");
  const done30 = tasks.filter((t) => t.status === "done");
  const names = (t: Task) => assigneesOf(t).map((id) => lk.people.find((p) => p.id === id)?.full_name).filter(Boolean).join(", ") || "Chưa giao";
  const k: [string, number, string, string?][] = [
    ["Đang mở", open.length, "/"],
    ["Trễ hạn", late.length, "#late", "red"],
    ["Đến hạn trong 7 ngày", soon.length, "/"],
    ["Chờ duyệt, điều chỉnh", review.length, "#review"],
    ["Xong trong 30 ngày", done30.length, "/"],
  ];
  const load = lk.people
    .filter((p) => p.active)
    .map((p) => ({ p, n: open.filter((t) => assigneesOf(t).includes(p.id)).length, l: late.filter((t) => assigneesOf(t).includes(p.id)).length }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
    .slice(0, 10);
  const max = Math.max(1, ...load.map((x) => x.n));
  return (
    <>
      <div className="head"><h1>Tổng quan</h1></div>
      <div className="kpis">
        {k.map(([l, v, href, c]) => (
          <a key={l} href={href} className={`kpi ${c ?? ""}`}><strong>{v}</strong>{l}</a>
        ))}
      </div>
      <div className="grid2">
        <section className="panel">
          <h2>Công việc theo phòng ban</h2>
          <div className="legend">{STATUSES.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}</div>
          {lk.departments.map((d) => {
            const L = tasks.filter((t) => t.department_id === d.id);
            return (
              <Link key={d.id} href={`/?dept=${d.id}`} className="row" style={{ textDecoration: "none" }}>
                <span>{d.name.replace(/^Phòng /, "")}</span><Track L={L} /><span>{L.length}</span>
              </Link>
            );
          })}
        </section>
        <section className="panel">
          <h2>Ai đang giữ nhiều việc nhất</h2>
          {load.map(({ p, n, l }) => (
            <Link key={p.id} href={`/?user=${p.id}`} className="row" style={{ textDecoration: "none" }}>
              <span>{p.full_name}</span>
              <div className="track"><i style={{ width: `${(n / max) * 100}%`, background: "var(--g2)" }} /></div>
              <span>{n}{l ? <span className="late"> ({l})</span> : null}</span>
            </Link>
          ))}
          {!load.length && <p className="empty">Không có việc đang mở.</p>}
          <p className="meta">Số trong ngoặc đỏ là việc trễ hạn.</p>
        </section>
        <section className="panel" id="late">
          <h2>Việc trễ hạn cần xử lý</h2>
          {late.length ? (
            <table><tbody>
              {late.map((t) => (
                <tr key={t.id}>
                  <td><Link href={`/tasks/${t.id}`}>{t.title}</Link>{selfMade.includes(t.id) && <> <SelfTag /></>}<div className="meta">{names(t)}</div></td>
                  <td className="late">{fmtDate(t.due_date)}</td>
                </tr>
              ))}
            </tbody></table>
          ) : <p className="empty">Không có việc trễ hạn.</p>}
        </section>
        <section className="panel" id="review">
          <h2>Việc chờ người giao xử lý</h2>
          {review.length ? (
            <table><tbody>
              {review.map((t) => (
                <tr key={t.id}>
                  <td><Link href={`/tasks/${t.id}`}>{t.title}</Link>{selfMade.includes(t.id) && <> <SelfTag /></>}<div className="meta">{names(t)} · {t.status === "adjust" ? "Điều chỉnh, chờ đồng ý" : "Chờ duyệt"}</div></td>
                  <td>{fmtDate(t.due_date)}</td>
                </tr>
              ))}
            </tbody></table>
          ) : <p className="empty">Không có việc nào.</p>}
        </section>
      </div>
    </>
  );
}
