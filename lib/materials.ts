import type { Perm } from "@/lib/perms";

/** Các bước lưu trong cột step: bước đang chờ làm. Riêng "Phê duyệt giá" có hai cấp, xem FLOW. */
export const MATERIAL_STEPS = [
  { name: "Đặt vật tư", wait: "Chờ người đặt sửa lại" },
  { name: "Phê duyệt", wait: "Chờ duyệt đề nghị" },
  { name: "Lấy giá", wait: "Chờ lấy giá" },
  { name: "Phê duyệt giá", wait: "Chờ duyệt giá" },
  { name: "Đặt hàng", wait: "Chờ đặt hàng" },
  { name: "Giao hàng", wait: "Chờ giao hàng" },
  { name: "Giấy tờ", wait: "Chờ giấy tờ" },
  { name: "Hoàn thành", wait: "Hoàn thành" },
] as const;
/** Các bước hiện trên màn hình: duyệt giá tách thành trưởng phòng trước, Quản trị sau */
export const FLOW = MATERIAL_STEPS.flatMap((s): { name: string; wait: string }[] =>
  s.name === "Phê duyệt giá"
    ? [{ name: "Trưởng phòng duyệt giá", wait: "Chờ trưởng phòng duyệt giá" }, { name: "Quản trị duyệt giá", wait: "Chờ Quản trị duyệt giá" }]
    : [s]
);
type At = Pick<MaterialRow, "step" | "price_checked">;
/** Vị trí của phiếu trong FLOW */
export const flowIndex = (m: At) => (m.step > STEP.approvePrice || finalPrice(m) ? m.step + 1 : m.step);
/** Trưởng phòng đã duyệt giá, đang chờ duyệt lần cuối */
export const finalPrice = (m: At) => m.step === STEP.approvePrice && !!m.price_checked;
export const STEP = { request: 0, approve: 1, quote: 2, approvePrice: 3, order: 4, deliver: 5, papers: 6, done: 7 } as const;
export const MATERIAL_LIMIT = 500;

export type MaterialItem = { name: string; spec: string; unit: string; qty: number; price: number | null };
/** Phiếu chỉ có tệp đính kèm được lưu thành một dòng này, để các bước giá và tổng tiền dùng chung */
export const FILE_ITEM: MaterialItem = { name: "Vật tư theo tệp đính kèm", spec: "", unit: "lô", qty: 1, price: null };
export const isFileOnly = (items: MaterialItem[]) => items.length === 1 && items[0].name === FILE_ITEM.name;
export type MaterialRow = {
  id: string;
  no: number;
  title: string;
  project_id: string | null;
  needed_date: string | null;
  note: string;
  items: MaterialItem[];
  supplier: string;
  delivery_date: string | null;
  step: number;
  cancelled: boolean;
  price_checked?: boolean; // chưa có khi chưa chạy SQL 014
  version: number;
  created_by: string | null;
  created_at: string;
};
export type MaterialView = MaterialRow & { project: string; requester: string; mine: boolean };
export type MaterialDetail = MaterialView & {
  canAct: boolean;
  canCancel: boolean;
  canAttach: boolean;
  logs: { id: string; who: string; action: string; note: string; created_at: string }[];
  files: { id: string; name: string; step: number; url: string | null; created_at: string }[];
};

/** Quyền cần có để làm một bước; null: việc của người đặt */
const STEP_PERM: (Perm | null)[] = [null, "material.approve", "material.buy", "material.approve", "material.buy", "material.buy", "material.buy", null];

export const permOf = (m: At): Perm | null => (finalPrice(m) ? "material.approve_price" : STEP_PERM[m.step]);

type Who = { id: string; admin: boolean; can: (p: Perm) => boolean };

/** Người này có xử lý được bước hiện tại không */
export function canActOn(m: At & Pick<MaterialRow, "cancelled" | "created_by">, u: Who): boolean {
  if (m.cancelled || m.step >= STEP.done) return false;
  if (u.admin) return true;
  const perm = permOf(m);
  if (perm && u.can(perm)) return true;
  // Người đặt tự sửa phiếu bị trả lại, và xác nhận đã nhận hàng
  return m.created_by === u.id && (m.step === STEP.request || m.step === STEP.deliver);
}

/** Đang tới lượt người này. Quản trị làm thay được mọi bước, nhưng chỉ tính là tới lượt ở bước duyệt giá cuối và phiếu của mình. */
export const isTurnOf = (m: At & Pick<MaterialRow, "cancelled" | "created_by">, u: Who): boolean =>
  canActOn(m, u) && (!u.admin || finalPrice(m) || canActOn(m, { ...u, admin: false, can: () => false }));

/** Người đặt hủy được khi chưa đặt hàng; Quản trị hủy được tới khi hoàn thành */
export const canCancel = (m: Pick<MaterialRow, "step" | "cancelled" | "created_by">, u: Who) =>
  !m.cancelled && m.step < STEP.done && (u.admin || (m.created_by === u.id && m.step < STEP.order));

export const materialCode = (no: number) => `VT-${String(no).padStart(3, "0")}`;
export const itemsTotal = (items: MaterialItem[]) => items.reduce((a, i) => a + Math.round(i.qty * (i.price ?? 0)), 0);
export const fmtNum = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
export const fmtMoney = (n: number) => `${fmtNum(n)} đ`;

/** Số lượng gõ kiểu Việt Nam: "1.500" là một nghìn rưỡi, "2,5" là hai phẩy năm. Sai thì trả về null. */
export function parseQty(v: string): number | null {
  let s = v.replace(/\s/g, "");
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replaceAll(".", "");
  s = s.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s) * 1000) / 1000;
  return n > 0 && n < 1e9 ? n : null;
}
/** Đơn giá là số đồng nguyên: chỉ giữ chữ số */
export function parsePrice(v: string): number | null {
  const n = Number(v.replace(/\D/g, ""));
  return n > 0 && n < 1e12 ? n : null;
}
