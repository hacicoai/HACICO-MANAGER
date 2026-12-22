import "server-only";
import { after } from "next/server";
import webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

let configured = false;
function setup() {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", pub, priv);
  configured = true;
  return true;
}

/**
 * Lưu thông báo trong app và gửi thông báo đẩy tới điện thoại / máy tính.
 * Chạy sau khi đã trả kết quả cho người bấm (after), nên người bấm không phải chờ gửi thông báo.
 */
export async function notify(
  userIds: (string | null | undefined)[],
  n: { title: string; body?: string; taskId?: string | null; url?: string },
  exceptUserId?: string
) {
  after(() => notifyNow(userIds, n, exceptUserId).catch((e) => console.error("Gửi thông báo lỗi:", e)));
}

export async function notifyNow(
  userIds: (string | null | undefined)[],
  n: { title: string; body?: string; taskId?: string | null; url?: string },
  exceptUserId?: string
) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x && x !== exceptUserId))];
  if (!ids.length) return;
  const admin = createAdminClient();
  const rows = ids.map((user_id) => ({ user_id, task_id: n.taskId ?? null, title: n.title, body: n.body ?? "" }));
  const { error } = await admin.from("notifications").insert(n.url ? rows.map((r) => ({ ...r, url: n.url })) : rows);
  // chưa chạy SQL 011 thì chưa có cột url: vẫn lưu thông báo như cũ
  if (error && n.url) await admin.from("notifications").insert(rows);
  if (!setup()) return;
  const { data: subs } = await admin.from("push_subscriptions").select("*").in("user_id", ids);
  const payload = JSON.stringify({
    title: n.title,
    body: n.body ?? "",
    url: n.url ?? (n.taskId ? `/tasks/${n.taskId}` : "/notifications"),
  });
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
      } catch (err: unknown) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
      }
    })
  );
}
