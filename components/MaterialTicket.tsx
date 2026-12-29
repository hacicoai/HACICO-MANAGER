"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { addMaterialFile, addMaterialLink, assignMaterial, cancelMaterial, confirmMaterial, quoteMaterial, reviewMaterial } from "@/app/material-actions";
import AssigneePicker from "@/components/AssigneePicker";
import Dialog from "@/components/Dialog";
import MaterialAttach, { MaterialFileRow } from "@/components/MaterialAttach";
import MaterialForm from "@/components/MaterialForm";
import MaterialSteps from "@/components/MaterialSteps";
import MaterialStepView from "@/components/MaterialStepView";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { doersNow, finalPrice, FLOW, flowIndex, fmtMoney, fmtNum, isFileOnly, itemsTotal, materialCode, parsePrice, STEP, type MaterialDetail } from "@/lib/materials";
import type { Profile } from "@/lib/types";
import { uploadMaterialFile } from "@/lib/material-upload";

type Result = { error?: string; data?: MaterialDetail | null };

// Câu hỏi và nút của từng bước
const TODO: Record<number, { title: string; hint: string; button: string; note: string }> = {
  [STEP.approve]: { title: "Phê duyệt đề nghị", hint: "Xem danh sách vật tư rồi duyệt để chuyển sang lấy giá.", button: "Duyệt", note: "Ghi chú, hoặc lý do nếu trả lại" },
  [STEP.quote]: { title: "Lấy giá", hint: "Nhập nhà cung cấp và đơn giá từng loại. Có báo giá thì đính kèm tệp hoặc link ở dưới.", button: "Gửi duyệt giá", note: "Ghi chú: đã gồm VAT chưa, thời hạn báo giá…" },
  [STEP.approvePrice]: { title: "Trưởng phòng duyệt giá", hint: "Duyệt thì chuyển Quản trị duyệt lần cuối, trả lại thì lấy giá lại.", button: "Duyệt giá", note: "Ghi chú, hoặc lý do nếu trả lại" },
  [STEP.order]: { title: "Đặt hàng", hint: "Đặt hàng với nhà cung cấp xong thì xác nhận ở đây.", button: "Đã đặt hàng", note: "Ghi chú: số đơn hàng, tiền cọc…" },
  [STEP.deliver]: { title: "Giao hàng", hint: "Kiểm đủ số lượng, đúng quy cách rồi xác nhận.", button: "Đã nhận đủ hàng", note: "Ghi chú khi nhận hàng" },
  [STEP.papers]: { title: "Giấy tờ", hint: "Đính kèm hóa đơn, phiếu giao hàng, chứng chỉ… ở dưới, hoặc ghi nơi lưu giấy tờ.", button: "Đủ giấy tờ, hoàn thành", note: "Số hóa đơn, nơi lưu giấy tờ" },
};

const FINAL = { title: "Quản trị duyệt giá", hint: "Trưởng phòng đã duyệt. Duyệt thì chuyển sang đặt hàng, trả lại thì lấy giá lại.", button: "Duyệt giá lần cuối", note: "Ghi chú, hoặc lý do nếu trả lại" };

