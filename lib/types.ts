export type Role = "admin" | "manager" | "staff";
export type Status = "todo" | "accepted" | "adjust" | "doing" | "review" | "done" | "failed";
export type Priority = "high" | "normal" | "low";

export type Department = { id: string; name: string; position: number };
export type Workflow = { id: string; name: string; position: number };
export type ProjectKind = { id: string; name: string; position: number };
export type Stage = { id: string; name: string; position: number; workflow_id: string | null };
export type Profile = {
  id: string;
  full_name: string;
  job_title: string;
  phone: string;
  department_id: string | null;
  role: Role;
  active: boolean;
};
export type Project = {
  id: string;
  name: string;
  client: string;
  address: string;
  kind: string;
  workflow_id: string | null;
  stage_id: string | null;
  manager_id: string | null;
  end_date: string | null;
  archived: boolean;
  created_at: string;
};
export type RepeatEvery = "day" | "week" | "month";
export type Task = {
  id: string;
  title: string;
  description: string;
  project_id: string | null;
  department_id: string | null;
  assignee_id: string | null; // người đầu tiên trong assignee_ids
  assignee_ids?: string[]; // chưa có khi chưa chạy SQL 009
  created_by: string | null;
  start_date?: string | null;
  due_date: string | null;
  priority: Priority;
  status: Status;
  progress: number;
  repeat_monthly: boolean;
  repeat_every?: RepeatEvery | null; // chu kỳ lặp lại; chưa có khi chưa chạy SQL 018
  estimate_hours?: number | null;
  group_id?: string | null; // nhóm việc trong dự án (SQL 010)
  status_note?: string; // lý do điều chỉnh / trả lại gần nhất; chưa có khi chưa chạy SQL 016
  reassigned_to?: string | null; // việc không hoàn thành đã giao lại thành việc này (SQL 016)
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Việc đã đóng: hoàn thành hoặc không hoàn thành */
export const isClosed = (t: { status: string }) => t.status === "done" || t.status === "failed";

/** Mọi người phụ trách của một việc (vẫn đúng khi chưa chạy SQL 009) */
export function assigneesOf(t: { assignee_id: string | null; assignee_ids?: string[] | null }): string[] {
  return t.assignee_ids ?? (t.assignee_id ? [t.assignee_id] : []);
}

/** Các việc nhân viên tự tạo cho chính mình (không phải được giao): người tạo là nhân viên và đang phụ trách việc đó */
export function selfMadeIds(tasks: Pick<Task, "id" | "created_by" | "assignee_id" | "assignee_ids">[], people: Pick<Profile, "id" | "role">[]): string[] {
  const staff = new Set(people.filter((p) => p.role === "staff").map((p) => p.id));
  return tasks.filter((t) => t.created_by && staff.has(t.created_by) && assigneesOf(t).includes(t.created_by)).map((t) => t.id);
}

export const STATUSES: { key: Status; label: string; color: string }[] = [
  { key: "todo", label: "Chờ nhận", color: "#9fb3ad" },
  { key: "adjust", label: "Điều chỉnh", color: "#d9622b" },
  { key: "accepted", label: "Đã nhận", color: "#5fb8c9" },
  { key: "doing", label: "Đang làm", color: "#2f7de1" },
  { key: "review", label: "Chờ duyệt", color: "#e0a100" },
  { key: "done", label: "Hoàn thành", color: "#00875a" },
  { key: "failed", label: "Không hoàn thành", color: "#b3261e" },
];
export const PRIORITIES: { key: Priority; label: string }[] = [
  { key: "high", label: "Cao" },
  { key: "normal", label: "Trung bình" },
  { key: "low", label: "Thấp" },
];
export const ROLES: { key: Role; label: string }[] = [
  { key: "admin", label: "Quản trị (Giám đốc)" },
  { key: "manager", label: "Trưởng phòng" },
  { key: "staff", label: "Nhân viên" },
];
// Loại có sẵn, chỉ dùng khi chưa chạy SQL 004 (bảng project_kinds chưa có)
export const DEFAULT_PROJECT_KINDS: ProjectKind[] = [
  { id: "construction", name: "Thiết kế – thi công", position: 1 },
  { id: "maintenance", name: "Bảo trì định kỳ", position: 2 },
  { id: "internal", name: "Việc nội bộ", position: 3 },
];
