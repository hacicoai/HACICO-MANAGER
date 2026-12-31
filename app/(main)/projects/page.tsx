import Link from "next/link";
import { AssignButton, AssignDone, AssignScope, SelfButton } from "@/components/AssignDialog";
import DeleteProject from "@/components/DeleteProject";
import { PinButton, PinMove, PinScope } from "@/components/Pin";
import ProjectFilter from "@/components/ProjectFilter";
import ProjectPanel, { PanelToggle, ToggleAll } from "@/components/ProjectPanel";
import SelfTag from "@/components/SelfTag";
import StageBar from "@/components/StageBar";
import TaskToggle from "@/components/TaskToggle";
import TaskTree from "@/components/TaskTree";
import { getLookups, getMe } from "@/lib/data";
import { fmtDate, dayVN, fmtDateTime, isLate, stagePct, todayVN } from "@/lib/format";
import { flowReady } from "@/lib/flow-data";
import { getGroups } from "@/lib/groups";
import { openMaterialCounts } from "@/lib/materials-data";
import { getPins } from "@/lib/pins";
import { loadTasks } from "@/lib/tasks";
import { assigneesOf, isClosed, selfMadeIds, STATUSES, type Task } from "@/lib/types";

function Track({ L }: { L: Task[] }) {
  const n = L.length || 1;
  return (
    <div className="track">
      {STATUSES.map((s) => (
        <i key={s.key} title={s.label} style={{ width: `${(L.filter((t) => t.status === s.key).length / n) * 100}%`, background: s.color }} />
      ))}
    </div>
  );
}

