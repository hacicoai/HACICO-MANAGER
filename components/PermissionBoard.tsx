"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { deletePermGroup, savePermGroup } from "@/app/actions";
import AssigneePicker from "@/components/AssigneePicker";
import Dialog from "@/components/Dialog";
import { cleanPerms, PERM_SECTIONS, PERMS, permsOf, type PermGroup } from "@/lib/perms";
import { ROLES, type Profile } from "@/lib/types";

type Draft = { id: string | null; role: PermGroup["role"]; name: string; perms: string[]; members: string[] };
type Result = { error?: string; data?: PermGroup[] | null };

/** Màn hình Phân quyền: quyền của từng chức vụ, các nhóm quyền tự lập và quyền thực tế của từng người */
export default function PermissionBoard({ initial, people }: { initial: PermGroup[]; people: Profile[] }) {
  const [groups, setGroups] = useState(initial);
  const [cur, setCur] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const key = JSON.stringify(initial);
  useEffect(() => setGroups(initial), [key]);

  const run = async (call: () => Promise<Result>, ok: string) => {
    setBusy(true);
    setErr("");
    setMsg("");
    const r: Result = await call().catch(() => ({ error: "Mất kết nối, chưa lưu được. Thử lại sau." }));
    setBusy(false);
    if (r.data) setGroups(r.data);
    if (r.error) return setErr(r.error);
    setCur(null);
    setMsg(ok);
  };
  const open = (d: Draft) => {
    setErr("");
    setMsg("");
    setCur(d);
  };
  const edit = (g: PermGroup) =>
    open({ id: g.id, role: g.role, name: g.name, perms: g.perms, members: g.member_ids });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (cur) run(() => savePermGroup(cur.id, { name: cur.name, perms: cur.perms, member_ids: cur.members }), `Đã lưu quyền của ${cur.name.trim()}.`);
  };
  const remove = (g: PermGroup) => {
    if (window.confirm(`Xóa nhóm “${g.name}”? ${g.member_ids.length} người trong nhóm sẽ mất các quyền của nhóm này.`)) run(() => deletePermGroup(g.id), `Đã xóa nhóm ${g.name}.`);
  };
  const names = (g: PermGroup) => people.filter((p) => g.member_ids.includes(p.id)).map((p) => p.full_name).join(", ");
  const custom = groups.filter((g) => !g.role);

  const Card = ({ g }: { g: PermGroup }) => (
    <div className="report">
      <h3>
        {g.name}
        <span className="tag">{g.role ? people.filter((p) => p.role === g.role).length : people.filter((p) => g.member_ids.includes(p.id)).length} người</span>
      </h3>
      {!g.role && <p className="meta">{names(g) || "Chưa có ai trong nhóm"}</p>}
      <div className="meta" style={{ margin: "6px 0 8px" }}>
        {g.perms.length ? PERMS.filter((p) => g.perms.includes(p.key)).map((p) => <span key={p.key} className="tag">✓ {p.label}</span>) : "Chỉ có quyền cơ bản"}
      </div>
      <div className="acts">
        <button type="button" className="btn ghost sm" onClick={() => edit(g)}>{g.role ? "Sửa quyền" : "Sửa quyền và người"}</button>
        {!g.role && <button type="button" className="btn ghost sm" style={{ color: "var(--red)" }} disabled={busy} onClick={() => remove(g)}>Xóa</button>}
      </div>
    </div>
  );

  return (
    <>
      {msg && <p className="msg" role="status">✓ {msg}</p>}
      {err && !cur && <p className="msg err" role="alert">{err}</p>}
      <div className="grid2">
        <section className="panel">
          <h2>Quyền theo chức vụ</h2>
          <p className="meta" style={{ marginTop: -6 }}>Quản trị luôn có mọi quyền. Hai chức vụ dưới đây áp dụng cho tất cả người giữ chức vụ đó.</p>
          {groups.filter((g) => g.role).map((g) => <Card key={g.id} g={g} />)}
        </section>
        <section className="panel">
          <div className="head">
            <h2 style={{ margin: 0 }}>Nhóm quyền ({custom.length})</h2>
            <button type="button" className="btn sm" onClick={() => open({ id: null, role: null, name: "", perms: [], members: [] })}>+ Tạo nhóm</button>
          </div>
          <p className="meta" style={{ marginTop: -6 }}>Người trong nhóm có thêm quyền của nhóm, ngoài quyền của chức vụ. Một người vào được nhiều nhóm.</p>
          {custom.map((g) => <Card key={g.id} g={g} />)}
          {!custom.length && <p className="empty">Chưa có nhóm nào. VD: Kế toán – chấm công, Phụ trách nhân sự.</p>}
        </section>
      </div>

      <section className="panel">
        <h2>Quyền của từng người</h2>
        <table className="stack">
          <thead><tr><th>Nhân viên</th><th>Chức vụ</th><th>Nhóm quyền</th><th>Đang có quyền</th><th></th></tr></thead>
          <tbody>
            {people.map((p) => {
              const has = permsOf(p, groups);
              return (
                <tr key={p.id}>
                  <td data-l="Nhân viên"><b>{p.full_name}</b></td>
                  <td data-l="Chức vụ">{ROLES.find((r) => r.key === p.role)?.label}</td>
                  <td data-l="Nhóm quyền">{custom.filter((g) => g.member_ids.includes(p.id)).map((g) => g.name).join(", ") || "—"}</td>
                  <td data-l="Quyền">{p.role === "admin" ? "Tất cả" : PERMS.filter((x) => has.includes(x.key)).map((x) => x.label).join(" · ") || "Cơ bản"}</td>
                  <td data-l=""><Link href={`/admin/users/${p.id}`} className="btn ghost sm">Sửa</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="meta" style={{ marginTop: 8 }}>Quyền cơ bản ai cũng có: giao việc, làm việc của mình, chấm công, bấm giờ, gửi báo cáo ngày, xem thông báo gửi cho mình.</p>
      </section>

      {cur && (
        <Dialog title={cur.role ? `Quyền của ${cur.name}` : cur.id ? "Sửa nhóm quyền" : "Tạo nhóm quyền"} onClose={() => setCur(null)}>
          <form className="f" onSubmit={submit}>
            {!cur.role && (
              <label>Tên nhóm<input value={cur.name} onChange={(e) => setCur({ ...cur, name: e.target.value })} placeholder="VD: Kế toán – chấm công" required maxLength={100} /></label>
            )}
            {PERM_SECTIONS.map((s) => (
              <fieldset key={s.title} className="permset">
                <legend>{s.title}</legend>
                {s.perms.map((p) => (
                  <label key={p.key} className="check">
                    <input
                      type="checkbox"
                      checked={cur.perms.includes(p.key)}
                      disabled={p.key === "attendance.view" && cur.perms.includes("attendance.edit")}
                      onChange={(e) => setCur({ ...cur, perms: cleanPerms(e.target.checked ? [...cur.perms, p.key] : cur.perms.filter((x) => x !== p.key)) })}
                    />
                    <span>{p.label}{p.hint && <small>{p.hint}</small>}</span>
                  </label>
                ))}
              </fieldset>
            ))}
            {!cur.role && <AssigneePicker label="Người trong nhóm" none="chưa chọn ai" people={people} value={cur.members} onChange={(members) => setCur({ ...cur, members })} />}
            {err && <p className="msg err" role="alert">{err}</p>}
            <div className="acts"><button className="btn" disabled={busy}>{busy ? "Đang lưu…" : cur.id ? "Lưu" : "Tạo nhóm"}</button></div>
          </form>
        </Dialog>
      )}
    </>
  );
}
