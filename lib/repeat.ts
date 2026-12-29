import { fmtDate } from "@/lib/format";
import type { RepeatEvery, Task } from "@/lib/types";

export const REPEATS: { key: RepeatEvery; label: string; next: string }[] = [
  { key: "day", label: "Hằng ngày", next: "ngày kế tiếp" },
  { key: "week", label: "Hằng tuần", next: "tuần kế tiếp" },
  { key: "month", label: "Hằng tháng", next: "tháng kế tiếp" },
];

/** Việc lặp lại theo chu kỳ nào (vẫn đúng khi chưa chạy SQL 018: chỉ có hằng tháng) */
export const repeatOf = (t: Partial<Pick<Task, "repeat_every" | "repeat_monthly">>): RepeatEvery | null =>
  t.repeat_every ?? (t.repeat_monthly ? "month" : null);
export const repeatLabel = (r: string | null | undefined) => REPEATS.find((x) => x.key === r)?.label ?? "Không";

const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
function addMonth(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m, Math.min(d, 28))).toISOString().slice(0, 10);
}

/**
 * Ngày bắt đầu và hạn của lần kế tiếp. Hằng ngày, hằng tuần: xong trễ thì bỏ qua các kỳ đã qua,
 * lấy kỳ gần nhất chưa qua hôm nay; tuần luôn giữ đúng thứ. Không đặt ngày nào thì tính từ hôm nay.
 */
export function nextDates(every: RepeatEvery, start: string | null, due: string | null, today: string): { start: string | null; due: string | null } {
  if (every === "month") return { start: start && addMonth(start), due: due && addMonth(due) };
  const step = every === "day" ? 1 : 7;
  const base = due ?? start;
  if (!base) return { start: null, due: addDays(today, step) };
  const behind = Math.ceil((Date.parse(today) - Date.parse(base)) / 86400000 / step);
  const shift = Math.max(1, behind) * step;
  return { start: start && addDays(start, shift), due: due && addDays(due, shift) };
}

/** Câu giải thích dưới ô Lặp lại */
export function repeatHint(every: RepeatEvery, start: string, due: string, today: string): string {
  const n = nextDates(every, start || null, due || null, today);
  const when = n.due ? `, hạn ${fmtDate(n.due)}` : n.start ? `, bắt đầu ${fmtDate(n.start)}` : "";
  return `Xong việc này, app tự tạo việc cho ${REPEATS.find((x) => x.key === every)!.next}${when}.`;
}
