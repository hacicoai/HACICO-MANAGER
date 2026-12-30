"use client";
import { useRouter } from "next/navigation";
import { navStart } from "@/components/NavProgress";

const go = (router: ReturnType<typeof useRouter>, href: string) => {
  navStart();
  router.push(href);
};

/** Ô chọn chuyển trang ngay khi chọn, không cần bấm thêm nút Lọc */
export function NavSelect({ label, value, options }: { label: string; value: string; options: { href: string; value: string; name: string }[] }) {
  const router = useRouter();
  return (
    <select
      className="btn ghost sm navpick"
      aria-label={label}
      value={value}
      onChange={(e) => {
        const o = options.find((x) => x.value === e.target.value);
        if (o) go(router, o.href);
      }}
    >
      {options.map((o) => <option key={o.value} value={o.value}>{o.name}</option>)}
    </select>
  );
}

/** Chọn thẳng một ngày. href: địa chỉ trang, ngày được nối vào cuối */
export function NavDate({ label, value, max, href }: { label: string; value: string; max: string; href: string }) {
  const router = useRouter();
  return (
    <input
      key={value}
      type="date"
      className="btn ghost sm navpick"
      aria-label={label}
      defaultValue={value}
      max={max}
      onChange={(e) => {
        const d = e.target.value;
        // đang gõ dở (VD năm 0002) hoặc ngày chưa tới thì chưa chuyển
        if (/^20\d\d-/.test(d) && d <= max && d !== value) go(router, href + d);
      }}
    />
  );
}
