"use client";
import { useState } from "react";
import { flatten, indentName, type TaskGroup } from "@/lib/groups";
import { PRIORITIES, STATUSES, type Department, type Profile, type Project, type Task } from "@/lib/types";

export default function TaskForm({
  action,
  task,
  departments,
  people,
  projects,
  groups,
  defaults,
  submitLabel,
}: {
  action: (f: FormData) => void | Promise<void>;
  task?: Task;
  departments: Department[];
  people: Profile[];
  projects: Project[];
  groups?: TaskGroup[] | null; // null = chưa chạy SQL 010
  defaults?: Partial<Task>;
  submitLabel: string;
}) {
  const t = { ...defaults, ...task };
  const [dept, setDept] = useState(t.department_id ?? "");
  const [project, setProject] = useState(t.project_id ?? "");
  const [group, setGroup] = useState(t.group_id ?? "");
  const tree = flatten((groups ?? []).filter((g) => g.project_id === project));
  const [pct, setPct] = useState(t.progress ?? 0);
  const [pending, setPending] = useState(false);
  const active = people.filter((p) => p.active || p.id === t.assignee_id);
  return (
    <form action={action} className="f panel" onSubmit={() => setPending(true)}>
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
          Công trình
          <select
            name="project_id"
            value={project}
            onChange={(e) => {
              setProject(e.target.value);
              setGroup("");
            }}
          >
            <option value="">(Không thuộc công trình)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <label>
          Người phụ trách
          <select
            name="assignee_id"
            defaultValue={t.assignee_id ?? ""}
            onChange={(e) => {
              const p = people.find((x) => x.id === e.target.value);
              if (p?.department_id) setDept(p.department_id);
            }}
          >
            <option value="">(Chưa giao)</option>
            {active.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
                {p.job_title ? ` – ${p.job_title}` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      {groups && tree.length === 0 && <input type="hidden" name="group_id" value="" />}
      {tree.length > 0 && (
        <label>
          Nhóm việc trong công trình
          <select name="group_id" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">(Chưa vào nhóm)</option>
            {tree.map(({ g, depth }) => (
              <option key={g.id} value={g.id}>{indentName(g.name, depth)}</option>
            ))}
          </select>
        </label>
      )}
      <div className="two">
        <label>
          Giờ dự kiến (để so với giờ làm thực tế)
          <input type="number" name="estimate_hours" min={0} step={0.5} inputMode="decimal" placeholder="VD: 8" defaultValue={t.estimate_hours ?? ""} />
          {t.estimate_hours != null && <input type="hidden" name="had_est" value="1" />}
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
      <div className="two">
        <label>
          Ngày bắt đầu
          <input type="date" name="start_date" defaultValue={t.start_date ?? ""} />
          {t.start_date && <input type="hidden" name="had_start" value="1" />}
        </label>
        <label>
          Kết thúc (hạn hoàn thành)
          <input type="date" name="due_date" defaultValue={t.due_date ?? ""} />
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
        <label>
          Trạng thái
          <select name="status" defaultValue={t.status ?? "todo"}>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Tiến độ: {pct}%
        <input type="range" name="progress" min={0} max={100} step={10} value={pct} onChange={(e) => setPct(+e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" name="repeat_monthly" defaultChecked={t.repeat_monthly ?? false} />
        Lặp lại hằng tháng (ví dụ bảo trì định kỳ): khi hoàn thành sẽ tự tạo việc cho tháng sau
      </label>
      <div className="acts">
        <button className="btn" disabled={pending}>{pending ? "Đang lưu…" : submitLabel}</button>
      </div>
    </form>
  );
}
