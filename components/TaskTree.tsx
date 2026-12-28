"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createTaskGroup, deleteTaskGroup, moveTaskGroup, renameTaskGroup, setTaskGroupOrder, setTasksGroup } from "@/app/actions";
import { useAssign } from "@/components/AssignDialog";
import { usePins } from "@/components/Pin";
import { InTaskBar } from "@/components/TaskToggle";
import { childrenOf, flatten, indentName, subtree, type TaskGroup } from "@/lib/groups";

export type TreeTask = {
  id: string;
  group_id: string | null;
  name: string;
  done: boolean;
  moved?: boolean; // đã giao lại cho người khác: % tính theo việc mới
  pct: number;
  canMove: boolean; // người xem có quyền sửa việc này
  title: ReactNode; // nội dung ô "Công việc"
  cells: ReactNode; // các ô còn lại của dòng
};
type Edit = { mode: "new"; parent: string | null } | { mode: "rename" | "menu"; id: string } | null;

const ROOT = "-";
const NEW = "+";
const depthVar = (d: number) => ({ "--d": Math.min(d, 6) }) as CSSProperties;

function NameForm({ initial = "", label, busy, onSave, onCancel }: { initial?: string; label: string; busy: boolean; onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial);
  return (
    <form
      className="acts grpform"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave(name.trim());
      }}
    >
      <input className="inp" autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Tên nhóm, VD: Tầng 1" aria-label="Tên nhóm" />
      <button className="btn sm" disabled={busy || !name.trim()}>{label}</button>
      <button type="button" className="btn ghost sm" onClick={onCancel}>Hủy</button>
    </form>
  );
}

