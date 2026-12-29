"use client";
import type { ComponentProps } from "react";

/** Nút gửi biểu mẫu nhưng hỏi lại trước, dùng cho các nút Xóa */
export default function ConfirmButton({ ask, ...props }: ComponentProps<"button"> & { ask: string }) {
  return (
    <button
      {...props}
      onClick={(e) => {
        if (!window.confirm(ask)) e.preventDefault();
      }}
    />
  );
}
