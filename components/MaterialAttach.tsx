"use client";
import { MATERIAL_ACCEPT } from "@/lib/material-upload";
import { fmtDateTime } from "@/lib/format";
import { MATERIAL_STEPS, type MaterialDetail } from "@/lib/materials";

/** Một tệp hoặc link đã đính kèm. tag: hiện tên bước đã đính kèm */
export function MaterialFileRow({ f, tag }: { f: MaterialDetail["files"][number]; tag?: boolean }) {
  return (
    <div className="mfile">
      <a href={f.url ?? undefined} target="_blank" rel="noreferrer">{f.link && "🔗 "}{f.name}</a>
      <span className="meta">{fmtDateTime(f.created_at)} {tag && <span className="tag">{MATERIAL_STEPS[f.step].name}</span>}</span>
    </div>
  );
}

/** Chọn tệp để tải lên, hoặc dán link */
export default function MaterialAttach({ link, setLink, status, error, disabled, onFiles, onLink }: {
  link: string;
  setLink: (v: string) => void;
  status: string;
  error: string;
  disabled: boolean;
  onFiles: (files: File[]) => void;
  onLink: () => void;
}) {
  return (
    <div className="mattach">
      <label className="btn lime sm" aria-disabled={disabled}>
        + Chọn tệp hoặc ảnh
        <input type="file" multiple accept={MATERIAL_ACCEPT} disabled={disabled} hidden onChange={(e) => { const L = Array.from(e.target.files ?? []); e.target.value = ""; if (L.length) onFiles(L); }} />
      </label>
      <div className="mlink">
        <input className="inp" type="url" inputMode="url" aria-label="Link đính kèm" placeholder="Hoặc dán link vào đây" value={link} disabled={disabled} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onLink(); } }} />
        <button type="button" className="btn ghost sm" disabled={disabled || !link.trim()} onClick={onLink}>Thêm link</button>
      </div>
      {status && <p className="meta" role="status">{status}</p>}
      {error && <p className="late" role="alert">{error}</p>}
    </div>
  );
}
