// Bấm giờ theo công việc: tính giờ, khoảng thời gian báo cáo
export type TimeEntry = {
  id: string;
  user_id: string;
  task_id: string;
  started_at: string;
  ended_at: string | null;
};
export type DailyReport = {
  id: string;
  user_id: string;
  report_date: string;
  summary: string;
  note: string;
  submitted_at: string;
};
export type ReportComment = { id: string; report_id: string; author_id: string | null; body: string; created_at: string };

/** Số giờ của một lần bấm (đang chạy thì tính tới giờ hiện tại) */
export function entryHours(e: TimeEntry, now = Date.now()): number {
  const end = e.ended_at ? Date.parse(e.ended_at) : now;
  return Math.max(0, end - Date.parse(e.started_at)) / 3600000;
}
export const sumHours = (L: TimeEntry[], now = Date.now()) => L.reduce((s, e) => s + entryHours(e, now), 0);

/** 1.5 -> "1,5" ; 0.25 -> "0,25" */
export function fmtHours(h: number): string {
  const r = Math.round(h * 100) / 100;
  return r.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
}
/** 5400 giây -> "1:30:00" */
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
}

/** Ngày (YYYY-MM-DD, giờ VN) của một thời điểm */
export function dayVN(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));
}
/** Đầu ngày theo giờ VN, dạng ISO để lọc trong CSDL */
export const startOfDayVN = (d: string) => new Date(`${d}T00:00:00+07:00`).toISOString();

function addDays(d: string, n: number): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export const PERIODS = [
  { key: "week", label: "Tuần này" },
  { key: "lastweek", label: "Tuần trước" },
  { key: "month", label: "Tháng này" },
  { key: "lastmonth", label: "Tháng trước" },
] as const;
export type PeriodKey = (typeof PERIODS)[number]["key"];

/** Khoảng ngày [from, to] (tính cả 2 đầu) của một kỳ báo cáo */
export function periodRange(key: string | undefined, today: string): { key: PeriodKey; from: string; to: string } {
  const wd = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Thứ 2
  const monday = addDays(today, -wd);
  const [y, m] = today.split("-").map(Number);
  const first = `${today.slice(0, 7)}-01`;
  const lastPrevMonth = addDays(first, -1);
  switch (key) {
    case "lastweek":
      return { key, from: addDays(monday, -7), to: addDays(monday, -1) };
    case "month":
      return { key, from: first, to: addDays(`${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, "0")}-01`, -1) };
    case "lastmonth":
      return { key, from: `${lastPrevMonth.slice(0, 7)}-01`, to: lastPrevMonth };
    default:
      return { key: "week", from: monday, to: addDays(monday, 6) };
  }
}
export { addDays };
