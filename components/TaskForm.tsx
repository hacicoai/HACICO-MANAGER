"use client";
import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import AssigneePicker from "@/components/AssigneePicker";
import { flatten, indentName, type TaskGroup } from "@/lib/groups";
import { todayVN } from "@/lib/format";
import { REPEATS, repeatHint, repeatOf } from "@/lib/repeat";
import { assigneesOf, PRIORITIES, STATUSES, type Department, type Profile, type Project, type RepeatEvery, type Task } from "@/lib/types";

export default function TaskForm({
  action,
  task,
  departments,
  people,
  projects,
  groups,
  defaults,
  submitLabel,
  selfId,
  flow,
  adjusting,
  fromTask,
  onDone,
}: {
  action: (f: FormData) => Promise<{ error?: string }>;
  task?: Task;
  departments: Department[];
  people: Profile[];
  projects: Project[];
  groups?: TaskGroup[] | null; // null = chưa chạy SQL 010
  defaults?: Partial<Task>;
  submitLabel: string;
  /** Tự tạo việc: người phụ trách luôn là người này, không hiện ô chọn người */
  selfId?: string;
  /** Có quy trình giao việc (SQL 016): bước và tiến độ đổi ở trang chi tiết việc, không nhập ở đây */
  flow?: boolean;
  /** Người nhận đang điều chỉnh phiếu: không đổi được người phụ trách, có thêm ô lý do */
  adjusting?: boolean;
  /** Giao lại việc không hoàn thành này cho người khác */
  fromTask?: string;
  /** Gọi khi lưu xong mà không chuyển trang */
  onDone?: (f: FormData) => void;
}) {
  const t = { ...defaults, ...task };
  const [dept, setDept] = useState(t.department_id ?? "");
  const [project, setProject] = useState(t.project_id ?? "");
  const [group, setGroup] = useState(t.group_id ?? "");
  const tree = flatten((groups ?? []).filter((g) => g.project_id === project));
  const [pct, setPct] = useState(t.progress ?? 0);
  const [startDate, setStartDate] = useState(t.start_date ?? "");
  const [due, setDue] = useState(t.due_date ?? "");
  const [repeat, setRepeat] = useState<RepeatEvery | "">(repeatOf(t) ?? "");
  const [dueTouched, setDueTouched] = useState(false);
  const pickRepeat = (r: RepeatEvery | "") => {
    setRepeat(r);
    // Hạn gợi ý sẵn là một tuần nữa, việc hằng ngày thì gợi ý hôm nay. Người dùng đã tự chọn hạn thì giữ nguyên.
    if (!task && !dueTouched) setDue(r === "day" ? todayVN() : t.due_date ?? "");
  };
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const [initial] = useState(() => assigneesOf({ assignee_id: t.assignee_id ?? null, assignee_ids: t.assignee_ids }));
  const [who, setWho] = useState(initial);
  const active = people.filter((p) => p.active || initial.includes(p.id));
  const pick = (ids: string[]) => {
    // người đầu tiên được chọn quyết định phòng ban gợi ý
    const d = !who.length && people.find((x) => x.id === ids[0])?.department_id;
    if (d) setDept(d);
    setWho(ids);
  };
  // Tự gửi (không dùng action của form) để khi có lỗi vẫn giữ nguyên những gì đã nhập
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErr("");
    start(async () => {
      try {
        const r = await action(f);
        if (r?.error) setErr(r.error);
        else onDone?.(f);
      } catch (x) {
        unstable_rethrow(x);
        setErr("Mất kết nối, chưa lưu được. Thử lại sau.");
      }
    });
  };
  return (
    <form className="f panel" onSubmit={submit}>
      {fromTask && <input type="hidden" name="from_task" value={fromTask} />}
      <label>
        Tên công việc *
        <input name="title" defaultValue={t.title ?? ""} required autoFocus={!task} />
      </label>
      <label>
        Mô tả, yêu cầu
        <textarea name="description" rows={3} defaultValue={t.description ?? ""} />
      </label>
      <div className="two">
        <label>
          Dự án
          <select
            name="project_id"
            value={project}
            onChange={(e) => {
              setProject(e.target.value);
              setGroup("");
            }}
          >
            <option value="">(Không thuộc dự án)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <label>
          Phòng ban
          <select name="department_id" value={dept} onChange={(e) => setDept(e.target.value)}>
            <option value="">(Không)</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
      </div>
      {groups && tree.length === 0 && <input type="hidden" name="group_id" value="" />}
      {tree.length > 0 && (
        <label>
          Nhóm việc trong dự án
          <select name="group_id" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">(Chưa vào nhóm)</option>
            {tree.map(({ g, depth }) => (
              <option key={g.id} value={g.id}>{indentName(g.name, depth)}</option>
            ))}
          </select>
        </label>
      )}
      {adjusting ? null : selfId ? (
        <input type="hidden" name="assignee_ids" value={selfId} />
      ) : (
        <AssigneePicker people={active} value={who} onChange={pick} />
      )}
      <div className="two">
        <label>
          Ngày bắt đầu
          <input type="date" name="start_date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          {t.start_date && <input type="hidden" name="had_start" value="1" />}
        </label>
        <label>
          Kết thúc (hạn hoàn thành)
          <input type="date" name="due_date" value={due} onChange={(e) => { setDue(e.target.value); setDueTouched(true); }} />
        </label>
      </div>
      <div className="two">
        <label>
          Mức ưu tiên
          <select name="priority" defaultValue={t.priority ?? "normal"}>
            {PRIORITIES.map((p) => (
              <option key={p.key} value={p.key}>{p.label}</option>
            ))}
          </select>
        </label>
        {flow ? <input type="hidden" name="flow" value="1" /> : (
          <label>
            Trạng thái
            <select name="status" defaultValue={t.status ?? "todo"}>
              {STATUSES.filter((s) => ["todo", "doing", "review", "done"].includes(s.key)).map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Giờ dự kiến (để so với giờ làm thực tế)
          <input type="number" name="estimate_hours" min={0} step={0.5} inputMode="decimal" placeholder="VD: 8" defaultValue={t.estimate_hours ?? ""} />
          {t.estimate_hours != null && <input type="hidden" name="had_est" value="1" />}
        </label>
        {!flow && (
          <label>
            Tiến độ: {pct}%
            <input type="range" name="progress" min={0} max={100} step={10} value={pct} onChange={(e) => setPct(+e.target.value)} />
          </label>
        )}
      </div>
      <label>
        Lặp lại
        <select name="repeat_every" value={repeat} onChange={(e) => pickRepeat(e.target.value as RepeatEvery | "")}>
          <option value="">Không lặp lại</option>
          {REPEATS.map((r) => (
            <option key={r.key} value={r.key}>{r.label}</option>
          ))}
        </select>
        {repeat && <span aria-live="polite">{repeatHint(repeat, startDate, due, todayVN())}</span>}
      </label>
      {adjusting && (
        <label>
          Lý do điều chỉnh (không bắt buộc)
          <textarea name="adjust_note" rows={2} placeholder="VD: vật tư thứ Tư mới về" />
        </label>
      )}
      {err && <p className="msg err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <div className="acts">
        <button className="btn" disabled={pending}>{pending ? "Đang lưu…" : submitLabel}</button>
      </div>
    </form>
  );
}
