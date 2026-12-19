// Tính công từ giờ vào / ra ca (giờ Việt Nam, UTC+7, không đổi giờ mùa hè)

export type Attendance = {
  id: string;
  user_id: string;
  work_date: string;
  check_in: string | null;
  check_out: string | null;
  in_lat: number | null;
  in_lng: number | null;
  in_acc: number | null;
  out_lat: number | null;
  out_lng: number | null;
  out_acc: number | null;
  project_id: string | null;
  note: string;
  edited_by: string | null;
};

export type AttSettings = {
  work_start: string; // "08:00:00"
  work_end: string;
  lunch_minutes: number;
  grace_minutes: number;
  work_days: string; // "1,2,3,4,5,6"
};

export const DEFAULT_SETTINGS: AttSettings = {
  work_start: "08:00:00",
  work_end: "17:00:00",
  lunch_minutes: 60,
  grace_minutes: 10,
  work_days: "1,2,3,4,5,6",
};

export const WEEKDAYS = [
  { n: 1, short: "T2", label: "Thứ 2" },
  { n: 2, short: "T3", label: "Thứ 3" },
  { n: 3, short: "T4", label: "Thứ 4" },
  { n: 4, short: "T5", label: "Thứ 5" },
  { n: 5, short: "T6", label: "Thứ 6" },
  { n: 6, short: "T7", label: "Thứ 7" },
  { n: 7, short: "CN", label: "Chủ nhật" },
];

const LUNCH_START = 12 * 60;

export function hm(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}
export function minuteVN(iso: string): number {
  return Math.floor((Date.parse(iso) / 60000 + 420) % 1440);
}
export function timeVN(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = minuteVN(iso);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
export function fmtMinutes(m: number): string {
  if (m < 60) return `${m} phút`;
  return `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ""}`;
}
// 1 = Thứ 2 ... 7 = Chủ nhật
export function weekday(date: string): number {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}
export function isWorkDay(date: string, s: AttSettings): boolean {
  return s.work_days.split(",").map(Number).includes(weekday(date));
}
export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}
export function mapLink(lat: number | null, lng: number | null): string | null {
  return lat == null || lng == null ? null : `https://www.google.com/maps?q=${lat},${lng}`;
}
// Giờ Việt Nam "HH:MM" của ngày "YYYY-MM-DD" → ISO UTC
export function vnToIso(date: string, time: string): string {
  return new Date(`${date}T${time.slice(0, 5)}:00+07:00`).toISOString();
}

export type DayResult = {
  cong: number | null; // null = chưa ra ca
  worked: number; // phút
  late: number; // phút đi muộn (0 nếu trong thời gian cho phép)
  early: number; // phút về sớm
  open: boolean; // đã vào ca, chưa ra ca
};

export function computeDay(a: Attendance | undefined, s: AttSettings): DayResult | null {
  if (!a?.check_in) return null;
  const start = hm(s.work_start), end = hm(s.work_end);
  const std = Math.max(60, end - start - s.lunch_minutes);
  const tin = minuteVN(a.check_in);
  const lateBy = tin - start;
  const late = lateBy > s.grace_minutes ? lateBy : 0;
  if (!a.check_out) return { cong: null, worked: 0, late, early: 0, open: true };
  const tout = tin + Math.max(0, Math.floor((Date.parse(a.check_out) - Date.parse(a.check_in)) / 60000));
  const lunchEnd = LUNCH_START + s.lunch_minutes;
  const overlap = Math.max(0, Math.min(tout, lunchEnd) - Math.max(tin, LUNCH_START));
  const worked = Math.max(0, tout - tin - overlap);
  const earlyBy = end - tout;
  const early = earlyBy > s.grace_minutes ? earlyBy : 0;
  // Đủ 7/8 giờ chuẩn = 1 công; đủ một nửa số đó = 0,5 công
  const cong = worked >= std * 0.875 ? 1 : worked >= std * 0.4375 ? 0.5 : 0;
  return { cong, worked, late, early, open: false };
}

export type MonthSummary = {
  cong: number;
  days: number;
  lateTimes: number;
  lateMinutes: number;
  earlyTimes: number;
  missingOut: number;
  absent: number;
};

export function summarize(rows: Attendance[], days: string[], s: AttSettings, today: string): MonthSummary {
  const by = new Map(rows.map((r) => [r.work_date, r]));
  const out: MonthSummary = { cong: 0, days: 0, lateTimes: 0, lateMinutes: 0, earlyTimes: 0, missingOut: 0, absent: 0 };
  for (const d of days) {
    const r = computeDay(by.get(d), s);
    if (!r) {
      if (d < today && isWorkDay(d, s)) out.absent++;
      continue;
    }
    out.days++;
    if (r.late) { out.lateTimes++; out.lateMinutes += r.late; }
    if (r.early) out.earlyTimes++;
    if (r.cong == null) { if (d < today) out.missingOut++; }
    else out.cong += r.cong;
  }
  return out;
}

export function fmtCong(n: number): string {
  return String(n).replace(".", ",");
}
