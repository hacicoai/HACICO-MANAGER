export type Role = "admin" | "manager" | "staff";
export type Status = "todo" | "doing" | "review" | "done";
export type Priority = "high" | "normal" | "low";

export type Department = { id: string; name: string; position: number };
export type Workflow = { id: string; name: string; position: number };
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
  kind: "construction" | "maintenance" | "internal";
  workflow_id: string | null;
  stage_id: string | null;
  manager_id: string | null;
  end_date: string | null;
  archived: boolean;
};
export type Task = {
  id: string;
  title: string;
  description: string;
  project_id: string | null;
  department_id: string | null;
  assignee_id: string | null;
  created_by: string | null;
  due_date: string | null;
  priority: Priority;
  status: Status;
  progress: number;
  repeat_monthly: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export const STATUSES: { key: Status; label: string; color: string }[] = [
  { key: "todo", label: "Cần làm", color: "#9fb3ad" },
  { key: "doing", label: "Đang làm", color: "#2f7de1" },
  { key: "review", label: "Chờ duyệt", color: "#e0a100" },
  { key: "done", label: "Hoàn thành", color: "#00875a" },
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
export const PROJECT_KINDS = [
  { key: "construction", label: "Thiết kế – thi công" },
  { key: "maintenance", label: "Bảo trì định kỳ" },
  { key: "internal", label: "Việc nội bộ" },
] as const;
