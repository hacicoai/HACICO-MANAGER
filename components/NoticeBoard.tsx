"use client";
import { useEffect, useRef, useState } from "react";
import { deleteNotice, markNoticeRead } from "@/app/actions";
import { BELL_EVENT } from "@/components/Bell";
import NoticeForm from "@/components/NoticeForm";
import NoticeGroups from "@/components/NoticeGroups";
import { UNREAD_EVENT } from "@/components/NavLinks";
import { fmtDateTime, plain } from "@/lib/format";
import { NOTICE_LIMIT, type NoticeData, type NoticeKind, type NoticeView } from "@/lib/notices";
import type { Department, Profile, Role } from "@/lib/types";

const TABS: { key: NoticeKind | ""; label: string }[] = [
  { key: "", label: "Tất cả" },
  { key: "all", label: "Chung" },
  { key: "dept", label: "Phòng ban" },
  { key: "group", label: "Nhóm" },
  { key: "person", label: "Gửi riêng" },
];

export default function NoticeBoard({
  initial,
  openId,
  canPost,
  me,
  departments,
  people,
}: {
  initial: NoticeData;
  openId?: string;
  canPost: boolean;
  me: { id: string; role: Role };
  departments: Department[];
  people: Profile[];
}) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<NoticeKind | "">("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string[]>([]);
  const [box, setBox] = useState<"groups" | { edit: NoticeView | null } | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  // có thông báo mới từ máy chủ (chuông tự tải lại trang) thì cập nhật theo
  const key = JSON.stringify(initial);
  useEffect(() => setData(initial), [key]);

  const unread = data.notices.filter((n) => n.unread).length;
  // Danh sách bị giới hạn thì số trên menu do máy chủ đếm mới đủ, không ghi đè
  useEffect(() => {
    if (!data.full) window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: unread }));
  }, [unread, data.full]);

  const markRead = async (id: string) => {
    const set = (v: boolean) => setData((d) => ({ ...d, notices: d.notices.map((n) => (n.id === id ? { ...n, unread: v } : n)) }));
    set(false);
    const r = await markNoticeRead(id).catch(() => ({ ok: false }));
    if (!r.ok) set(true);
    else window.dispatchEvent(new Event(BELL_EVENT));
  };
  const toggle = (n: NoticeView) => {
    setOpen((L) => (L.includes(n.id) ? L.filter((x) => x !== n.id) : [...L, n.id]));
    if (n.unread) markRead(n.id);
  };
  // Mở từ chuông / thông báo điện thoại: bung sẵn đúng thông báo đó
  const opened = useRef("");
  useEffect(() => {
    if (!openId || opened.current === openId) return;
    const n = data.notices.find((x) => x.id === openId);
    if (!n) return;
    opened.current = openId;
    setTab("");
    setQ("");
    setOpen((L) => [...L, openId]);
    if (n.unread) markRead(openId);
    requestAnimationFrame(() => document.getElementById("tb-" + openId)?.scrollIntoView({ block: "center" }));
  }, [openId, data]);

  const remove = async (n: NoticeView) => {
    if (!window.confirm(`Xóa thông báo “${n.title}”? Mọi người sẽ không xem lại được nữa.`)) return;
    setErr("");
    const r = await deleteNotice(n.id).catch(() => ({ error: "Mất kết nối, chưa xóa được.", data: null }));
    if (r.error) setErr(r.error);
    else if (r.data) setData(r.data);
  };
  const words = plain(q).split(/\s+/);
  const list = data.notices.filter((n) => (!tab || n.kinds.includes(tab)) && words.every((w) => plain(`${n.title} ${n.body} ${n.author}`).includes(w)));
  return (
    <>
      <div className="head">
        <h1>Bảng thông báo</h1>
        {canPost && (
          <div className="acts">
            <button type="button" className="btn ghost" onClick={() => setBox("groups")}>Nhóm nhận ({data.groups.length})</button>
            <button type="button" className="btn" onClick={() => { setMsg(""); setBox({ edit: null }); }}>+ Đăng thông báo</button>
          </div>
        )}
      </div>
      {msg && <p className="msg" role="status">✓ {msg}</p>}
      {err && <p className="msg err" role="alert">{err}</p>}
      {data.notices.length > 3 && (
        <div className="filters" role="search">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tiêu đề, nội dung, người đăng…" aria-label="Tìm thông báo" />
        </div>
      )}
      <div className="tabs">
        {TABS.map((t) => {
          const n = data.notices.filter((x) => x.unread && (!t.key || x.kinds.includes(t.key))).length;
          return (
            <button key={t.key} type="button" aria-pressed={tab === t.key} className={tab === t.key ? "btn sm" : "btn ghost sm"} onClick={() => setTab(t.key)}>
              {t.label}{n > 0 && <b className="navbadge">{n}</b>}
            </button>
          );
        })}
      </div>
      {list.map((n) => {
        const on = open.includes(n.id);
        return (
          <article key={n.id} id={"tb-" + n.id} className={`panel notice${n.unread ? " unread" : ""}`}>
            <button type="button" className="notice-head" aria-expanded={on} onClick={() => toggle(n)}>
              <strong>{n.title}</strong>
              {n.unread && <span className="navbadge">Mới</span>}
              {!on && n.body && <span className="notice-peek">{n.body}</span>}
            </button>
            {on && n.body && <p className="notice-body">{n.body}</p>}
            <div className="meta">
              {n.to.map((x, i) => <span key={i} className="tag">{x}</span>)}
              <span>{n.author} · {fmtDateTime(n.created_at)}{n.edited && " · đã sửa"}</span>
            </div>
            {n.manage && (
              <div className="notice-manage">
                <details>
                  <summary>Đã xem {n.manage.seen}/{n.manage.total} người</summary>
                  <p className="meta">{n.manage.unseen.length ? `Chưa xem: ${n.manage.unseen.join(", ")}` : n.manage.total ? "Mọi người đã xem hết." : "Chưa có ai ở nơi nhận này."}</p>
                </details>
                <button type="button" className="btn ghost sm" onClick={() => { setMsg(""); setBox({ edit: n }); }}>Sửa</button>
                <button type="button" className="btn ghost sm" style={{ color: "var(--red)" }} onClick={() => remove(n)}>Xóa</button>
              </div>
            )}
          </article>
        );
      })}
      {!list.length && <p className="empty">{q.trim() ? "Không có thông báo nào khớp." : tab ? "Chưa có thông báo loại này." : "Chưa có thông báo nào."}</p>}
      {data.full && <p className="meta">Chỉ hiện {NOTICE_LIMIT} thông báo gần nhất.</p>}
      {box && box !== "groups" && (
        <NoticeForm
          key={box.edit?.id ?? "new"}
          notice={box.edit}
          departments={departments}
          groups={data.groups}
          people={people}
          meId={me.id}
          onClose={() => setBox(null)}
          onSaved={(d, text) => { if (d) setData(d); setErr(""); setMsg(text); setBox(null); }}
        />
      )}
      {box === "groups" && <NoticeGroups groups={data.groups} people={people} me={me} onChange={setData} onClose={() => setBox(null)} />}
    </>
  );
}
