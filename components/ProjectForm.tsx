"use client";
import { useState } from "react";
import type { Profile, Project, ProjectKind, Stage, Workflow } from "@/lib/types";

export default function ProjectForm({
  action,
  p,
  stages,
  workflows,
  kinds,
  people,
  submitLabel,
}: {
  action: (f: FormData) => void | Promise<void>;
  p?: Project;
  stages: Stage[];
  workflows: Workflow[];
  kinds: ProjectKind[];
  people: Profile[];
  submitLabel: string;
}) {
  const [wf, setWf] = useState(p ? p.workflow_id ?? "" : workflows[0]?.id ?? "");
  const steps = stages.filter((s) => s.workflow_id === wf);
  const [stage, setStage] = useState(p?.stage_id ?? steps[0]?.id ?? "");
  const pickWf = (id: string) => {
    setWf(id);
    setStage(stages.find((s) => s.workflow_id === id)?.id ?? "");
  };
  return (
    <form action={action} className="f panel">
      <label>Tên công trình *<input name="name" defaultValue={p?.name} required /></label>
      <div className="two">
        <label>Chủ đầu tư / khách hàng<input name="client" defaultValue={p?.client} /></label>
        <label>Địa chỉ<input name="address" defaultValue={p?.address} /></label>
      </div>
      <div className="two">
        <label>
          Loại
          <select name="kind" defaultValue={p?.kind ?? kinds[0]?.id}>
            {kinds.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </label>
        <label>
          Quy trình
          <select name="workflow_id" value={wf} onChange={(e) => pickWf(e.target.value)}>
            <option value="">(Không theo quy trình)</option>
            {workflows.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
      </div>
      <div className="two">
        <label>
          Giai đoạn hiện tại
          <select name="stage_id" value={stage} onChange={(e) => setStage(e.target.value)} disabled={!wf}>
            {!wf && <option value="">—</option>}
            {steps.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>Hoàn thành dự kiến<input type="date" name="end_date" defaultValue={p?.end_date ?? ""} /></label>
      </div>
      <label>
        Người chịu trách nhiệm chính
        <select name="manager_id" defaultValue={p?.manager_id ?? ""}>
          <option value="">(Chưa chọn)</option>
          {people.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
        </select>
      </label>
      <div className="acts"><button className="btn">{submitLabel}</button></div>
    </form>
  );
}
