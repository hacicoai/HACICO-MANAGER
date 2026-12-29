import Link from "next/link";
import { redirect } from "next/navigation";
import { saveDepartment, saveProjectKind, saveStage, saveWorkflow } from "@/app/actions";
import AdminTabs from "./AdminTabs";
import ConfirmButton from "@/components/ConfirmButton";
import { DataTable, ListScope } from "@/components/ListTools";
import NewEmployeeForm from "@/components/NewEmployeeForm";
import { getLookups, getMe } from "@/lib/data";
import { loadPermGroups } from "@/lib/perms-data";
import { ROLES } from "@/lib/types";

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
          <ConfirmButton ask={`Xóa “${it.name}”?`} className="btn ghost sm" name="delete" value="1" style={{ color: "var(--red)" }}>Xóa</ConfirmButton>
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
  const [{ supabase, me, can }, lk, sp] = await Promise.all([getMe(), getLookups(), searchParams]);
  const cur = lk.workflows.find((w) => w.id === sp.qt) ?? lk.workflows[0];
  const people = can("people.manage");
  const catalog = can("catalog.manage");
  if (!people && !catalog) redirect("/");
  const isAdmin = me.role === "admin";
  const groups = isAdmin ? await loadPermGroups(supabase) : null;
  const groupNames = (id: string) => (groups ?? []).filter((g) => !g.role && g.member_ids.includes(id)).map((g) => g.name);
  const dept = (id: string | null) => lk.departments.find((d) => d.id === id)?.name ?? "—";
  return (
    <>
      <div className="head"><h1>Quản trị</h1></div>
      {isAdmin && <AdminTabs on="main" />}
      {people && <>
      <section className="panel">
        <h2>Nhân viên ({lk.people.filter((p) => p.active).length})</h2>
        <ListScope
          unit="nhân viên"
          placeholder="Tìm tên, chức danh, số điện thoại…"
          depts={lk.departments}
          tagLabel="Tất cả chức vụ"
          tags={[...ROLES.map((r) => ({ id: r.key as string, name: r.label })), { id: "locked", name: "Đã khóa" }]}
          items={lk.people.map((p) => ({ id: p.id, q: `${p.full_name} ${p.job_title} ${p.phone}`, dept: p.department_id, tags: p.active ? [p.role] : ["locked"] }))}
        >
          <DataTable
            empty="Chưa có nhân viên."
            start="Theo tên"
            cols={[{ label: "Họ tên" }, { label: "Chức danh" }, { label: "Điện thoại" }, { label: "Phòng ban" }, { label: "Quyền" }, { label: "", sort: false }]}
            rows={lk.people.map((p) => {
              const d = p.department_id ? dept(p.department_id) : null;
              const role = [ROLES.find((r) => r.key === p.role)?.label, ...groupNames(p.id)].join(", ");
              return {
                id: p.id,
                dim: !p.active,
                vals: [p.full_name, p.job_title, p.phone, d, role, null],
                cells: [p.full_name + (p.active ? "" : " (đã khóa)"), p.job_title, p.phone, d ?? "—", role, (isAdmin || p.role !== "admin") && <Link key="e" href={`/admin/users/${p.id}`} className="btn ghost sm">Sửa</Link>],
              };
            })}
          />
        </ListScope>
      </section>
      <section className="panel">
        <h2>Thêm nhân viên</h2>
        <NewEmployeeForm departments={lk.departments} isAdmin={isAdmin} groups={groups} />
      </section>
      </>}
      {catalog && <>
      <div className="grid2">
        <ListEditor title="Phòng ban" items={lk.departments} action={saveDepartment} hint="Số bên trái là thứ tự hiển thị." />
        <ListEditor
          id="loai-cong-trinh"
          title="Loại dự án"
          items={lk.kinds}
          action={saveProjectKind}
          addLabel="Tên loại mới…"
          hint="Chọn khi tạo dự án. Số bên trái là thứ tự; loại đứng đầu là mặc định."
          notice={sp.loai_dang_dung ? `Không xóa được: đang có ${sp.loai_dang_dung} dự án thuộc loại này. Hãy đổi loại cho các dự án đó trước.` : undefined}
        />
      </div>
      <div className="grid2" id="quy-trinh">
        <section className="panel">
          <h2>Danh sách quy trình</h2>
          <p className="meta" style={{ marginTop: -6 }}>
            Bấm <b>Các bước</b> để xem và sửa các bước của quy trình đó. Quy trình đứng đầu là mặc định khi tạo dự án. Xóa quy trình sẽ xóa luôn các bước của nó.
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
                <ConfirmButton ask={`Xóa quy trình “${w.name}” cùng ${n} bước của nó?`} className="btn ghost sm" name="delete" value="1" style={{ color: "var(--red)" }}>Xóa</ConfirmButton>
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
      </>}
    </>
  );
}
