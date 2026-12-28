// Ngày theo giờ Việt Nam (YYYY-MM-DD)
export function dayVN(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);
}
export function todayVN(offsetDays = 0): string {
  return dayVN(new Date(Date.now() + offsetDays * 86400000));
}
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
export function fmtShort(iso: string | null | undefined): string {
  if (!iso) return "";
  const [, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}`;
}
export function fmtDateTime(iso: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value])
  );
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
}
export function isLate(t: { status: string; due_date: string | null }): boolean {
  return t.status !== "done" && t.status !== "failed" && !!t.due_date && t.due_date < todayVN();
}
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();
}

// % hoàn thành theo quy trình: đang ở bước thứ k trên n bước thì được k/n.
export function stagePct(total: number, idx: number) {
  return total && idx >= 0 ? Math.round(((idx + 1) / total) * 100) : 0;
}

// Bỏ dấu tiếng Việt và viết thường, để tìm "song hong" vẫn ra "Sông Hồng".
export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
