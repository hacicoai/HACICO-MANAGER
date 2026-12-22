import type { Profile } from "@/lib/types";

/** Nơi nhận của một thông báo: chung, hoặc tích nhiều phòng ban / nhóm / người */
export type Targets = { to_all: boolean; department_ids: string[]; group_ids: string[]; user_ids: string[] };
export type NoticeGroup = { id: string; name: string; member_ids: string[]; created_by: string | null };
export type NoticeRow = Targets & {
  id: string;
  title: string;
  body: string;
  author_id: string | null;
  created_at: string;
  edited_at: string | null;
};
export type NoticeKind = "all" | "dept" | "group" | "person";

/** Một thông báo đã tính sẵn để hiện lên màn hình */
export type NoticeView = {
  id: string;
  title: string;
  body: string;
  author: string;
  created_at: string;
  edited: boolean;
  unread: boolean;
  kinds: NoticeKind[];
  to: string[]; // tên nơi nhận
  // chỉ có với người đăng và Quản trị
  manage?: { targets: Targets; seen: number; total: number; unseen: string[] };
};
export type NoticeData = { notices: NoticeView[]; groups: NoticeGroup[]; full: boolean };

export const NOTICE_LIMIT = 200;

/** Những người đang làm việc nhận được thông báo */
export function recipients(t: Targets, people: Profile[], groups: NoticeGroup[]): Profile[] {
  const inGroups = new Set(groups.filter((g) => t.group_ids.includes(g.id)).flatMap((g) => g.member_ids));
  return people.filter(
    (p) =>
      p.active &&
      (t.to_all || t.user_ids.includes(p.id) || inGroups.has(p.id) || (!!p.department_id && t.department_ids.includes(p.department_id)))
  );
}

export const hasTarget = (t: Targets) => t.to_all || t.department_ids.length + t.group_ids.length + t.user_ids.length > 0;
