"use server";

import { getMe } from "@/lib/data";
import { canActOn, canAssign, canCancel, doersNow, FILE_ITEM, finalPrice, FLOW, flowIndex, fmtMoney, itemsTotal, materialCode, parseLink, permOf, STEP, type MaterialDetail, type MaterialItem, type MaterialRow } from "@/lib/materials";
import { loadMaterial, materialUser, visibleRow } from "@/lib/materials-data";
import { notifyNow } from "@/lib/notify";
import { permsOf, type Perm } from "@/lib/perms";
import { loadPermGroups } from "@/lib/perms-data";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Role } from "@/lib/types";

// ---------- Vật tư (cần SQL 013) ----------
// Bảng vật tư chỉ mở quyền xem cho người dùng. Mọi lần ghi đi qua đây bằng khóa máy chủ, sau khi đã
// kiểm tra quyền của bước hiện tại. Mỗi thao tác trả luôn phiếu mới để màn hình tự cập nhật.
type Result = { error?: string; data?: MaterialDetail | null };
/** Tệp trình duyệt đã tải lên kho trước khi gửi phiếu */
type NewFile = { path: string; name: string };
export type MaterialInput = { title: string; project_id: string | null; needed_date: string | null; note: string; items: Omit<MaterialItem, "price">[]; files: NewFile[] };

const isDate = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** hasFiles: phiếu đã có sẵn tệp từ trước. Có tệp thì không bắt buộc nhập từng dòng vật tư. */
function cleanInput(x: MaterialInput, hasFiles = false) {
  const items: MaterialItem[] = x.items
    .map((i) => ({ name: i.name.trim(), spec: i.spec.trim(), unit: i.unit.trim(), qty: Number(i.qty), price: null }))
    .filter((i) => i.name);
  const fields = { title: x.title.trim(), project_id: x.project_id || null, needed_date: isDate(x.needed_date) ? x.needed_date : null, note: x.note.trim(), items };
  if (!fields.title) return { error: "Chưa nhập nội dung phiếu." };
  if (x.files.length > 30) return { error: "Mỗi lần gửi tối đa 30 tệp." };
  if (x.files.some((f) => !f.name || !f.path.startsWith("vat-tu/moi/"))) return { error: "Tệp không hợp lệ." };
  if (!items.length) {
    if (!x.files.length && !hasFiles) return { error: "Hãy đính kèm tệp hoặc nhập ít nhất một loại vật tư." };
    items.push({ ...FILE_ITEM });
  }
  if (items.length > 200) return { error: "Một phiếu tối đa 200 dòng vật tư." };
  const bad = items.find((i) => !Number.isFinite(i.qty) || i.qty <= 0);
  if (bad) return { error: `Số lượng của “${bad.name}” chưa đúng.` };
  return { fields };
}

async function saveFiles(requestId: string, files: NewFile[]): Promise<boolean> {
  if (!files.length) return true;
  const { me } = await getMe();
  const { error } = await createAdminClient()
    .from("material_files")
    .insert(files.map((f) => ({ request_id: requestId, step: STEP.request, path: f.path, name: f.name, uploaded_by: me.id })));
  if (error) console.error("Không lưu được tệp vật tư:", error);
  return !error;
}

/** step: vị trí trong FLOW của bước vừa làm */
async function writeLog(requestId: string, step: number, action: string, note = "") {
  const { me } = await getMe();
  const row = { request_id: requestId, user_id: me.id, action, note };
  const admin = createAdminClient();
  let { error } = await admin.from("material_logs").insert({ ...row, step });
  // chưa chạy SQL 015 thì chưa có cột step: vẫn giữ lịch sử như cũ, SQL 015 sẽ tự xếp bước
  if (error?.code === "PGRST204") ({ error } = await admin.from("material_logs").insert(row));
  if (error) console.error("Không ghi được lịch sử vật tư:", error);
}

/** Những người cần báo để làm một bước: người được giao đích danh, rồi tới người có quyền; không có ai khác thì báo Quản trị làm thay */
async function doersOf(perm: Perm, exceptId: string, assigned: string[]): Promise<string[]> {
  const admin = createAdminClient();
  const [{ data }, groups] = await Promise.all([
    admin.from("profiles").select("id, role").eq("active", true).returns<{ id: string; role: Role }[]>(),
    loadPermGroups(admin),
  ]);
  const named = (data ?? []).filter((p) => assigned.includes(p.id));
  if (named.length) return named.map((p) => p.id);
  const all = (data ?? []).filter((p) => p.id !== exceptId && permsOf(p, groups ?? []).includes(perm));
  const staff = all.filter((p) => p.role !== "admin");
  return (perm !== "material.approve_price" && staff.length ? staff : all).map((p) => p.id);
}

