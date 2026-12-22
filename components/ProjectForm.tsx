"use client";
import { useRef, useState, type FormEvent } from "react";
import type { Profile, Project, ProjectKind, Stage, Workflow } from "@/lib/types";

export default function ProjectForm({
  action,
  p,
  stages,
  workflows,
  kinds,
  people,
  viewers = [],
  submitLabel,
}: {
  action: (f: FormData) => Promise<void>;
  p?: Project;
  stages: Stage[];
  workflows: Workflow[];
  kinds: ProjectKind[];
  people: Profile[];
  viewers?: string[];
  submitLabel: string;
}) {
  const [wf, setWf] = useState(p ? p.workflow_id ?? "" : workflows[0]?.id ?? "");
  const steps = stages.filter((s) => s.workflow_id === wf);
  const [stage, setStage] = useState(p?.stage_id ?? steps[0]?.id ?? "");
  const pickWf = (id: string) => {
    setWf(id);
    setStage(stages.find((s) => s.workflow_id === id)?.id ?? "");
  };
  // Khóa nút ngay khi bấm (saving chặn cả bấm đúp trước khi kịp vẽ lại), để không tạo ra nhiều dự án giống nhau.
  // Lưu xong thì tải hẳn trang Dự án: redirect() trong server action hay làm trang đứng yên ở biểu mẫu.
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving.current) return;
    saving.current = true;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await action(f);
      window.location.assign("/projects");
    } catch {
      saving.current = false;
      setBusy(false);
      setError("Có lỗi khi lưu. Hãy xem lại danh sách dự án trước khi bấm lưu lần nữa.");
    }
  };
  return (
    <form onSubmit={submit} className="f panel">
      <label>Tên dự án *<input name="name" defaultValue={p?.name} required /></label>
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
      <fieldset style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "8px 12px" }}>
        <legend>Người được xem dự án này</legend>
        <p className="meta" style={{ marginTop: 0 }}>
          Người được chọn thấy dự án và mọi công việc của nó. Quản trị, người chịu trách nhiệm chính và người tạo dự án luôn thấy; người được giao việc thấy việc của mình.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px" }}>
          {people.filter((x) => x.active && x.role !== "admin").map((x) => (
            <label key={x.id} style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 400 }}>
              <input type="checkbox" name="viewers" value={x.id} defaultChecked={viewers.includes(x.id)} style={{ width: "auto" }} />
              {x.full_name}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p className="late" role="alert">{error}</p>}
      <div className="acts"><button className="btn" disabled={busy}>{busy ? "Đang lưu…" : submitLabel}</button></div>
    </form>
  );
}
