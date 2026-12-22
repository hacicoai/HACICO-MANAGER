"use client";
import { useState, type FormEvent } from "react";
import { deleteNoticeGroup, saveNoticeGroup } from "@/app/actions";
import AssigneePicker from "@/components/AssigneePicker";
import Dialog from "@/components/Dialog";
import type { NoticeData, NoticeGroup } from "@/lib/notices";
import type { Profile, Role } from "@/lib/types";

/** Lập nhóm người nhận (VD: Đội thi công 1) để gửi thông báo cho cả nhóm */
export default function NoticeGroups({
  groups,
  people,
  me,
  onChange,
  onClose,
}: {
  groups: NoticeGroup[];
  people: Profile[];
  me: { id: string; role: Role };
  onChange: (d: NoticeData) => void;
  onClose: () => void;
}) {
  const [cur, setCur] = useState<{ id: string | null; name: string; members: string[] } | null>(groups.length ? null : { id: null, name: "", members: [] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (call: () => Promise<{ error?: string; data?: NoticeData | null }>) => {
    setBusy(true);
    setErr("");
    const r = await call().catch(() => ({ error: "Mất kết nối, chưa lưu được. Thử lại sau.", data: null }));
    setBusy(false);
    if (r.error) return setErr(r.error);
    if (r.data) onChange(r.data);
    setCur(null);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (cur) run(() => saveNoticeGroup(cur.id, cur.name, cur.members));
  };
  const names = (g: NoticeGroup) => people.filter((p) => g.member_ids.includes(p.id)).map((p) => p.full_name).join(", ");
  return (
    <Dialog title="Nhóm nhận thông báo" onClose={onClose}>
      {err && <p className="msg err" role="alert">{err}</p>}
      {cur ? (
        <form className="f" onSubmit={submit}>
          <label>Tên nhóm<input value={cur.name} onChange={(e) => setCur({ ...cur, name: e.target.value })} placeholder="VD: Đội thi công 1" required maxLength={100} /></label>
          <AssigneePicker label="Người trong nhóm" none="chưa chọn ai" people={people} value={cur.members} onChange={(members) => setCur({ ...cur, members })} />
          <div className="acts">
            <button className="btn" disabled={busy}>{busy ? "Đang lưu…" : cur.id ? "Lưu nhóm" : "Tạo nhóm"}</button>
            {groups.length > 0 && <button type="button" className="btn ghost" onClick={() => setCur(null)}>Quay lại</button>}
          </div>
        </form>
      ) : (
        <>
          {groups.map((g) => (
            <div key={g.id} className="report">
              <h3>{g.name} <span className="tag">{g.member_ids.length} người</span></h3>
              <p className="meta">{names(g)}</p>
              {(me.role === "admin" || g.created_by === me.id) && (
                <div className="acts">
                  <button type="button" className="btn ghost sm" onClick={() => setCur({ id: g.id, name: g.name, members: g.member_ids.filter((x) => people.some((p) => p.id === x)) })}>Sửa</button>
                  <button
                    type="button"
                    className="btn ghost sm"
                    style={{ color: "var(--red)" }}
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Xóa nhóm “${g.name}”? Người trong nhóm sẽ không xem lại được các thông báo chỉ gửi cho nhóm này.`)) run(() => deleteNoticeGroup(g.id));
                    }}
                  >
                    Xóa
                  </button>
                </div>
              )}
            </div>
          ))}
          <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => setCur({ id: null, name: "", members: [] })}>+ Tạo nhóm</button>
        </>
      )}
    </Dialog>
  );
}
