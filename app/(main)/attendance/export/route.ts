import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAttSettings, loadAttendance, monthParam } from "@/lib/attendance-data";
import { computeDay, isWorkDay, monthDays, summarize, timeVN, WEEKDAYS, weekday } from "@/lib/attendance";
import { todayVN } from "@/lib/format";
import type { Department, Profile, Project } from "@/lib/types";

export const runtime = "nodejs";

// Tải bảng công tháng thành file Excel: trang "Bảng công" (mỗi người một dòng) và trang "Chi tiết" (mỗi lần chấm một dòng)
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Chưa đăng nhập", { status: 401 });
  const { data: me } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle<Profile>();
  if (!me?.active || me.role === "staff") return new NextResponse("Không có quyền", { status: 403 });

  const today = todayVN();
  const month = monthParam(req.nextUrl.searchParams.get("m") ?? undefined, today.slice(0, 7));
  const days = monthDays(month);
  const [s, rows, ppl, dps, prj] = await Promise.all([
    getAttSettings(supabase),
    loadAttendance(supabase, days[0], days[days.length - 1]),
    supabase.from("profiles").select("*").order("full_name"),
    supabase.from("departments").select("*"),
    supabase.from("projects").select("id, name"),
  ]);
  const allPeople = (ppl.data ?? []) as Profile[];
  const people = allPeople.filter((p) => p.active || rows.some((r) => r.user_id === p.id));
  const deps = (dps.data ?? []) as Department[];
  const projects = (prj.data ?? []) as Pick<Project, "id" | "name">[];
  const [y, m] = month.split("-");

  const wb = new ExcelJS.Workbook();
  wb.creator = "HACICO";
  const ws = wb.addWorksheet("Bảng công", { views: [{ state: "frozen", xSplit: 2, ySplit: 2 }] });
  const totals = ["Tổng công", "Lần muộn", "Phút muộn", "Lần về sớm", "Quên ra ca", "Ngày nghỉ"];
  ws.addRow([`BẢNG CHẤM CÔNG THÁNG ${m}/${y}`]).font = { bold: true, size: 14 };
  const head = ws.addRow(["Họ tên", "Phòng ban", ...days.map((d) => `${d.slice(8)}\n${WEEKDAYS[weekday(d) - 1].short}`), ...totals]);
  head.font = { bold: true };
  head.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  head.height = 30;
  ws.getColumn(1).width = 24;
  ws.getColumn(2).width = 22;
  days.forEach((d, i) => {
    ws.getColumn(3 + i).width = 5;
    if (!isWorkDay(d, s)) head.getCell(3 + i).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E5E5" } };
  });
  totals.forEach((_, i) => (ws.getColumn(3 + days.length + i).width = 11));

  for (const p of people) {
    const mine = rows.filter((r) => r.user_id === p.id);
    const by = new Map(mine.map((r) => [r.work_date, r]));
    const sum = summarize(mine, days, s, today);
    const cells = days.map((d) => {
      const r = computeDay(by.get(d), s);
      if (!r) return d < today && isWorkDay(d, s) ? "x" : "";
      if (r.cong == null) return d < today ? "?" : "";
      return r.cong;
    });
    const row = ws.addRow([p.full_name, deps.find((d) => d.id === p.department_id)?.name ?? "", ...cells, sum.cong, sum.lateTimes, sum.lateMinutes, sum.earlyTimes, sum.missingOut, sum.absent]);
    days.forEach((d, i) => {
      const c = row.getCell(3 + i);
      c.alignment = { horizontal: "center" };
      if (!isWorkDay(d, s)) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F0F0" } };
      if (c.value === "x" || c.value === "?") c.font = { color: { argb: "FFE5533D" }, bold: true };
      const r = computeDay(by.get(d), s);
      if (r?.late) c.note = `Đi muộn ${r.late} phút`;
    });
    row.getCell(3 + days.length).font = { bold: true };
  }
  ws.addRow([]);
  ws.addRow(["Ký hiệu: 1 = đủ công, 0.5 = nửa công, x = nghỉ, ? = quên ra ca. Ô có ghi chú = đi muộn."]);
  ws.addRow([`Giờ làm ${s.work_start.slice(0, 5)}–${s.work_end.slice(0, 5)}, nghỉ trưa ${s.lunch_minutes} phút, cho phép muộn ${s.grace_minutes} phút.`]);

  const det = wb.addWorksheet("Chi tiết", { views: [{ state: "frozen", ySplit: 1 }] });
  det.columns = [
    { header: "Ngày", key: "d", width: 12 },
    { header: "Họ tên", key: "n", width: 24 },
    { header: "Giờ vào", key: "i", width: 9 },
    { header: "Giờ ra", key: "o", width: 9 },
    { header: "Công", key: "c", width: 7 },
    { header: "Muộn (phút)", key: "l", width: 11 },
    { header: "Về sớm (phút)", key: "e", width: 12 },
    { header: "Nơi làm", key: "p", width: 28 },
    { header: "Vị trí vào", key: "vi", width: 24 },
    { header: "Vị trí ra", key: "vo", width: 24 },
    { header: "Ghi chú", key: "note", width: 30 },
  ];
  det.getRow(1).font = { bold: true };
  const loc = (lat: number | null, lng: number | null) =>
    lat == null || lng == null ? "" : { text: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, hyperlink: `https://www.google.com/maps?q=${lat},${lng}` };
  for (const a of rows) {
    const r = computeDay(a, s);
    det.addRow({
      d: `${a.work_date.slice(8)}/${a.work_date.slice(5, 7)}/${a.work_date.slice(0, 4)}`,
      n: allPeople.find((p) => p.id === a.user_id)?.full_name ?? "",
      i: timeVN(a.check_in),
      o: timeVN(a.check_out),
      c: r?.cong ?? "",
      l: r?.late || "",
      e: r?.early || "",
      p: projects.find((x) => x.id === a.project_id)?.name ?? "Văn phòng",
      vi: loc(a.in_lat, a.in_lng),
      vo: loc(a.out_lat, a.out_lng),
      note: [a.note, a.edited_by ? "quản lý đã sửa" : ""].filter(Boolean).join(" · "),
    });
  }

  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="bang-cong-${month}.xlsx"`,
    },
  });
}
