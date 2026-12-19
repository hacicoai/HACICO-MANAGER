import Link from "next/link";
import { redirect } from "next/navigation";
import { saveDepartment, saveProjectKind, saveStage, saveViewScopes, saveWorkflow } from "@/app/actions";
import NewEmployeeForm from "@/components/NewEmployeeForm";
import { getLookups, getMe } from "@/lib/data";
import { ROLES, SCOPES } from "@/lib/types";

function ListEditor({ title, items, action, hint, workflowId, addLabel = "Thêm mới…", id, notice }: { title: string; items: { id: string; name: string; position: number }[]; action: (f: FormData) => Promise<void>; hint: string; workflowId?: string; addLabel?: string; id?: string; notice?: string }) {
  return (
    <section className="panel" id={id}>
      <h2>{title}</h2>
      <p className="meta" style={{ marginTop: -6 }}>{hint}</p>
      {notice && <p className="meta" style={{ color: "var(--red)" }}>{notice}</p>}
      {items.map((it) => (
        <form key={it.id} action={action} className="acts" style={{ marginBottom: 6 }}>
          <input type="hidden" name="id" value={it.id} />
          <input className="inp" name="position" defaultValue={it.position} style={{ width: 64 }} aria-label="Thứ tự" />
          <input className="inp" name="name" defaultValue={it.name} style={{ flex: 1, width: "auto" }} aria-label="Tên" />
          <button className="btn ghost sm">Lưu</button>
          <button className="btn ghost sm" name="delete" value="1" style={{ color: "var(--red)" }}>Xóa</button>
        </form>
      ))}
      {items.length === 0 && <p className="meta">Chưa có mục nào.</p>}
      <form action={action} className="acts" style={{ marginTop: 10 }}>
        {workflowId && <input type="hidden" name="workflow_id" value={workflowId} />}
        <input className="inp" name="position" placeholder="TT" style={{ width: 64 }} aria-label="Thứ tự" />
        <input className="inp" name="name" placeholder={addLabel} style={{ flex: 1, width: "auto" }} aria-label="Tên mới" required />
        <button className="btn sm">Thêm</button>
      </form>
    </section>
  );
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ qt?: string; loai_dang_dung?: string }> }) {
  const [{ me }, lk, sp] = await Promise.all([getMe(), getLookups(), searchParams]);
  const cur = lk.workflows.find((w) => w.id === sp.qt) ?? lk.workflows[0];
  if (me.role !== "admin") redirect("/");
  const dept = (id: string | null) => lk.departments.find((d) => d.id === id)?.name ?? "—";
  return (
    <>
      <div className="head"><h1>Quản trị</h1></div>
      <section className="panel">
        <h2>Nhân viên ({lk.people.filter((p) => p.active).length})</h2>
        <table className="stack">
          <thead><tr><th>Họ tên</th><th>Chức danh</th><th>Phòng ban</th><th>Quyền</th><th></th></tr></thead>
          <tbody>
            {lk.people.map((p) => (
              <tr key={p.id} style={p.active ? undefined : { opacity: 0.5 }}>
                <td>{p.full_name}{!p.active && " (đã khóa)"}</td>
                <td>{p.job_title}</td>
                <td>{dept(p.department_id)}</td>
                <td>{ROLES.find((r) => r.key === p.role)?.label}</td>
                <td><Link href={`/admin/users/${p.id}`} className="btn ghost sm">Sửa</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="panel" id="quyen-xem">
        <h2>Quyền xem công việc</h2>
        <p className="meta" style={{ marginTop: -6 }}>
          Chọn mỗi nhóm được xem tới đâu, áp dụng cho Bảng công việc, Tổng quan và Công trình. Quản trị luôn thấy tất cả.
          Ai cũng luôn thấy việc mình được giao và việc mình giao cho người khác.
        </p>
        <form action={saveViewScopes} className="acts" style={{ flexWrap: "wrap", gap: 12 }}>
          {(["manager", "staff"] as const).map((r) => (
            <label key={r} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <b>{ROLES.find((x) => x.key === r)?.label}</b>
              <select className="inp" name={r} defaultValue={lk.scopes[r]} style={{ width: "auto" }}>
                {SCOPES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
          ))}
          <button className="btn sm">Lưu quyền xem</button>
        </form>
      </section>
      <section className="panel">
        <h2>Thêm nhân viên</h2>
        <NewEmployeeForm departments={lk.departments} />
      </section>
      <div className="grid2">
        <ListEditor title="Phòng ban" items={lk.departments} action={saveDepartment} hint="Số bên trái là thứ tự hiển thị." />
        <ListEditor
          id="loai-cong-trinh"
          title="Loại công trình"
          items={lk.kinds}
          action={saveProjectKind}
          addLabel="Tên loại mới…"
          hint="Chọn khi tạo công trình. Số bên trái là thứ tự; loại đứng đầu là mặc định."
          notice={sp.loai_dang_dung ? `Không xóa được: đang có ${sp.loai_dang_dung} công trình thuộc loại này. Hãy đổi loại cho các công trình đó trước.` : undefined}
        />
      </div>
      <div className="grid2" id="quy-trinh">
        <section className="panel">
          <h2>Danh sách quy trình</h2>
          <p className="meta" style={{ marginTop: -6 }}>
            Bấm <b>Các bước</b> để xem và sửa các bước của quy trình đó. Quy trình đứng đầu là mặc định khi tạo công trình. Xóa quy trình sẽ xóa luôn các bước của nó.
          </p>
          {lk.workflows.map((w) => {
            const on = w.id === cur?.id;
            const n = lk.stages.filter((s) => s.workflow_id === w.id).length;
            return (
              <form key={w.id} action={saveWorkflow} className="acts" style={{ marginBottom: 6, padding: 4, borderRadius: 10, background: on ? "var(--lime)" : undefined }}>
                <input type="hidden" name="id" value={w.id} />
                <input className="inp" name="position" defaultValue={w.position} style={{ width: 56 }} aria-label="Thứ tự" />
                <input className="inp" name="name" defaultValue={w.name} style={{ flex: 1, width: "auto", minWidth: 140 }} aria-label="Tên quy trình" />
                <Link href={`/admin?qt=${w.id}#quy-trinh`} className={on ? "btn sm" : "btn ghost sm"} aria-current={on ? "true" : undefined}>
                  Các bước ({n})
                </Link>
                <button className="btn ghost sm">Lưu</button>
                <button className="btn ghost sm" name="delete" value="1" style={{ color: "var(--red)" }}>Xóa</button>
              </form>
            );
          })}
          <form action={saveWorkflow} className="acts" style={{ marginTop: 10 }}>
            <input className="inp" name="position" placeholder="TT" style={{ width: 56 }} aria-label="Thứ tự" />
            <input className="inp" name="name" placeholder="Tên quy trình mới…" style={{ flex: 1, width: "auto" }} aria-label="Tên quy trình mới" required />
            <button className="btn sm">Thêm</button>
          </form>
        </section>
        {cur ? (
          <ListEditor
            key={cur.id}
            title={`Các bước: ${cur.name}`}
            items={lk.stages.filter((s) => s.workflow_id === cur.id)}
            action={saveStage}
            workflowId={cur.id}
            addLabel="Thêm bước…"
            hint="Số bên trái là thứ tự bước. Sửa xong bấm Lưu ở dòng đó."
          />
        ) : (
          <section className="panel"><p className="meta">Chưa có quy trình nào. Thêm quy trình ở bên trái.</p></section>
        )}
      </div>
    </>
  );
}
