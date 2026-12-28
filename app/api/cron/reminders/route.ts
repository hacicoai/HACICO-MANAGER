import { NextResponse, type NextRequest } from "next/server";
import { notifyNow as notify } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";
import { assigneesOf, type Task } from "@/lib/types";
import { fmtDate, todayVN } from "@/lib/format";

// Chạy mỗi sáng 7h (giờ VN) qua Vercel Cron: nhắc việc đến hạn ngày mai và việc trễ hạn
export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  const today = todayVN(), tomorrow = todayVN(1);
  const { data: tasks } = await admin
    .from("tasks")
    .select("*")
    .not("status", "in", "(done,failed)")
    .not("due_date", "is", null)
    .lte("due_date", tomorrow);
  let sent = 0;
  for (const t of (tasks ?? []) as Task[]) {
    const who = assigneesOf(t);
    // Đang chờ người giao duyệt hoặc điều chỉnh: nhắc người giao, không nhắc người làm
    if ((t.status === "review" || t.status === "adjust") && t.created_by) {
      await notify([t.created_by], { title: t.status === "review" ? "Việc đang chờ bạn duyệt" : "Phiếu đã điều chỉnh, chờ bạn đồng ý", body: t.title, taskId: t.id });
      sent++;
      continue;
    }
    if (!who.length) continue;
    if (t.due_date === tomorrow) {
      await notify(who, { title: "Ngày mai đến hạn", body: t.title, taskId: t.id });
    } else if (t.due_date === today) {
      await notify(who, { title: "Hôm nay đến hạn", body: t.title, taskId: t.id });
    } else {
      await notify([...who, t.created_by], { title: `Trễ hạn từ ${fmtDate(t.due_date)}`, body: t.title, taskId: t.id });
    }
    sent++;
  }
  return NextResponse.json({ ok: true, sent });
}