export default async function Projects() {
  const [{ me, supabase, can }, lk, tasks] = await Promise.all([getMe(), getLookups(), loadTasks({}, { allDone: true })]);
  // Ghim của người đang xem (null = chưa chạy SQL 008, ẩn nút ghim)
  const [pinP, pinT, groups, materials, flow] = await Promise.all([getPins(supabase, "project"), getPins(supabase, "task"), getGroups(supabase), openMaterialCounts(), flowReady(supabase)]);
  const lead = can("project.manage"); // sửa dự án, chuyển bước
  const editTasks = can("task.manage"); // sửa việc của người khác, quản lý nhóm việc
  const selfMade = selfMadeIds(tasks, lk.people);
  const name = (id: string | null) => lk.people.find((p) => p.id === id)?.full_name;
  const wfName = (id: string | null) => lk.workflows.find((w) => w.id === id)?.name;
  // Danh sách dự án đã được lọc theo quyền xem (SQL 005): người có quyền xem mọi dự án thấy hết;
  // người khác thấy dự án mình phụ trách / tạo / được cấp quyền xem / có việc của mình.
  const projects = lk.projects;
  return (
    <PinScope project={pinP} task={pinT}>
    <AssignScope flow={flow} meId={me.id} groups={groups} departments={lk.departments} people={lk.people} projects={projects} defaults={{ department_id: me.department_id, due_date: todayVN(7) }}>
      <div className="head">
        <h1>Dự án</h1>
        <div className="acts">
          {projects.length > 1 && <ToggleAll ids={projects.map((p) => p.id)} />}
          {lead && <Link href="/projects/new" className="btn lime">+ Thêm dự án</Link>}
        </div>
      </div>
      <div className="legend">
        {STATUSES.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}
      </div>
      <ProjectFilter
        meId={me.id}
        kinds={lk.kinds.map((k) => ({ id: k.id, name: k.name }))}
        managers={lk.people.filter((x) => projects.some((p) => p.manager_id === x.id)).map((x) => ({ id: x.id, name: x.full_name }))}
        items={projects.map((p) => {
        const L = tasks.filter((t) => t.project_id === p.id);
        const open = L.filter((t) => !isClosed(t));
        // Hiện đủ mọi việc của dự án: việc đã ghim trên cùng, rồi việc đang mở, việc đã xong xếp cuối.
        const all = [...open, ...L.filter(isClosed)];
        const live = L.filter((t) => !t.reassigned_to); // việc đã giao lại cho người khác thì tính theo việc mới
        const avg = live.length ? Math.round(live.reduce((a, t) => a + (t.status === "done" ? 100 : t.progress), 0) / live.length) : 0;
        const late = L.filter(isLate).length;
        const steps = p.workflow_id ? lk.stages.filter((s) => s.workflow_id === p.workflow_id) : [];
        const canManage = editTasks || p.manager_id === me.id; // được tạo, sửa, xóa nhóm việc
        const pct = steps.length ? stagePct(steps.length, steps.findIndex((s) => s.id === p.stage_id)) : avg;
        const info = { name: p.name, client: p.client, kind: p.kind, manager: p.manager_id, end: p.end_date, created: dayVN(new Date(p.created_at)), done: pct >= 100 };
        return { id: p.id, info, node: (
          <ProjectPanel id={p.id}>
            <div className="head" style={{ marginBottom: 6 }}>
              <div>
                <h2 style={{ marginBottom: 2 }} className="ttl">
                  {pinP && <PinButton kind="project" id={p.id} />}
                  {p.name}
                </h2>
                <div className="meta detail">
                  {lk.kinds.find((k) => k.id === p.kind) && <span className="tag">{lk.kinds.find((k) => k.id === p.kind)?.name}</span>}
                  {wfName(p.workflow_id) && <span className="tag">{wfName(p.workflow_id)}</span>}
                  {p.client && <span>{p.client}</span>}
                  {name(p.manager_id) && <span>· Phụ trách: {name(p.manager_id)}</span>}
                  {p.end_date && <span>· Dự kiến xong {fmtDate(p.end_date)}</span>}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="acts" style={{ justifyContent: "flex-end" }}>
                  <PinMove kind="project" id={p.id} />
                  <PanelToggle />
                  <div className="big">{pct}%</div>
                </div>
                <div className="meta detail">{L.length} việc · {open.length} đang mở · {L.filter((t) => t.status === "done").length} xong{L.some((t) => t.status === "failed") ? ` · ${L.filter((t) => t.status === "failed").length} không hoàn thành` : ""}{late ? <span className="late"> · {late} trễ</span> : null}</div>
              </div>
            </div>
            {steps.length > 0 ? (
              <StageBar projectId={p.id} stageId={p.stage_id} stages={steps} canEdit={lead} />
            ) : (
              <Track L={L} />
            )}
            <div className="detail">
            <TaskToggle
              projectId={p.id}
              count={all.length}
              keep={groups !== null && (canManage || groups.some((g) => g.project_id === p.id))}
              actions={
                <>
                  {me.role === "staff" && <SelfButton projectId={p.id} />}
                  <AssignButton projectId={p.id} />
                  <Link href={`/?project=${p.id}`} className="btn ghost sm">Xem trên bảng</Link>
                  <Link href={`/materials?project=${p.id}`} className="btn ghost sm">Vật tư{materials.get(p.id) ? ` (${materials.get(p.id)})` : ""}</Link>
                  <Link href={`/volumes/${p.id}`} className="btn ghost sm">Khối lượng</Link>
                  {lead && <Link href={`/projects/${p.id}`} className="btn ghost sm">Sửa</Link>}
                  {me.role === "admin" && (
                    <DeleteProject id={p.id} name={p.name} created={fmtDateTime(p.created_at)} tasks={L.length} groups={groups?.filter((g) => g.project_id === p.id).length ?? 0} />
                  )}
                </>
              }
            >
              <TaskTree
                projectId={p.id}
                groups={groups && groups.filter((g) => g.project_id === p.id)}
                canManage={canManage}
                head={<tr><th>Công việc ({all.length})</th><th>Người giao</th><th>Phụ trách</th><th>Hạn</th><th>Trạng thái</th><th>Hoàn thành</th></tr>}
                tasks={all.map((t) => {
                  const done = t.status === "done";
                  const tpct = done ? 100 : t.progress ?? 0;
                  return {
                    id: t.id,
                    group_id: t.group_id ?? null,
                    name: t.title,
                    done,
                    moved: !!t.reassigned_to,
                    pct: tpct,
                    canMove: editTasks || assigneesOf(t).includes(me.id) || t.created_by === me.id,
                    title: (
                      <>
                        {pinT && <PinButton kind="task" id={t.id} />}
                        <Link href={`/tasks/${t.id}`}>{t.title}</Link>
                        {selfMade.includes(t.id) && <SelfTag />}
                      </>
                    ),
                    cells: (
                      <>
                        <td data-l="Người giao">{name(t.created_by) || "—"}</td>
                        <td data-l="Phụ trách">{assigneesOf(t).map(name).filter(Boolean).join(", ") || "—"}</td>
                        <td data-l="Hạn" className={isLate(t) ? "late" : ""}>{fmtDate(t.due_date) || "—"}</td>
                        <td data-l="Trạng thái">{STATUSES.find((s) => s.key === t.status)?.label}</td>
                        <td data-l="Hoàn thành">
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <div className="track" style={{ height: 8, width: 70, flex: "none" }}>
                              <i style={{ width: `${tpct}%`, background: "#00875a" }} />
                            </div>
                            <b>{tpct}%</b>
                          </div>
                        </td>
                      </>
                    ),
                  };
                })}
              />
            </TaskToggle>
            <AssignDone projectId={p.id} />
            </div>
          </ProjectPanel>
        ) };
      })}
      />
      {!projects.length && <p className="empty">{can("project.view_all") ? "Chưa có dự án nào." : "Bạn chưa được giao dự án nào."}</p>}
    </AssignScope>
    </PinScope>
  );
}
