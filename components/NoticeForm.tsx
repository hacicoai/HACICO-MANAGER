"use client";
import { useState, type FormEvent } from "react";
import { saveNotice } from "@/app/actions";
import AssigneePicker from "@/components/AssigneePicker";
import Dialog from "@/components/Dialog";
import { hasTarget, recipients, type NoticeData, type NoticeGroup, type NoticeView, type Targets } from "@/lib/notices";
import type { Department, Profile } from "@/lib/types";

function Ticks({ label, items, value, onChange }: { label: string; items: { id: string; name: string }[]; value: string[]; onChange: (ids: string[]) => void }) {
  return (
    <div className="lbl" role="group" aria-label={label}>
      <div>{label}</div>
      <div className="picker">
        <div className="picker-list" style={{ maxHeight: "none" }}>
          {items.map((x) => (
            <label key={x.id} className="check">
              <input type="checkbox" checked={value.includes(x.id)} onChange={(e) => onChange(e.target.checked ? [...value, x.id] : value.filter((v) => v !== x.id))} />
              <span>{x.name}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function NoticeForm({
  notice,
  departments,
  groups,
  people,
  meId,
  onClose,
  onSaved,
}: {
  notice: NoticeView | null; // null = đăng mới
  departments: Department[];
  groups: NoticeGroup[];
  people: Profile[];
  meId: string;
  onClose: () => void;
  onSaved: (data: NoticeData | null | undefined, text: string) => void;
}) {
  const [t, setT] = useState<Targets>(notice?.manage?.targets ?? { to_all: false, department_ids: [], group_ids: [], user_ids: [] });
  const [title, setTitle] = useState(notice?.title ?? "");
  const [body, setBody] = useState(notice?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (x: Partial<Targets>) => setT((p) => ({ ...p, ...x }));
  const count = recipients(t, people, groups).filter((p) => p.id !== meId).length;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasTarget(t)) return setErr("Chưa chọn nơi nhận: tích Toàn công ty, phòng ban, nhóm hoặc từng người.");
    setBusy(true);
    setErr("");
    const r = await saveNotice(notice?.id ?? null, { title, body, ...t }).catch(() => ({ error: "Mất kết nối, chưa lưu được. Thử lại sau.", data: null }));
    setBusy(false);
    if (r.error) setErr(r.error);
    else onSaved(r.data, notice ? "Đã lưu thông báo." : `Đã đăng thông báo “${title.trim()}” tới ${count} người.`);
  };
  return (
    <Dialog title={notice ? "Sửa thông báo" : "Đăng thông báo"} onClose={onClose}>
      <form className="f" onSubmit={submit}>
        <label>Tiêu đề<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus /></label>
        <label>Nội dung<textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        <label className="check notice-all">
          <input type="checkbox" checked={t.to_all} onChange={(e) => set({ to_all: e.target.checked })} />
          <span><b>Thông báo chung</b> – gửi toàn công ty</span>
        </label>
        {!t.to_all && (
          <>
            <Ticks label="Phòng ban" items={departments} value={t.department_ids} onChange={(department_ids) => set({ department_ids })} />
            {groups.length > 0 && (
              <Ticks label="Nhóm" items={groups.map((g) => ({ id: g.id, name: `${g.name} (${g.member_ids.length})` }))} value={t.group_ids} onChange={(group_ids) => set({ group_ids })} />
            )}
            <AssigneePicker label="Từng người" none="chưa chọn ai" people={people.filter((p) => p.id !== meId)} value={t.user_ids} onChange={(user_ids) => set({ user_ids })} />
          </>
        )}
        {err && <p className="msg err" role="alert">{err}</p>}
        <div className="acts">
          <button className="btn" disabled={busy}>{busy ? "Đang lưu…" : notice ? "Lưu" : "Đăng thông báo"}</button>
          <span className="meta" aria-live="polite">{hasTarget(t) ? `Gửi tới ${count} người` : "Chưa chọn nơi nhận"}</span>
        </div>
      </form>
    </Dialog>
  );
}
