import { fmtNum } from "@/lib/materials";

/** Các tab con. contract là bảng hợp đồng, bốn loại còn lại nhập theo từng lần. */
export const VOLUME_KINDS = [
  { key: "contract", tab: "Hợp đồng", label: "Khối lượng hợp đồng", base: "", done: "" },
  { key: "order", tab: "Đặt vật tư", label: "Khối lượng đặt vật tư", base: "KL quy đổi", done: "Đã đặt" },
  { key: "receive", tab: "Nhập vật tư", label: "Khối lượng nhập vật tư", base: "Đã đặt", done: "Đã nhập" },
  { key: "invoice", tab: "Hóa đơn", label: "Khối lượng hóa đơn đầu vào", base: "Đã nhập", done: "Đã có hóa đơn" },
  { key: "pay", tab: "Thanh toán", label: "Khối lượng thanh toán với chủ đầu tư", base: "KL hợp đồng", done: "Đã thanh toán" },
] as const;
export type Kind = (typeof VOLUME_KINDS)[number]["key"];
export type EntryKind = Exclude<Kind, "contract">;
export const isKind = (v: unknown): v is Kind => VOLUME_KINDS.some((k) => k.key === v);
export const isEntryKind = (v: unknown): v is EntryKind => isKind(v) && v !== "contract";
export const kindOf = (k: Kind) => VOLUME_KINDS.find((x) => x.key === k)!;

export type ItemFields = {
  heading: boolean; // dòng tên nhóm, không có số liệu
  stt: string;
  name: string;
  unit: string;
  unit2: string; // đơn vị sau quy đổi; để trống: giống unit
  qty: number | null;
  price_material: number | null;
  price_labor: number | null;
  factor: number;
};
/** Một dòng hợp đồng kèm tổng đã nhập (view volume_sheet) */
export type VolumeItem = ItemFields & { id: string; project_id: string; position: number; ordered: number; received: number; invoiced: number; paid: number };
export type VolumeEntry = { id: string; item_id: string; kind: EntryKind; batch: string; qty: number; entry_date: string; doc: string; note: string; created_by: string | null; created_at: string };
export type Ticket = { id: string; code: string; title: string; ordered: boolean; received: boolean };
export type VolumeData = {
  project: { id: string; name: string };
  items: VolumeItem[];
  entries: VolumeEntry[];
  assignees: Record<Kind, string[]>;
  names: Record<string, string>;
  tickets: Ticket[];
  meId: string;
  canManage: boolean;
  canPrice: boolean;
  canEdit: Record<Kind, boolean>;
};

const TOTAL = { order: "ordered", receive: "received", invoice: "invoiced", pay: "paid" } as const;
export const round3 = (n: number) => Math.round(n * 1000) / 1000;
export const converted = (i: Pick<VolumeItem, "qty" | "factor">) => (i.qty === null ? null : round3(i.qty * i.factor));
export const doneOf = (i: VolumeItem, k: EntryKind) => i[TOTAL[k]];
/** Khối lượng đem ra so ở mỗi tab: đặt so với quy đổi, nhập so với đặt, hóa đơn so với nhập, thanh toán so với hợp đồng */
export const baseOf = (i: VolumeItem, k: EntryKind): number | null =>
  k === "order" ? converted(i) : k === "receive" ? i.ordered : k === "invoice" ? i.received : i.qty;
export const unitOf = (i: Pick<VolumeItem, "unit" | "unit2">, k: Kind) => (k === "pay" || k === "contract" ? i.unit : i.unit2 || i.unit);
/** Thử cộng thêm một khối lượng vào dòng, để cảnh báo ngay khi đang gõ */
export const withMore = (i: VolumeItem, k: EntryKind, more: number): VolumeItem => ({ ...i, [TOTAL[k]]: round3(doneOf(i, k) + more) });

export const priceTotal = (i: ItemFields) => (i.price_material === null && i.price_labor === null ? null : (i.price_material ?? 0) + (i.price_labor ?? 0));
export const money = (qty: number | null, price: number | null) => (qty === null || price === null ? null : Math.round(qty * price));

/** over: vượt, sai thứ tự; short: còn thiếu */
export type Warn = { kind: Kind; level: "over" | "short"; text: string };
export function warnsOf(i: VolumeItem, canPrice: boolean): Warn[] {
  if (i.heading) return [];
  const w: Warn[] = [];
  const gap = (kind: Kind, level: Warn["level"], label: string, n: number) => {
    if (n > 0.001) w.push({ kind, level, text: `${label} ${fmtNum(round3(n))} ${unitOf(i, kind)}`.trim() });
  };
  if (i.qty === null) w.push({ kind: "contract", level: "short", text: "Chưa có khối lượng hợp đồng" });
  if (canPrice && priceTotal(i) === null) w.push({ kind: "contract", level: "short", text: "Chưa có đơn giá" });
  const conv = converted(i);
  if (conv !== null) gap("order", "over", "Đặt vượt", i.ordered - conv);
  gap("receive", "over", "Nhập nhiều hơn đặt", i.received - i.ordered);
  gap("receive", "short", "Chưa về", i.ordered - i.received);
  gap("invoice", "over", "Hóa đơn nhiều hơn hàng nhập", i.invoiced - i.received);
  gap("invoice", "short", "Thiếu hóa đơn", i.received - i.invoiced);
  if (i.qty !== null) gap("pay", "over", "Thanh toán vượt hợp đồng", i.paid - i.qty);
  // Dòng không đặt vật tư (chỉ có nhân công) thì không so với hàng nhập
  if (i.ordered > 0) gap("pay", "short", "Thanh toán nhiều hơn hàng đã nhập", i.paid - i.received / i.factor);
  return w;
}
/** Phiếu vật tư đã đặt hoặc đã nhận mà chưa thấy mã phiếu ở ô số chứng từ của tab tương ứng */
export const missingTickets = (d: Pick<VolumeData, "tickets" | "entries" | "items">, k: Kind): Ticket[] => {
  if ((k !== "order" && k !== "receive") || !d.items.length) return [];
  const docs = d.entries.filter((e) => e.kind === k).flatMap((e) => e.doc.toUpperCase().match(/VT-\d+/g) ?? []);
  return d.tickets.filter((t) => (k === "order" ? t.ordered : t.received) && !docs.includes(t.code));
};