// Chờ gửi xong rồi mới trả kết quả (không dùng notify/after): người dùng rời trang khi đang lưu
// thì after() không chạy, phiếu đã lưu mà người duyệt không được báo.
const tell = (...a: Parameters<typeof notifyNow>) => notifyNow(...a).catch((e) => console.error("Gửi thông báo vật tư lỗi:", e));

/** Báo cho người phải làm bước tiếp theo và cho người đặt */
async function tellNext(m: MaterialRow, note = "") {
  const { me } = await getMe();
  const url = `/materials/${m.id}`;
  const name = `${materialCode(m.no)} ${m.title}`;
  const at = FLOW[flowIndex(m)];
  const perm = permOf(m);
  const doers = perm ? await doersOf(perm, me.id, doersNow(m)) : m.step === STEP.request && m.created_by ? [m.created_by] : [];
  const title = m.step === STEP.request ? "Vật tư bị trả lại, cần sửa" : `Vật tư: ${at.wait.replace("Chờ", "chờ")}`;
  await tell(doers, { title, body: note ? `${name}: ${note}` : name, url }, me.id);
  if (m.created_by && !doers.includes(m.created_by)) {
    const t = m.step === STEP.done ? "Vật tư đã hoàn thành" : `Vật tư chuyển sang bước ${at.name}`;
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
  // Không để lại phiếu thiếu tệp: chưa báo cho ai nên bỏ phiếu vừa tạo rồi cho gửi lại
  if (!(await saveFiles(data.id, x.files))) {
    await createAdminClient().from("material_requests").delete().eq("id", data.id);
    return { error: "Chưa lưu được tệp đính kèm, hãy bấm gửi lại." };
  }
  await writeLog(data.id, 0, "Đặt vật tư");
  await tellNext(data);
  return { id: data.id };
}

type Patch = Partial<Pick<MaterialRow, "title" | "project_id" | "needed_date" | "note" | "items" | "supplier" | "delivery_date" | "price_checked" | "doers" | "step" | "cancelled">>;
/** tell: báo riêng thay cho báo chuyển bước */
type Change = { patch: Patch; action: string; note?: string; tell?: (after: MaterialRow) => Promise<void> } | { error: string };

/** Khung chung: đọc phiếu theo quyền xem, tính thay đổi, chỉ ghi nếu phiếu chưa bị ai đổi từ lúc người dùng mở */
async function change(id: string, version: number, make: (m: MaterialRow) => Change | Promise<Change>): Promise<Result> {
  const m = await visibleRow(id);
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
    if (error.code === "PGRST204") return { error: `Giám đốc cần chạy file SQL ${"doers" in c.patch ? "015_giao_nguoi_lam_vat_tu" : "014_duyet_gia_hai_cap"} trong Supabase trước.` };
    return { error: "Chưa lưu được, thử lại." };
  }
  if (!after) return { ...stale, data: await loadMaterial(id) };
  await writeLog(id, flowIndex(m), c.action, c.note);
  if (c.tell) await c.tell(after);
  else if (!after.cancelled) await tellNext(after, c.note);
  return { data: await loadMaterial(id) };
}

const DENIED = { error: "Bạn không có quyền xử lý bước này." };

/** Sửa phiếu bị trả lại rồi gửi duyệt lại */
export async function resubmitMaterial(id: string, version: number, x: MaterialInput): Promise<Result> {
  const u = await materialUser();
  return change(id, version, async (m) => {
    if (m.step !== STEP.request || !canActOn(m, u)) return DENIED;
    const { count } = await createAdminClient().from("material_files").select("id", { count: "exact", head: true }).eq("request_id", id);
    const c = cleanInput(x, !!count);
    if (!c.fields) return { error: c.error };
    if (c.fields.project_id !== m.project_id && !(await projectOk(c.fields.project_id))) return { error: "Không tìm thấy dự án, hoặc bạn không được xem dự án này." };
    if (!(await saveFiles(id, x.files))) return { error: "Chưa lưu được tệp đính kèm, hãy bấm gửi lại." };
    return { patch: { ...c.fields, step: STEP.approve }, action: "Sửa và gửi duyệt lại" };
  });
}