// Danh sách việc của một dự án, xếp theo cây nhóm (nhóm trong nhóm).
// groups = null: chưa chạy SQL 010, hiện danh sách phẳng như cũ.
export default function TaskTree({ projectId, groups: groups0, tasks, canManage, head }: { projectId: string; groups: TaskGroup[] | null; tasks: TreeTask[]; canManage: boolean; head: ReactNode }) {
  const enabled = groups0 !== null;
  const inGroup0 = Object.fromEntries(tasks.map((t) => [t.id, t.group_id]));
  const [groups, setGroups] = useState<TaskGroup[]>(groups0 ?? []);
  const [inGroup, setInGroup] = useState<Record<string, string | null>>(inGroup0);
  // có dữ liệu mới từ máy chủ thì cập nhật theo
  const key = JSON.stringify([groups0, inGroup0]);
  useEffect(() => {
    setGroups(groups0 ?? []);
    setInGroup(inGroup0);
  }, [key]);

  const [edit, setEdit] = useState<Edit>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [target, setTarget] = useState("");
  const [newName, setNewName] = useState("");

  // Nhóm đang thu gọn: nhớ trên máy này
  const store = `hacico:gon-nhom:${projectId}`;
  const [closed, setClosedState] = useState<string[]>([]);
  useEffect(() => {
    try {
      setClosedState(JSON.parse(localStorage.getItem(store) ?? "[]"));
    } catch {}
  }, [store]);
  const setClosed = (L: string[]) => {
    setClosedState(L);
    if (L.length) localStorage.setItem(store, JSON.stringify(L));
    else localStorage.removeItem(store);
  };
  const open = (id: string | null) => id && setClosed(closed.filter((x) => x !== id));

  const assign = useAssign();
  const pins = usePins("task");
  const groupOf = (t: TreeTask) => {
    const g = inGroup[t.id] ?? null;
    return groups.some((x) => x.id === g) ? g : null;
  };
  // việc đã ghim xếp trên cùng trong nhóm của nó
  const tasksIn = (gid: string | null) => {
    const L = tasks.filter((t) => groupOf(t) === gid);
    const top = pins.map((id) => L.find((t) => t.id === id)).filter((t): t is TreeTask => !!t);
    return [...top, ...L.filter((t) => !pins.includes(t.id))];
  };

  // Đổi giao diện ngay, lỗi thì trả lại như cũ
  const run = async (call: () => Promise<{ ok: boolean; error?: string; group?: TaskGroup }>, optimistic?: () => void) => {
    const prev = { groups, inGroup };
    setBusy(true);
    setErr("");
    optimistic?.();
    const r = await call().catch(() => ({ ok: false, error: "Mất kết nối, chưa lưu được. Thử lại sau.", group: undefined }));
    if (!r.ok) {
      setGroups(prev.groups);
      setInGroup(prev.inGroup);
      setErr(r.error ?? "Chưa lưu được.");
    }
    setBusy(false);
    return r;
  };

  const add = async (parent: string | null, name: string) => {
    const r = await run(() => createTaskGroup(projectId, parent, name));
    if (!r.ok || !r.group) return null;
    const g = r.group;
    setGroups((L) => (L.some((x) => x.id === g.id) ? L : [...L, g]));
    open(parent);
    setEdit(null);
    return g;
  };
  const rename = (id: string, name: string) => {
    setEdit(null);
    run(() => renameTaskGroup(id, name), () => setGroups(groups.map((g) => (g.id === id ? { ...g, name } : g))));
  };
  const reparent = (id: string, parent: string | null) => {
    setEdit(null);
    open(parent);
    const position = Math.max(0, ...childrenOf(groups, parent).map((g) => g.position)) + 1;
    run(() => moveTaskGroup(id, parent), () => setGroups(groups.map((g) => (g.id === id ? { ...g, parent_id: parent, position } : g))));
  };
  const shift = (g: TaskGroup, dir: -1 | 1) => {
    const ids = childrenOf(groups, g.parent_id).map((x) => x.id);
    const i = ids.indexOf(g.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run(() => setTaskGroupOrder(ids), () => setGroups(groups.map((x) => (ids.includes(x.id) ? { ...x, position: ids.indexOf(x.id) + 1 } : x))));
  };
  const remove = (g: TaskGroup) => {
    const up = g.parent_id ? "nhóm cha" : "ngoài cùng";
    if (!window.confirm(`Xóa nhóm "${g.name}"? Các việc và nhóm con bên trong không bị xóa, chỉ chuyển ra ${up}.`)) return;
    setEdit(null);
    run(() => deleteTaskGroup(g.id), () => {
      setGroups(groups.filter((x) => x.id !== g.id).map((x) => (x.parent_id === g.id ? { ...x, parent_id: g.parent_id, position: g.position } : x)));
      setInGroup(Object.fromEntries(Object.entries(inGroup).map(([t, v]) => [t, v === g.id ? g.parent_id : v])));
    });
  };
  const stopPicking = () => {
    setPicking(false);
    setPicked([]);
    setTarget("");
    setNewName("");
  };
  const movePicked = async () => {
    let gid: string | null = target === ROOT ? null : target;
    if (target === NEW) {
      const g = await add(null, newName);
      if (!g) return;
      gid = g.id;
      setTarget(g.id); // nếu bước chuyển việc bị lỗi, bấm lại không tạo thêm nhóm trùng tên
    }
    open(gid);
    const r = await run(() => setTasksGroup(picked, gid), () => setInGroup((m) => ({ ...m, ...Object.fromEntries(picked.map((id) => [id, gid])) })));
    if (r.ok) stopPicking();
  };

  const flat = flatten(groups);
  const options = flat.map(({ g, depth }) => <option key={g.id} value={g.id}>{indentName(g.name, depth)}</option>);
  const movable = tasks.some((t) => t.canMove);

  const taskRow = (t: TreeTask, depth: number) => (
    <tr key={t.id} className="tn" style={{ ...depthVar(depth), ...(t.done ? { opacity: 0.6 } : {}) }}>
      <td data-l="">
        <span className="ttl">
          {picking && (
            <input
              type="checkbox"
              className="pick"
              aria-label={`Chọn việc ${t.name}`}
              disabled={!t.canMove || busy}
              checked={picked.includes(t.id)}
              onChange={(e) => setPicked(e.target.checked ? [...picked, t.id] : picked.filter((x) => x !== t.id))}
            />
          )}
          {t.title}
        </span>
      </td>
      {t.cells}
    </tr>
  );

  const groupRows = (g: TaskGroup, depth: number): ReactNode[] => {
    const ids = subtree(groups, g.id);
    const L = tasks.filter((t) => ids.includes(groupOf(t) ?? ""));
    const done = L.filter((t) => t.done).length;
    const live = L.filter((t) => !t.moved);
    const pct = live.length ? Math.round(live.reduce((a, t) => a + t.pct, 0) / live.length) : 0;
    const isClosed = closed.includes(g.id);
    const siblings = childrenOf(groups, g.parent_id);
    const i = siblings.findIndex((x) => x.id === g.id);
    const menu = edit?.mode === "menu" && edit.id === g.id;
    return [
      <tr key={g.id} className="tn grp" style={depthVar(depth)}>
        <td colSpan={5} data-l="">
          {edit?.mode === "rename" && edit.id === g.id ? (
            <NameForm initial={g.name} label="Lưu" busy={busy} onSave={(n) => rename(g.id, n)} onCancel={() => setEdit(null)} />
          ) : (
            <div className="grprow">
              <button type="button" className="grpname" aria-expanded={!isClosed} title={isClosed ? "Mở nhóm" : "Thu gọn nhóm"} onClick={() => (isClosed ? open(g.id) : setClosed([...closed, g.id]))}>
                <span aria-hidden>{isClosed ? "▸" : "▾"}</span> {g.name}
              </button>
              <span className="meta">{L.length ? `${done}/${L.length} việc xong · ${pct}%` : "Chưa có việc"}</span>
              <span className="acts grpacts">
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => {
                    open(g.id);
                    assign(projectId, { id: g.id, groups });
                  }}
                >
                  + Việc
                </button>
                {canManage && (
                  <button type="button" className="btn ghost sm" aria-expanded={menu} aria-label={`Sửa nhóm ${g.name}`} title="Thêm nhóm con, đổi tên, chuyển, xóa" onClick={() => setEdit(menu ? null : { mode: "menu", id: g.id })}>⋯</button>
                )}
              </span>
            </div>
          )}
          {menu && (
            <div className="acts grpmenu">
              <button type="button" className="btn ghost sm" onClick={() => setEdit({ mode: "new", parent: g.id })}>+ Nhóm con</button>
              <button type="button" className="btn ghost sm" onClick={() => setEdit({ mode: "rename", id: g.id })}>Đổi tên</button>
              <button type="button" className="btn ghost sm" disabled={busy || i === 0} aria-label="Đưa nhóm lên" title="Đưa nhóm lên" onClick={() => shift(g, -1)}>↑</button>
              <button type="button" className="btn ghost sm" disabled={busy || i === siblings.length - 1} aria-label="Đưa nhóm xuống" title="Đưa nhóm xuống" onClick={() => shift(g, 1)}>↓</button>
              <select className="inp" aria-label="Chuyển nhóm vào" disabled={busy} value="" onChange={(e) => e.target.value && reparent(g.id, e.target.value === ROOT ? null : e.target.value)}>
                <option value="">Chuyển vào…</option>
                {g.parent_id && <option value={ROOT}>(Ngoài cùng)</option>}
                {flat.filter((x) => !ids.includes(x.g.id) && x.g.id !== g.parent_id).map((x) => <option key={x.g.id} value={x.g.id}>{indentName(x.g.name, x.depth)}</option>)}
              </select>
              <button type="button" className="btn ghost sm" style={{ color: "var(--red)" }} disabled={busy} onClick={() => remove(g)}>Xóa nhóm</button>
            </div>
          )}
          {edit?.mode === "new" && edit.parent === g.id && <NameForm label="Thêm nhóm con" busy={busy} onSave={(n) => add(g.id, n)} onCancel={() => setEdit(null)} />}
        </td>
      </tr>,
      ...(isClosed ? [] : [...childrenOf(groups, g.id).flatMap((c) => groupRows(c, depth + 1)), ...tasksIn(g.id).map((t) => taskRow(t, depth + 1))]),
    ];
  };

  const loose = tasksIn(null);
  return (
    <>
      {enabled && (canManage || groups.length > 0) && (
        <InTaskBar>
          {canManage && <button type="button" className="btn ghost sm" onClick={() => setEdit({ mode: "new", parent: null })}>+ Thêm nhóm việc</button>}
          {movable && !picking && <button type="button" className="btn ghost sm" onClick={() => setPicking(true)}>☑ Chọn việc để nhóm</button>}
          {groups.length > 0 && (
            <>
              <button type="button" className="btn ghost sm" onClick={() => setClosed(groups.map((g) => g.id))}>Thu gọn nhóm</button>
              <button type="button" className="btn ghost sm" onClick={() => setClosed([])}>Mở hết nhóm</button>
            </>
          )}
        </InTaskBar>
      )}
      {edit?.mode === "new" && edit.parent === null && <NameForm label="Thêm nhóm" busy={busy} onSave={(n) => add(null, n)} onCancel={() => setEdit(null)} />}
      {picking && (
        <div className="acts pickbar">
          <b>{picked.length ? `Đã chọn ${picked.length} việc` : "Tích chọn các việc bên dưới"}</b>
          <select className="inp" aria-label="Đưa vào nhóm" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Đưa vào nhóm…</option>
            {canManage && <option value={NEW}>+ Nhóm mới</option>}
            {options}
            {groups.length > 0 && <option value={ROOT}>(Bỏ khỏi nhóm)</option>}
          </select>
          {target === NEW && <input className="inp" autoFocus value={newName} maxLength={120} onChange={(e) => setNewName(e.target.value)} placeholder="Tên nhóm mới" aria-label="Tên nhóm mới" />}
          <button type="button" className="btn sm" disabled={busy || !picked.length || !target || (target === NEW && !newName.trim())} onClick={movePicked}>{busy ? "Đang lưu…" : "Chuyển"}</button>
          <button type="button" className="btn ghost sm" disabled={busy} onClick={stopPicking}>Hủy</button>
        </div>
      )}
      {err && <p className="msg err" role="alert">{err}</p>}
      {(tasks.length > 0 || groups.length > 0) && (
        <table className="stack tree" style={{ marginTop: 10 }}>
          <thead>{head}</thead>
          <tbody>
            {childrenOf(groups, null).flatMap((g) => groupRows(g, 0))}
            {groups.length > 0 && loose.length > 0 && (
              <tr className="tn loose"><td colSpan={5} data-l="">Chưa vào nhóm ({loose.length})</td></tr>
            )}
            {loose.map((t) => taskRow(t, 0))}
          </tbody>
        </table>
      )}
    </>
  );
}
