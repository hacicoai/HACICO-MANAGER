"use server";

import { getMe } from "@/lib/data";
import { canActOn, canCancel, fmtMoney, itemsTotal, materialCode, MATERIAL_STEPS, STEP, STEP_PERM, type MaterialDetail, type MaterialItem, type MaterialRow } from "@/lib/materials";
import { loadMaterial, materialUser } from "@/lib/materials-data";
import { notifyNow } from "@/lib/notify";
import { permsOf, type Perm } from "@/lib/perms";
import { loadPermGroups } from "@/lib/perms-data";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Role } from "@/lib/types";

// ---------- Vật tư (cần SQL 013) ----------
// Bảng vật tư chỉ mở quyền xem cho người dùng. Mọi lần ghi đi qua đây bằng khóa máy chủ, sau khi đã
// kiểm tra quyền của bước hiện tại. Mỗi thao tác trả luôn phiếu mới để màn hình tự cập nhật.
type Result = { error?: string; data?: MaterialDetail | null };
export type MaterialInput = { title: string; project_id: string | null; needed_date: string | null; note: string; items: Omit<MaterialItem, "price">[] };

const isDate = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

function cleanInput(x: MaterialInput) {
  const items: MaterialItem[] = x.items
    .map((i) => ({ name: i.name.trim(), spec: i.spec.trim(), unit: i.unit.trim(), qty: Number(i.qty), price: null }))
    .filter((i) => i.name);
  const fields = { title: x.title.trim(), project_id: x.project_id || null, needed_date: isDate(x.needed_date) ? x.needed_date : null, note: x.note.trim(), items };
  if (!fields.title) return { error: "Chưa nhập nội dung phiếu." };
  if (!items.length) return { error: "Chưa nhập vật tư nào." };
  if (items.length > 200) return { error: "Một phiếu tối đa 200 dòng vật tư." };
  const bad = items.find((i) => !Number.isFinite(i.qty) || i.qty <= 0);
  if (bad) return { error: `Số lượng của “${bad.name}” chưa đúng.` };
  return { fields };
}

async function writeLog(requestId: string, action: string, note = "") {
  const { me } = await getMe();
  const { error } = await createAdminClient().from("material_logs").insert({ request_id: requestId, user_id: me.id, action, note });
  if (error) console.error("Không ghi được lịch sử vật tư:", error);
}

/** Những người đang làm việc có một quyền (Quản trị luôn có) */
async function peopleWith(perm: Perm): Promise<string[]> {
  const admin = createAdminClient();
  const [{ data }, groups] = await Promise.all([
    admin.from("profiles").select("id, role").eq("active", true).returns<{ id: string; role: Role }[]>(),
    loadPermGroups(admin),
  ]);
  return (data ?? []).filter((p) => permsOf(p, groups ?? []).includes(perm)).map((p) => p.id);
}

// Chờ gửi xong rồi mới trả kết quả (không dùng notify/after): trình duyệt chuyển trang ngay khi lưu xong
// làm after() có lúc không chạy, người duyệt sẽ không biết có phiếu mới.
const tell = (...a: Parameters<typeof notifyNow>) => notifyNow(...a).catch((e) => console.error("Gửi thông báo vật tư lỗi:", e));

/** Báo cho người phải làm bước tiếp theo và cho người đặt */
async function tellNext(m: MaterialRow, note = "") {
  const { me } = await getMe();
  const url = `/materials/${m.id}`;
  const name = `${materialCode(m.no)} ${m.title}`;
  const perm = STEP_PERM[m.step];
  const doers = perm ? await peopleWith(perm) : m.step === STEP.request && m.created_by ? [m.created_by] : [];
  const title = m.step === STEP.request ? "Vật tư bị trả lại, cần sửa" : `Vật tư: ${MATERIAL_STEPS[m.step].wait.toLowerCase()}`;
  await tell(doers, { title, body: note ? `${name}: ${note}` : name, url }, me.id);
  if (m.created_by && !doers.includes(m.created_by)) {
    const t = m.step === STEP.done ? "Vật tư đã hoàn thành" : `Vật tư chuyển sang bước ${MATERIAL_STEPS[m.step].name}`;
    await tell([m.created_by], { title: t, body: name, url }, me.id);
  }
}