/** Duyệt hoặc trả lại: duyệt đề nghị, trưởng phòng duyệt giá, Quản trị duyệt giá.
 *  version tăng sau mỗi lần duyệt nên một lần bấm không thể duyệt luôn hai cấp. */
export async function reviewMaterial(id: string, version: number, ok: boolean, note: string): Promise<Result> {
  const u = await materialUser();
  const why = note.trim();
  return change(id, version, (m) => {
    const price = m.step === STEP.approvePrice;
    if ((m.step !== STEP.approve && !price) || !canActOn(m, u)) return DENIED;
    const total = fmtMoney(itemsTotal(m.items));
    if (ok && !price) return { patch: { step: STEP.quote }, action: "Duyệt đề nghị", note: why };
    if (ok && !finalPrice(m)) return { patch: { price_checked: true }, action: `${u.admin ? "Duyệt giá thay trưởng phòng" : "Trưởng phòng duyệt giá"} ${total}`, note: why };
    if (ok) return { patch: { step: STEP.order }, action: `Duyệt giá lần cuối ${total}`, note: why };
    if (!why) return { error: "Hãy ghi lý do trả lại." };
    if (price) return { patch: { step: STEP.quote, price_checked: false }, action: "Trả lại, yêu cầu lấy giá lại", note: why };
    return { patch: { step: STEP.request }, action: "Trả lại phiếu", note: why };
  });
}

/** Giao người làm bước hiện tại (danh sách rỗng: bỏ giao, ai có quyền cũng làm) */
export async function assignMaterial(id: string, version: number, ids: string[]): Promise<Result> {
  const [u, { me }] = await Promise.all([materialUser(), getMe()]);
  const want = [...new Set(ids)];
  return change(id, version, async (m) => {
    if (!canAssign(m, u)) return { error: "Bạn không giao được việc ở bước này." };
    const { data } = await createAdminClient().from("profiles").select("id, full_name").eq("active", true).in("id", want);
    const people = data ?? [];
    if (people.length !== want.length) return { error: "Có người đã bị khóa tài khoản, hãy chọn lại." };
    const had = doersNow(m);
    const step = FLOW[flowIndex(m)].name;
    return {
      patch: { doers: { ...m.doers, [m.step]: want } },
      action: want.length ? `Giao ${people.map((p) => p.full_name).join(", ")} làm bước ${step}` : `Bỏ giao bước ${step}`,
      tell: (after) =>
        tell(
          want.filter((x) => !had.includes(x)),
          { title: `${me.full_name} giao bạn: ${step} vật tư`, body: `${materialCode(after.no)} ${after.title}`, url: `/materials/${id}` },
          me.id
        ),
    };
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
    return { patch: { items, supplier, price_checked: false, step: STEP.approvePrice }, action: `Báo giá ${fmtMoney(itemsTotal(items))}, nhà cung cấp ${supplier}`, note: q.note.trim() };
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
  if (!path.startsWith(`vat-tu/${id}/`)) return { error: "Tệp không hợp lệ." };
  return attach(id, path, name);
}

/** Đính kèm link (Google Drive, Zalo, trang của nhà cung cấp…) thay cho tệp */
export async function addMaterialLink(id: string, link: string): Promise<Result> {
  const url = parseLink(link);
  if (!url) return { error: "Link chưa đúng. Hãy sao chép cả đường link rồi dán lại." };
  return attach(id, url, link.trim().replace(/^https?:\/\//i, ""));
}

async function attach(id: string, path: string, name: string): Promise<Result> {
  const { me } = await getMe();
  const m = await loadMaterial(id);
  if (!m?.canAttach) return { error: "Bạn không đính kèm được vào phiếu này." };
  const { error } = await createAdminClient().from("material_files").insert({ request_id: id, step: Math.min(m.step, STEP.papers), path, name, uploaded_by: me.id });
  if (error) {
    console.error("Không lưu được tệp vật tư:", error);
    return { error: "Máy chủ chưa ghi lại được, hãy thử lại." };
  }
  return { data: await loadMaterial(id) };
}