export default function MaterialTicket({ initial, people, canViewSteps, projects }: { initial: MaterialDetail; people: Profile[]; canViewSteps: boolean; projects: { id: string; name: string }[] }) {
  const [m, setM] = useState(initial);
  const [note, setNote] = useState("");
  const [supplier, setSupplier] = useState(initial.supplier);
  const [prices, setPrices] = useState(initial.items.map((i) => (i.price ? fmtNum(i.price) : "")));
  const [date, setDate] = useState("");
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState(""); // đang tải tệp hoặc lưu link
  const [link, setLink] = useState("");
  const [fileErr, setFileErr] = useState("");
  const [err, setErr] = useState("");

  const [view, setView] = useState<number | null>(null); // bước đang bấm xem trên thanh quy trình
  const [pick, setPick] = useState<string[] | null>(null); // khác null: đang mở hộp giao việc

  // Phiếu mới từ máy chủ: đổi bước thì xóa các ô của bước cũ, chỉ giao người thì giữ các ô đang nhập
  const stateOf = (x: MaterialDetail) => JSON.stringify([x.step, x.price_checked, x.items]);
  const take = (r: Result) => {
    setErr(r.error ?? "");
    if (!r.data) return;
    if (stateOf(r.data) !== stateOf(m)) {
      setNote("");
      setDate("");
      setView(null);
      setSupplier(r.data.supplier);
      setPrices(r.data.items.map((i) => (i.price ? fmtNum(i.price) : "")));
    }
    setM(r.data);
  };
  const run = async (call: () => Promise<Result>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setErr("");
    // Link đã dán mà quên bấm "Thêm link" thì lưu luôn, không để mất
    if (!(await saveLink())) {
      running.current = false;
      return setBusy(false);
    }
    take(await call().catch(() => ({ error: "Mất kết nối. Hãy tải lại trang để xem phiếu đã được lưu chưa." })));
    running.current = false;
    setBusy(false);
  };
  const quoting = m.canAct && m.step === STEP.quote;
  const review = m.step === STEP.approve || m.step === STEP.approvePrice;
  const next = () => {
    if (review) return run(() => reviewMaterial(m.id, m.version, true, note));
    if (!quoting) return run(() => confirmMaterial(m.id, m.version, { note, delivery_date: date || null }));
    const nums = prices.map(parsePrice);
    const bad = nums.indexOf(null);
    if (!supplier.trim()) return setErr("Chưa nhập nhà cung cấp.");
    if (bad >= 0) return setErr(`Chưa nhập đơn giá của “${m.items[bad].name}”.`);
    return run(() => quoteMaterial(m.id, m.version, { supplier, prices: nums as number[], note }));
  };
  const back = () => (note.trim() ? run(() => reviewMaterial(m.id, m.version, false, note)) : setErr("Hãy ghi lý do trả lại vào ô ghi chú."));
  const cancel = () => window.confirm(`Hủy phiếu ${materialCode(m.no)}? Phiếu đã hủy không mở lại được.`) && run(() => cancelMaterial(m.id, m.version));

  // Bước này chưa giao ai thì gợi ý người đã làm bước trước
  const openAssign = () => {
    const last = Object.keys(m.doers ?? {}).map(Number).filter((s) => s < m.step && m.doers![s].length).sort((a, b) => b - a)[0];
    const from = doersNow(m).length ? doersNow(m) : last !== undefined ? m.doers![last] : [];
    setPick(from.filter((id) => people.some((p) => p.id === id)));
  };
  const assign = async (ids: string[]) => {
    await run(() => assignMaterial(m.id, m.version, ids));
    setPick(null);
  };

  const setFiles = (files: MaterialDetail["files"]) => setM((cur) => ({ ...cur, files })); // chỉ đổi tệp, giữ nguyên các ô đang nhập
  /** Lưu link đang gõ. Trả về false nếu chưa lưu được. */
  const saveLink = async () => {
    if (!link.trim()) return true;
    setUpload("Đang lưu link…");
    const r: Result = await addMaterialLink(m.id, link).catch(() => ({ error: "Mất kết nối, chưa lưu được link." }));
    setUpload("");
    setFileErr(r.error ?? "");
    if (r.data) setFiles(r.data.files);
    if (!r.error) setLink("");
    return !r.error;
  };
  const attach = async (files: File[]) => {
    const failed: string[] = [];
    setFileErr("");
    for (const [i, f] of files.entries()) {
      setUpload(`Đang tải ${i + 1}/${files.length}…`);
      const up = await uploadMaterialFile(m.id, f);
      const r: Result = up.error !== undefined ? { error: up.error } : await addMaterialFile(m.id, up.path, f.name).catch(() => ({ error: "mất kết nối" }));
      if (r.error) failed.push(`${f.name} (${r.error})`);
      else if (r.data) setFiles(r.data.files);
    }
    setUpload("");
    if (failed.length) setFileErr("Không tải lên được: " + failed.join(", "));
  };

  const priced = quoting || m.items.some((i) => i.price);
  const total = quoting ? itemsTotal(m.items.map((i, k) => ({ ...i, price: parsePrice(prices[k] ?? "") }))) : itemsTotal(m.items);
  const fileOnly = isFileOnly(m.items);
  const todo = finalPrice(m) ? FINAL : TODO[m.step];
  // Đang làm một bước thì chỗ đính kèm nằm ngay trong khung của bước đó, còn lại nằm ở mục Tệp đính kèm
  const attachInStep = m.canAct && !!todo && !review && m.canAttach;
  const attacher = <MaterialAttach link={link} setLink={setLink} status={upload} error={fileErr} disabled={busy || !!upload} onFiles={attach} onLink={saveLink} />;
  const rows: [string, React.ReactNode][] = [
    ["Dự án", m.project_id ? <Link href={`/materials?project=${m.project_id}`}>{m.project}</Link> : "Mua chung, không theo dự án"],
    ["Người đặt", `${m.requester}, ${fmtDateTime(m.created_at)}`],
    ["Ngày cần", fmtDate(m.needed_date) || "—"],
    ...(m.doerNames.length ? [["Người làm bước này", m.doerNames.join(", ")] as [string, string]] : []),
    ...(m.supplier ? [["Nhà cung cấp", m.supplier] as [string, string]] : []),
    ...(m.delivery_date ? [["Dự kiến giao", fmtDate(m.delivery_date)] as [string, string]] : []),
    ...(m.note ? [["Ghi chú", <span key="n" style={{ whiteSpace: "pre-wrap" }}>{m.note}</span>] as [string, React.ReactNode]] : []),
  ];
  return (
    <>
      <div className="head">
        <h1>{materialCode(m.no)} · {m.title}</h1>
        <div className="acts">
          <Link href={m.project_id ? `/materials?project=${m.project_id}` : "/materials"} className="btn ghost sm">← Danh sách</Link>
          {m.canCancel && <button type="button" className="btn ghost sm" style={{ color: "var(--red)" }} disabled={busy} onClick={cancel}>Hủy phiếu</button>}
        </div>
      </div>
      <MaterialSteps at={flowIndex(m)} cancelled={m.cancelled} picked={view} onPick={canViewSteps ? (i) => setView((v) => (v === i ? null : i)) : undefined} />
      {view !== null && <MaterialStepView m={m} at={view} onClose={() => setView(null)} />}
      {m.cancelled ? <p className="msg">Phiếu đã hủy.</p> : !m.canAct && <p className="msg">{m.step === STEP.done ? "✓ Phiếu đã hoàn thành." : `${FLOW[flowIndex(m)].wait}${m.doerNames.length ? `, đã giao ${m.doerNames.join(", ")}` : ""}.`}</p>}
      {err && <p className="msg err" role="alert">{err}</p>}
      {m.canAct && m.step === STEP.request && (
        <>
          <p className="msg">Phiếu bị trả lại: {m.logs.findLast((l) => l.action === "Trả lại phiếu")?.note}. Sửa rồi gửi duyệt lại.</p>
          <MaterialForm m={m} projects={projects} onSaved={take} />
        </>
      )}
      <div className="grid2">
        <div>
          <div className="panel">
            <h2>Tệp đính kèm</h2>
            {m.files.map((f) => <MaterialFileRow key={f.id} f={f} tag />)}
            {!m.files.length && <p className="meta">Chưa có tệp nào.</p>}
            {m.canAttach && !attachInStep && attacher}
          </div>
          {(!fileOnly || priced) && (
          <div className="panel">
            <h2>{fileOnly ? "Giá theo tệp đính kèm" : "Danh sách vật tư"}</h2>
            <table className="stack mitems">
              <thead><tr><th>Vật tư</th><th>Quy cách</th><th className="num">Số lượng</th>{priced && <><th className="num">Đơn giá (đ)</th><th className="num">Thành tiền (đ)</th></>}</tr></thead>
              <tbody>
                {m.items.map((it, i) => {
                  const price = quoting ? parsePrice(prices[i] ?? "") : it.price;
                  return (
                    <tr key={i}>
                      <td data-l="Vật tư"><b>{it.name}</b></td>
                      <td data-l="Quy cách">{it.spec || "—"}</td>
                      <td data-l="Số lượng" className="num">{fmtNum(it.qty)} {it.unit}</td>
                      {priced && (
                        <>
                          <td data-l="Đơn giá" className="num">
                            {quoting ? (
                              <input className="inp num" inputMode="numeric" aria-label={`Đơn giá ${it.name}`} value={prices[i] ?? ""} onChange={(e) => { const v = parsePrice(e.target.value); setPrices((P) => P.map((x, k) => (k === i ? (v ? fmtNum(v) : "") : x))); }} />
                            ) : price ? fmtNum(price) : "—"}
                          </td>
                          <td data-l="Thành tiền" className="num">{price ? fmtNum(Math.round(it.qty * price)) : "—"}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {priced && <p className="mtotal">Tổng cộng <b>{fmtMoney(total)}</b></p>}
          </div>
          )}
          {m.canAct && todo && (
            <div className={`panel${m.mine ? " mtodo" : ""}`}>
              <h2>{todo.title}</h2>
              <p className="meta">{quoting && fileOnly ? "Nhập nhà cung cấp và tổng tiền của cả lô vào ô Đơn giá ở trên, đính kèm tệp hoặc link báo giá ở dưới." : todo.hint}</p>
              {m.canAssign && (
                <div className="massign">
                  <span>{m.doerNames.length ? <>Đã giao: <b>{m.doerNames.join(", ")}</b></> : "Chưa giao cho ai"}</span>
                  <button type="button" className="btn lime sm" disabled={busy} onClick={openAssign}>{m.doerNames.length ? "Đổi người làm" : "Giao cho người khác"}</button>
                </div>
              )}
              {!m.mine && <p className="msg">{m.doerNames.length ? "Bước này đã giao cho người khác" : "Bước này đang chờ người khác làm"}, bạn vẫn có thể làm thay ở dưới.</p>}
              <div className="f mact">
                {quoting && <label className="lbl">Nhà cung cấp *<input className="inp" value={supplier} onChange={(e) => setSupplier(e.target.value)} /></label>}
                {m.step === STEP.order && <label className="lbl">Ngày dự kiến giao<input className="inp" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>}
                <label className="lbl">Ghi chú<textarea className="inp" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={todo.note} /></label>
                {attachInStep && (
                  <div>
                    <span className="lbl">{quoting ? "Báo giá đính kèm (tệp hoặc link)" : "Đính kèm (tệp hoặc link)"}</span>
                    {m.files.filter((f) => f.step === m.step).map((f) => <MaterialFileRow key={f.id} f={f} />)}
                    {attacher}
                  </div>
                )}
              </div>
              <div className="acts" style={{ marginTop: 12 }}>
                <button type="button" className="btn" disabled={busy || !!upload} onClick={next}>{busy ? "Đang lưu…" : todo.button}</button>
                {review && <button type="button" className="btn ghost" style={{ color: "var(--red)" }} disabled={busy} onClick={back}>Trả lại</button>}
              </div>
            </div>
          )}
        </div>
        <div>
          <div className="panel">
            <h2>Thông tin</h2>
            <table><tbody>{rows.map(([k, v]) => <tr key={k}><th style={{ width: "8em" }}>{k}</th><td>{v}</td></tr>)}</tbody></table>
          </div>
          <div className="panel comments">
            <h2>Lịch sử</h2>
            {m.logs.map((l) => (
              <div key={l.id} className="comment">
                <b>{l.action}</b>
                <div className="meta">{l.who} · {fmtDateTime(l.created_at)}</div>
                {l.note && <p style={{ whiteSpace: "pre-wrap" }}>{l.note}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
      {pick && (
        <Dialog title={`Giao người làm: ${FLOW[flowIndex(m)].name}`} onClose={() => setPick(null)}>
          <AssigneePicker people={people} value={pick} onChange={setPick} label="Người làm" none="chưa chọn" />
          <p className="meta">Người được giao sẽ nhận thông báo, xem được phiếu này và làm được bước {FLOW[flowIndex(m)].name}, kể cả nhân viên.</p>
          <div className="acts">
            <button type="button" className="btn" disabled={busy || !pick.length} onClick={() => assign(pick)}>{busy ? "Đang lưu…" : "Giao việc"}</button>
            {doersNow(m).length > 0 && <button type="button" className="btn ghost" disabled={busy} onClick={() => assign([])}>Bỏ giao</button>}
          </div>
        </Dialog>
      )}
    </>
  );
}
