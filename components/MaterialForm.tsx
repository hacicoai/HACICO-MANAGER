"use client";
import { useRef, useState, type FormEvent } from "react";
import { createMaterial, resubmitMaterial, type MaterialInput } from "@/app/material-actions";
import { fmtNum, parseQty, type MaterialDetail } from "@/lib/materials";

type Line = { key: number; name: string; spec: string; unit: string; qty: string };

/** Biểu mẫu đặt vật tư. Có m: sửa phiếu bị trả lại rồi gửi duyệt lại. */
export default function MaterialForm({
  projects,
  projectId = "",
  m,
  onSaved,
}: {
  projects: { id: string; name: string }[];
  projectId?: string;
  m?: MaterialDetail;
  onSaved?: (r: { error?: string; data?: MaterialDetail | null }) => void;
}) {
  const nextKey = useRef(1000);
  const blank = (): Line => ({ key: nextKey.current++, name: "", spec: "", unit: "", qty: "" });
  const [lines, setLines] = useState<Line[]>(() => m?.items.map((i, key) => ({ key, name: i.name, spec: i.spec, unit: i.unit, qty: fmtNum(i.qty) })) ?? [{ key: 0, name: "", spec: "", unit: "", qty: "" }]);
  const [project, setProject] = useState(m ? m.project_id ?? "" : projects.some((p) => p.id === projectId) ? projectId : "");
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key: number, patch: Partial<Line>) => setLines((L) => L.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving.current) return;
    const f = new FormData(e.currentTarget);
    const used = lines.filter((l) => l.name.trim() || l.spec.trim() || l.unit.trim() || l.qty.trim());
    if (!used.length) return setError("Chưa nhập vật tư nào.");
    if (used.some((l) => !l.name.trim())) return setError("Có dòng chưa nhập tên vật tư.");
    const bad = used.find((l) => parseQty(l.qty) === null);
    if (bad) return setError(`Số lượng của “${bad.name.trim()}” chưa đúng.`);
    const input: MaterialInput = {
      title: String(f.get("title") ?? ""),
      project_id: project || null,
      needed_date: String(f.get("needed_date") ?? "") || null,
      note: String(f.get("note") ?? ""),
      items: used.map((l) => ({ name: l.name, spec: l.spec, unit: l.unit, qty: parseQty(l.qty)! })),
    };
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      if (m) {
        const r = await resubmitMaterial(m.id, m.version, input);
        if (r.error) setError(r.error);
        onSaved?.(r);
      } else {
        const r = await createMaterial(input);
        // Tải hẳn trang phiếu: redirect() trong server action hay làm trang đứng yên
        if (r.id) return window.location.assign(`/materials/${r.id}`);
        setError(r.error ?? "Chưa lưu được, thử lại.");
      }
    } catch {
      setError("Mất kết nối. Hãy xem lại danh sách phiếu trước khi bấm gửi lần nữa.");
    }
    saving.current = false;
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="f panel">
      <label>Nội dung *<input name="title" defaultValue={m?.title} placeholder="VD: Ống và phụ kiện sprinkler tầng 3" required /></label>
      <div className="two">
        <label>
          Dự án
          <select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">(Mua chung, không theo dự án)</option>
            {m?.project_id && !projects.some((p) => p.id === m.project_id) && <option value={m.project_id}>{m.project}</option>}
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>Ngày cần hàng<input type="date" name="needed_date" defaultValue={m?.needed_date ?? ""} /></label>
      </div>
      <fieldset className="mlines">
        <legend>Vật tư cần đặt *</legend>
        {lines.map((l, i) => (
          <div key={l.key} className="mline">
            <label>Tên vật tư<input value={l.name} onChange={(e) => set(l.key, { name: e.target.value })} placeholder="VD: Ống thép mạ kẽm" /></label>
            <label>Quy cách<input value={l.spec} onChange={(e) => set(l.key, { spec: e.target.value })} placeholder="VD: DN50, dày 2,6 mm" /></label>
            <label>Đơn vị<input value={l.unit} onChange={(e) => set(l.key, { unit: e.target.value })} placeholder="m, cái…" /></label>
            <label>Số lượng<input value={l.qty} inputMode="decimal" onChange={(e) => set(l.key, { qty: e.target.value })} /></label>
            <button type="button" className="btn ghost sm" aria-label={`Bỏ dòng ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((L) => L.filter((x) => x.key !== l.key))}>✕</button>
          </div>
        ))}
        <button type="button" className="btn ghost sm" onClick={() => setLines((L) => [...L, blank()])}>+ Thêm dòng</button>
      </fieldset>
      <label>Ghi chú<textarea name="note" rows={2} defaultValue={m?.note} placeholder="Nơi giao, yêu cầu về hãng, chứng chỉ PCCC…" /></label>
      {error && <p className="late" role="alert">{error}</p>}
      <div className="acts"><button className="btn" disabled={busy}>{busy ? "Đang gửi…" : m ? "Gửi duyệt lại" : "Gửi duyệt"}</button></div>
    </form>
  );
}
