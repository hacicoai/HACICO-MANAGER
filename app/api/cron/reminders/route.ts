import { NextResponse, type NextRequest } from "next/server";
import { notifyNow as notify } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";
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
    .select("id, title, due_date, assignee_id, created_by")
    .neq("status", "done")
    .not("due_date", "is", null)
    .lte("due_date", tomorrow);
  let sent = 0;
  for (const t of tasks ?? []) {
    if (!t.assignee_id) continue;
    if (t.due_date === tomorrow) {
      await notify([t.assignee_id], { title: "Ngày mai đến hạn", body: t.title, taskId: t.id });
    } else if (t.due_date === today) {
      await notify([t.assignee_id], { title: "Hôm nay đến hạn", body: t.title, taskId: t.id });
    } else {
      await notify([t.assignee_id, t.created_by], { title: `Trễ hạn từ ${fmtDate(t.due_date)}`, body: t.title, taskId: t.id });
    }
    sent++;
  }
  return NextResponse.json({ ok: true, sent });
}
