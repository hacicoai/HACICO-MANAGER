import "server-only";
import { getLookups, getMe } from "@/lib/data";
import { NOTICE_LIMIT, recipients, type NoticeData, type NoticeGroup, type NoticeKind, type NoticeRow, type NoticeView } from "@/lib/notices";

/** Thông báo người đang đăng nhập được xem. Chưa chạy SQL 011 thì trả về null. */
export async function loadNotices(): Promise<NoticeData | null> {
  const { supabase, me, can } = await getMe();
  const [a, g, lk] = await Promise.all([
    supabase.from("announcements").select("*, announcement_reads(user_id)").order("created_at", { ascending: false }).limit(NOTICE_LIMIT),
    supabase.from("notice_groups").select("id, name, member_ids, created_by").order("name"),
    getLookups(),
  ]);
  if (a.error || g.error) {
    console.error("Không đọc được bảng thông báo:", a.error ?? g.error);
    return null;
  }
  const groups = g.data as NoticeGroup[];
  const rows = a.data as (NoticeRow & { announcement_reads: { user_id: string }[] })[];
  const notices = rows.map((n): NoticeView => {
    const read = n.announcement_reads.map((r) => r.user_id);
    const mine = n.author_id === me.id;
    const manage = me.role === "admin" || (can("notice.post") && mine);
    const who = recipients(n, lk.people, groups);
    const kinds: NoticeKind[] = n.to_all ? ["all"] : [];
    const to: string[] = n.to_all ? ["Toàn công ty"] : [];
    if (!n.to_all) {
      const depts = lk.departments.filter((d) => n.department_ids.includes(d.id)).map((d) => d.name);
      const grps = groups.filter((x) => n.group_ids.includes(x.id)).map((x) => `Nhóm ${x.name}`);
      // Người nhận chỉ thấy loại đúng với mình (VD nhận qua phòng ban thì không nằm ở tab Gửi riêng)
      const all = manage || mine;
      if (all ? n.department_ids.length : me.department_id && n.department_ids.includes(me.department_id)) kinds.push("dept");
      if (all ? n.group_ids.length : groups.some((x) => n.group_ids.includes(x.id) && x.member_ids.includes(me.id))) kinds.push("group");
      if (all ? n.user_ids.length : n.user_ids.includes(me.id)) kinds.push("person");
      to.push(...depts, ...grps);
      // Người nhận chỉ biết là gửi riêng cho mình; tên những người khác chỉ người đăng và Quản trị thấy
      if (all) to.push(...lk.people.filter((p) => n.user_ids.includes(p.id)).map((p) => p.full_name));
      else if (n.user_ids.includes(me.id)) to.push("Gửi riêng cho bạn");
    }
    const others = who.filter((p) => p.id !== n.author_id);
    const unseen = others.filter((p) => !read.includes(p.id)).map((p) => p.full_name);
    return {
      id: n.id,
      title: n.title,
      body: n.body,
      author: lk.people.find((p) => p.id === n.author_id)?.full_name ?? "—",
      created_at: n.created_at,
      edited: !!n.edited_at,
      unread: !mine && !read.includes(me.id) && who.some((p) => p.id === me.id),
      kinds,
      to,
      ...(manage
        ? {
            manage: {
              targets: { to_all: n.to_all, department_ids: n.department_ids, group_ids: n.group_ids, user_ids: n.user_ids },
              seen: others.length - unseen.length,
              total: others.length,
              unseen,
            },
          }
        : {}),
    };
  });
  return { notices, groups: can("notice.post") ? groups : [], full: rows.length >= NOTICE_LIMIT };
}
