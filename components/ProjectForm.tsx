import { PROJECT_KINDS, type Profile, type Project, type Stage } from "@/lib/types";

export default function ProjectForm({
  action,
  p,
  stages,
  people,
  submitLabel,
}: {
  action: (f: FormData) => void | Promise<void>;
  p?: Project;
  stages: Stage[];
  people: Profile[];
  submitLabel: string;
}) {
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
          <select name="kind" defaultValue={p?.kind ?? "construction"}>
            {PROJECT_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
        </label>
        <label>
          Giai đoạn hiện tại
          <select name="stage_id" defaultValue={p?.stage_id ?? stages[0]?.id ?? ""}>
            <option value="">(Không theo quy trình)</option>
            {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>
      <div className="two">
        <label>
          Người chịu trách nhiệm chính
          <select name="manager_id" defaultValue={p?.manager_id ?? ""}>
            <option value="">(Chưa chọn)</option>
            {people.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
          </select>
        </label>
        <label>Hoàn thành dự kiến<input type="date" name="end_date" defaultValue={p?.end_date ?? ""} /></label>
      </div>
      <div className="acts"><button className="btn">{submitLabel}</button></div>
    </form>
  );
}