/** Dự án phải là dự án người đặt xem được */
async function projectOk(id: string | null) {
  if (!id) return true;
  const { supabase } = await getMe();
  const { data } = await supabase.from("projects").select("id").eq("id", id).maybeSingle();
  return !!data;
}

export async function createMaterial(x: MaterialInput): Promise<{ error?: string; id?: string }> {
  const { me } = await getMe();
  const c = cleanInput(x);
  if (!c.fields) return { error: c.error };
  if (!(await projectOk(c.fields.project_id))) return { error: "Không tìm thấy dự án, hoặc bạn không được xem dự án này." };
  const { data, error } = await createAdminClient()
    .from("material_requests")
    .insert({ ...c.fields, step: STEP.approve, created_by: me.id })
    .select()
    .single<MaterialRow>();
  if (error || !data) {
    console.error("Không tạo được phiếu vật tư:", error);
    return { error: "Chưa lưu được phiếu, thử lại." };
  }
  await writeLog(data.id, "Đặt vật tư");
  await tellNext(data);
  return { id: data.id };
}

type Patch = Partial<Pick<MaterialRow, "title" | "project_id" | "needed_date" | "note" | "items" | "supplier" | "delivery_date" | "step" | "cancelled">>;
type Change = { patch: Patch; action: string; note?: string } | { error: string };

/** Khung chung: đọc phiếu theo quyền xem, tính thay đổi, chỉ ghi nếu phiếu chưa bị ai đổi từ lúc người dùng mở */
async function change(id: string, version: number, make: (m: MaterialRow) => Change | Promise<Change>): Promise<Result> {
  const { supabase } = await getMe();
  const { data: m } = await supabase.from("material_requests").select("*").eq("id", id).maybeSingle<MaterialRow>();
  if (!m) return { error: "Không tìm thấy phiếu vật tư." };
  const stale = { error: "Phiếu vừa được người khác xử lý. Màn hình đã cập nhật, hãy xem lại." };
  if (m.version !== version) return { ...stale, data: await loadMaterial(id) };
  const c = await make(m);
  if ("error" in c) return c;
  const { data: after, error } = await createAdminClient()
    .from("material_requests")
    .update({ ...c.patch, version: version + 1 })
    .eq("id", id)
    .eq("version", version)
    .select()
    .maybeSingle<MaterialRow>();
  if (error) {
    console.error("Không lưu được phiếu vật tư:", error);
    return { error: "Chưa lưu được, thử lại." };
  }
  if (!after) return { ...stale, data: await loadMaterial(id) };
  await writeLog(id, c.action, c.note);
  if (!after.cancelled) await tellNext(after, c.note);
  return { data: await loadMaterial(id) };
}

const DENIED = { error: "Bạn không có quyền xử lý bước này." };

/** Sửa phiếu bị trả lại rồi gửi duyệt lại */
export async function resubmitMaterial(id: string, version: number, x: MaterialInput): Promise<Result> {
  const u = await materialUser();
  return change(id, version, async (m) => {
    if (m.step !== STEP.request || !canActOn(m, u)) return DENIED;
    const c = cleanInput(x);
    if (!c.fields) return { error: c.error };
    if (c.fields.project_id !== m.project_id && !(await projectOk(c.fields.project_id))) return { error: "Không tìm thấy dự án, hoặc bạn không được xem dự án này." };
    return { patch: { ...c.fields, step: STEP.approve }, action: "Sửa và gửi duyệt lại" };
  });
}

