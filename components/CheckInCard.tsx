"use client";
import { useEffect, useState, useTransition } from "react";
import { checkIn, checkOut } from "@/app/actions";

type Pos = { lat: number; lng: number; acc: number } | null;

function getPos(): Promise<{ pos: Pos; why?: string }> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve({ pos: null, why: "Thiết bị không hỗ trợ định vị." });
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ pos: { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy } }),
      (e) =>
        resolve({
          pos: null,
          why: e.code === e.PERMISSION_DENIED ? "Bạn chưa cho phép app dùng vị trí." : "Không lấy được vị trí.",
        }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  });
}

export default function CheckInCard({
  checkedIn,
  checkedOut,
  inTime,
  outTime,
  projects,
}: {
  checkedIn: boolean;
  checkedOut: boolean;
  inTime: string;
  outTime: string;
  projects: { id: string; name: string }[];
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ err?: boolean; text: string } | null>(null);
  const [project, setProject] = useState("");
  const [now, setNow] = useState("");

  useEffect(() => {
    const tick = () =>
      setNow(new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const run = (kind: "in" | "out") =>
    start(async () => {
      setMsg({ text: "Đang lấy vị trí…" });
      const { pos, why } = await getPos();
      const r = kind === "in" ? await checkIn(pos, project || null) : await checkOut(pos);
      if (!r.ok) return setMsg({ err: true, text: r.error ?? "Có lỗi, thử lại." });
      setMsg({
        text: (kind === "in" ? "Đã vào ca." : "Đã ra ca.") + (pos ? " Đã ghi vị trí." : ` Không ghi được vị trí: ${why} Quản lý sẽ thấy lần chấm này không có vị trí.`),
        err: !pos,
      });
    });

  return (
    <div className="clock">
      <div className="clock-now" suppressHydrationWarning>{now || "\u00a0"}</div>
      <div className="clock-times">
        <span>Vào ca: <b>{inTime || "--:--"}</b></span>
        <span>Ra ca: <b>{outTime || "--:--"}</b></span>
      </div>
      {!checkedIn && projects.length > 0 && (
        <select className="inp" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Nơi làm việc hôm nay">
          <option value="">Làm ở văn phòng / không theo công trình</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      )}
      {!checkedIn && (
        <button className="btn big-btn" disabled={pending} onClick={() => run("in")}>
          {pending ? "Đang chấm…" : "Vào ca"}
        </button>
      )}
      {checkedIn && !checkedOut && (
        <button className="btn danger big-btn" disabled={pending} onClick={() => run("out")}>
          {pending ? "Đang chấm…" : "Ra ca"}
        </button>
      )}
      {checkedIn && checkedOut && <p className="meta" style={{ justifyContent: "center" }}>Hôm nay bạn đã chấm công xong.</p>}
      {msg && <p className={msg.err ? "msg err" : "msg"} role="status">{msg.text}</p>}
    </div>
  );
}
