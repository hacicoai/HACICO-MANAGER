import Link from "next/link";
import { FItem, FRow, ListScope } from "@/components/ListTools";
import { getLookups, getMe } from "@/lib/data";
import { initials, isLate } from "@/lib/format";
import { loadTasks } from "@/lib/tasks";
import { assigneesOf, isClosed, ROLES } from "@/lib/types";

export default async function People() {
  const [{ me }, lk, tasks] = await Promise.all([getMe(), getLookups(), loadTasks({})]);
  const open = tasks.filter((t) => !isClosed(t));
  const groups = [...lk.departments.map((d) => ({ id: d.id as string | null, name: d.name })), { id: null, name: "Chưa xếp phòng ban" }];
  return (
    <>
      <div className="head">
        <h1>Nhân sự và phòng ban</h1>
        {me.role !== "staff" && <div className="acts"><Link href="/people/scores" className="btn ghost sm">Điểm nhân viên</Link></div>}
      </div>
      <ListScope
        unit="nhân viên"
        placeholder="Tìm tên, chức danh, số điện thoại…"
        depts={lk.departments}
        items={lk.people.filter((u) => u.active).map((u) => ({ id: u.id, q: `${u.full_name} ${u.job_title} ${u.phone}`, dept: u.department_id }))}
      >
      <div className="grid2">
        {groups.map((g) => {
          const us = lk.people.filter((u) => u.active && u.department_id === g.id);
          if (!us.length && g.id === null) return null;
          return (
            <FItem key={g.id ?? "none"} className="panel" ids={us.map((u) => u.id)}>
              <h2>{g.name}</h2>
              <table>
                <thead><tr><th>Nhân viên</th><th>Đang giữ</th><th>Trễ</th></tr></thead>
                <tbody>
                  {us.map((u) => {
                    const L = open.filter((t) => assigneesOf(t).includes(u.id));
                    const late = L.filter(isLate).length;
                    return (
                      <FRow key={u.id} id={u.id}>
                        <td>
                          <div style={{ display: "flex", gap: 8 }}>
                            <span className="avatar">{initials(u.full_name)}</span>
                            <span>
                              <Link href={`/?user=${u.id}`} title="Xem việc của người này" style={{ textDecoration: "none" }}>{u.full_name}</Link>
                              <span className="meta">
                                {u.job_title || ROLES.find((r) => r.key === u.role)?.label}
                                {u.phone && <> · <a href={`tel:${u.phone.replace(/[^+\d]/g, "")}`} title="Bấm để gọi">{u.phone}</a></>}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td>{L.length}</td>
                        <td className={late ? "late" : ""}>{late || ""}</td>
                      </FRow>
                    );
                  })}
                  {!us.length && <tr><td colSpan={3} className="empty">Chưa có nhân viên</td></tr>}
                </tbody>
              </table>
            </FItem>
          );
        })}
      </div>
      </ListScope>
    </>
  );
}
