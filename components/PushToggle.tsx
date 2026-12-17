"use client";
import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/app/actions";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function toBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export default function PushToggle() {
  const [state, setState] = useState<"loading" | "unsupported" | "ios-install" | "off" | "on" | "denied">("loading");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !KEY) {
        setState(ios && !standalone ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })();
  }, []);
  async function enable() {
    setMsg("");
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(KEY) });
    const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
    await savePushSubscription(j);
    setState("on");
  }
  async function disable() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
    setState("off");
  }
  const box = (children: React.ReactNode) => <div className="panel acts">{children}</div>;
  switch (state) {
    case "loading":
      return null;
    case "ios-install":
      return box(<span>Trên iPhone: bấm nút <b>Chia sẻ</b> rồi chọn <b>Thêm vào MH chính</b>, mở app từ biểu tượng HACICO, sau đó vào lại trang này để bật thông báo.</span>);
    case "unsupported":
      return box(<span>Trình duyệt này không hỗ trợ thông báo đẩy. Hãy dùng Chrome, Edge hoặc Safari bản mới.</span>);
    case "denied":
      return box(<span>Bạn đã chặn thông báo. Mở cài đặt trình duyệt, cho phép thông báo cho trang này rồi tải lại.</span>);
    case "off":
      return box(<><span style={{ flex: 1 }}>Bật thông báo để nhận cảnh báo khi được giao việc, có trao đổi mới hoặc việc sắp đến hạn.</span><button className="btn" onClick={enable}>Bật thông báo trên thiết bị này</button></>);
    case "on":
      return box(
        <>
          <span style={{ flex: 1 }}>Thiết bị này đang nhận thông báo. {msg}</span>
          <button className="btn ghost sm" onClick={async () => { await sendTestPush(); setMsg("Đã gửi thông báo thử."); }}>Gửi thử</button>
          <button className="btn ghost sm" onClick={disable}>Tắt</button>
        </>
      );
  }
}