/** Duyệt hoặc trả lại, dùng cho cả hai bước phê duyệt */
export async function reviewMaterial(id: string, version: number, ok: boolean, note: string): Promise<Result> {
  const u = await materialUser();
  const why = note.trim();
  return change(id, version, (m) => {
    const price = m.step === STEP.approvePrice;
    if ((m.step !== STEP.approve && !price) || !canActOn(m, u)) return DENIED;
    if (ok) return { patch: { step: m.step + 1 }, action: price ? `Duyệt giá ${fmtMoney(itemsTotal(m.items))}` : "Duyệt đề nghị", note: why };
    if (!why) return { error: "Hãy ghi lý do trả lại." };
    return { patch: { step: m.step - 1 }, action: price ? "Trả lại, yêu cầu lấy giá lại" : "Trả lại phiếu", note: why };
  });
}

/** Nhập giá: prices theo đúng thứ tự dòng vật tư của phiếu */
export async function quoteMaterial(id: string, version: number, q: { supplier: string; prices: number[]; note: string }): Promise<Result> {
  const u = await materialUser();
  return change(id, version, (m) => {
    if (m.step !== STEP.quote || !canActOn(m, u)) return DENIED;
    const supplier = q.supplier.trim();
    if (!supplier) return { error: "Chưa nhập nhà cung cấp." };
    const bad = m.items.find((_, i) => !Number.isSafeInteger(q.prices[i]) || q.prices[i] <= 0);
    if (bad) return { error: `Chưa nhập đơn giá của “${bad.name}”.` };
    const items = m.items.map((x, i) => ({ ...x, price: q.prices[i] }));
    return { patch: { items, supplier, step: STEP.approvePrice }, action: `Báo giá ${fmtMoney(itemsTotal(items))}, nhà cung cấp ${supplier}`, note: q.note.trim() };
  });
}

/** Các bước chỉ cần xác nhận: đã đặt hàng, đã nhận hàng, đủ giấy tờ */
export async function confirmMaterial(id: string, version: number, x: { note: string; delivery_date?: string | null }): Promise<Result> {
  const u = await materialUser();
  const note = x.note.trim();
  return change(id, version, async (m) => {
    if (!canActOn(m, u)) return DENIED;
    if (m.step === STEP.order) {
      const delivery_date = isDate(x.delivery_date ?? null) ? x.delivery_date! : null;
      return { patch: { step: STEP.deliver, delivery_date }, action: "Đã đặt hàng", note };
    }
    if (m.step === STEP.deliver) return { patch: { step: STEP.papers }, action: "Đã nhận hàng", note };
    if (m.step === STEP.papers) {
      const { count } = await createAdminClient().from("material_files").select("id", { count: "exact", head: true }).eq("request_id", id).eq("step", STEP.papers);
      if (!count && !note) return { error: "Hãy đính kèm giấy tờ, hoặc ghi chú số hóa đơn / nơi lưu giấy tờ." };
      return { patch: { step: STEP.done }, action: "Đủ giấy tờ, hoàn thành", note };
    }
    return DENIED;
  });
}

export async function cancelMaterial(id: string, version: number): Promise<Result> {
  const u = await materialUser();
  return change(id, version, (m) => (canCancel(m, u) ? { patch: { cancelled: true }, action: "Hủy phiếu" } : { error: "Bạn không hủy được phiếu này." }));
}

/** Ghi lại tệp trình duyệt vừa tải lên kho */
export async function addMaterialFile(id: string, path: string, name: string): Promise<Result> {
  const { me } = await getMe();
  const m = await loadMaterial(id);
  if (!m?.canAttach) return { error: "Bạn không đính kèm được vào phiếu này." };
  if (!path.startsWith(`vat-tu/${id}/`)) return { error: "Tệp không hợp lệ." };
  const { error } = await createAdminClient().from("material_files").insert({ request_id: id, step: Math.min(m.step, STEP.papers), path, name, uploaded_by: me.id });
  if (error) return { error: "Chưa lưu được tệp: " + name };
  return { data: await loadMaterial(id) };
}
