"use client";
import { useState } from "react";
import { addTaskFile } from "@/app/actions";
import { createClient } from "@/lib/supabase/client";

export default function FileUpload({ taskId }: { taskId: string }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const supabase = createClient();
    setErr("");
    for (const [i, f] of files.entries()) {
      setBusy(`Đang tải ${i + 1}/${files.length}…`);
      const safe = f.name.normalize("NFD").replace(/[^\w.\-]+/g, "_");
      const path = `${taskId}/${Date.now()}-${safe}`;
      const { error } = await supabase.storage.from("task-files").upload(path, f);
      if (error) {
        setErr("Không tải lên được: " + f.name);
        continue;
      }
      await addTaskFile(taskId, path, f.name);
    }
    setBusy("");
  }
  return (
    <div className="acts">
      <label className="btn ghost sm" style={{ cursor: "pointer" }}>
        + Ảnh hiện trường / tài liệu
        <input type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.dwg" onChange={onChange} hidden />
      </label>
      {busy && <span className="meta">{busy}</span>}
      {err && <span className="late">{err}</span>}
    </div>
  );
}
