import type { Role } from "@/lib/types";

/** Các quyền tích chọn được cho chức vụ và nhóm (kiểm tra ở cả máy chủ app lẫn RLS trong SQL 012) */
export const PERM_SECTIONS = [
  {
    title: "Dự án và công việc",
    perms: [
      { key: "project.view_all", label: "Xem mọi dự án và công việc", hint: "Không tích: chỉ thấy dự án mình phụ trách, mình tạo, được cấp quyền xem hoặc có việc của mình." },
      { key: "project.manage", label: "Tạo, sửa, lưu trữ dự án", hint: "Gồm chuyển bước quy trình và chọn người được xem." },
      { key: "task.manage", label: "Sửa, xóa việc của người khác", hint: "Trong các việc mình xem được. Gồm quản lý nhóm việc." },
    ],
  },
  {
    title: "Vật tư",
    perms: [
      { key: "material.approve", label: "Phê duyệt vật tư", hint: "Duyệt đề nghị và duyệt giá lần đầu. Tự thấy mọi phiếu vật tư." },
      { key: "material.approve_price", label: "Duyệt giá vật tư lần cuối", hint: "Duyệt sau trưởng phòng. Quản trị luôn có quyền này, tích thêm nếu cần người duyệt thay." },
      { key: "material.buy", label: "Lấy giá, đặt hàng, giấy tờ vật tư", hint: "Tự thấy mọi phiếu vật tư. Ai cũng đặt được vật tư mà không cần quyền này." },
    ],
  },
  {
    title: "Khối lượng dự án",
    perms: [
      { key: "volume.manage", label: "Lập bảng khối lượng, giao người nhập", hint: "Trong các dự án mình xem được. Nhập và xóa được ở mọi tab con, tự kèm quyền xem đơn giá. Người được giao nhập thì không cần quyền này." },
      { key: "volume.price", label: "Xem đơn giá, thành tiền hợp đồng", hint: "Không tích: vẫn xem được khối lượng của dự án mình xem được, nhưng không thấy tiền." },
    ],
  },
  {
    title: "Thông báo",
    perms: [{ key: "notice.post", label: "Đăng thông báo", hint: "Gồm lập nhóm nhận thông báo." }],
  },
  {
    title: "Chấm công và giờ làm",
    perms: [
      { key: "attendance.view", label: "Xem chấm công cả công ty", hint: "Gồm tải bảng công Excel." },
      { key: "attendance.edit", label: "Sửa chấm công, đặt giờ làm việc", hint: "Tự kèm quyền xem chấm công cả công ty." },
      { key: "time.view", label: "Xem giờ làm và báo cáo ngày của mọi người", hint: "Gồm viết nhận xét vào báo cáo." },
      { key: "time.edit", label: "Xóa lần bấm giờ sai", hint: "Trong các việc mình xem được." },
    ],
  },
  {
    title: "Quản trị",
    perms: [
      { key: "people.manage", label: "Thêm, sửa, khóa nhân viên", hint: "Không đổi được chức vụ, nhóm quyền và không sửa được tài khoản Quản trị." },
      { key: "catalog.manage", label: "Sửa phòng ban, loại dự án, quy trình", hint: "" },
    ],
  },
] as const;

export type Perm = (typeof PERM_SECTIONS)[number]["perms"][number]["key"];
export const PERMS: { key: Perm; label: string }[] = PERM_SECTIONS.flatMap((s) => [...s.perms]);

/** Quyền theo chức vụ khi chưa chạy SQL 012 */
export const DEFAULT_PERMS: Record<Role, Perm[]> = {
  admin: PERMS.map((p) => p.key),
  manager: ["project.manage", "task.manage", "notice.post", "attendance.view", "time.view"],
  staff: [],
};

/** Bỏ quyền lạ, thêm quyền đi kèm (sửa chấm công thì phải xem được) */
export function cleanPerms(list: string[]): Perm[] {
  const has = new Set(list);
  if (has.has("attendance.edit")) has.add("attendance.view");
  if (has.has("volume.manage")) has.add("volume.price");
  return PERMS.map((p) => p.key).filter((k) => has.has(k));
}

/** role khác null: quyền mặc định của chức vụ; null: nhóm tự lập */
export type PermGroup = { id: string; name: string; role: "manager" | "staff" | null; perms: Perm[]; member_ids: string[] };

/** Quyền thực tế của một người: chức vụ cộng các nhóm tham gia */
export function permsOf(p: { id: string; role: Role }, groups: PermGroup[]): Perm[] {
  if (p.role === "admin") return DEFAULT_PERMS.admin;
  return cleanPerms(groups.filter((g) => g.role === p.role || g.member_ids.includes(p.id)).flatMap((g) => g.perms));
}
