"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const START = "hacico:chuyen-trang";
/** Gọi ngay trước router.push để hiện vạch đang tải */
export const navStart = () => window.dispatchEvent(new Event(START));

/**
 * Vạch chạy trên cùng trong lúc chờ trang mới. Dùng thay cho loading.tsx: có loading.tsx thì với Next 15.5
 * nhiều lần bấm liên kết (nhất là khi chỉ đổi phần ?… của địa chỉ) dữ liệu về rồi mà màn hình không đổi.
 * Bọc trang bằng <Suspense> cũng bị như vậy, nên đừng thêm lại khi chưa thử bấm liên kết nhiều lần trên bản build.
 */
export default function NavProgress() {
  const at = `${usePathname()}?${useSearchParams()}`;
  const [from, setFrom] = useState<string | null>(null); // địa chỉ lúc bấm; đổi địa chỉ là đã tới nơi
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const start = () => {
      setFrom(at);
      clearTimeout(t);
      t = setTimeout(() => setFrom(null), 15000);
    };
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a");
      if (!a?.href || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute("download")) return;
      const u = new URL(a.href);
      // cùng trang (chỉ khác #…) hoặc tải tệp thì không chuyển trang
      if (u.origin !== location.origin || u.pathname + u.search === location.pathname + location.search || u.pathname.endsWith("/export")) return;
      start();
    };
    document.addEventListener("click", click);
    window.addEventListener(START, start);
    return () => {
      clearTimeout(t);
      document.removeEventListener("click", click);
      window.removeEventListener(START, start);
    };
  }, [at]);
  return from === at ? <div className="navbar-load" role="status" aria-label="Đang tải trang" /> : null;
}
