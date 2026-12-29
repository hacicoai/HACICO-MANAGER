import "server-only";
import { getLookups, getMe } from "@/lib/data";
import { canActOn, canAssign, canCancel, canSeePrice, doersNow, FLOW, hidePriceInLog, isAnyDoer, isLink, isPriceFile, isTurnOf, MATERIAL_LIMIT, toFlow, type MaterialDetail, type MaterialRow, type MaterialView } from "@/lib/materials";
import { createAdminClient } from "@/lib/supabase/admin";

/** Người đang đăng nhập, theo dạng canActOn / canCancel cần */
export async function materialUser() {
  const { me, can } = await getMe();
  return { id: me.id, admin: me.role === "admin", can };
}

// Cơ sở dữ liệu quyết định người đang đăng nhập được xem phiếu nào; nội dung phiếu thì máy chủ app đọc,
// để bỏ giá đi trước khi gửi cho người không được xem giá (SQL 017 chặn đọc thẳng các cột có giá).
/** Một phiếu người đang đăng nhập được xem, còn nguyên giá. Không gửi thẳng ra màn hình. */
export async function visibleRow(id: string): Promise<MaterialRow | null> {
  const { supabase } = await getMe();
  const { data: ok } = await supabase.from("material_requests").select("id").eq("id", id).maybeSingle();
  if (!ok) return null;
  const { data } = await createAdminClient().from("material_requests").select("*").eq("id", id).maybeSingle<MaterialRow>();
  return data;
}

// Người mua hàng có thể không được xem dự án (hoặc dự án đã lưu trữ), nhưng vẫn cần biết tên dự án trên phiếu
async function projectNames(rows: MaterialRow[]): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map((r) => r.project_id).filter((x): x is string => !!x))];
  if (!ids.length) return new Map();
  const { data } = await createAdminClient().from("projects").select("id, name").in("id", ids);
  return new Map((data ?? []).map((p) => [p.id as string, p.name as string]));
}

async function toViews(rows: MaterialRow[]): Promise<MaterialView[]> {
  const [u, lk, names] = await Promise.all([materialUser(), getLookups(), projectNames(rows)]);
  return rows.map((m) => ({
    ...m,
    items: canSeePrice(m, u) ? m.items : m.items.map((i) => ({ ...i, price: null })),
    project: m.project_id ? names.get(m.project_id) ?? "—" : "",
    requester: lk.people.find((p) => p.id === m.created_by)?.full_name ?? "—",
    doerNames: doersNow(m).map((id) => lk.people.find((p) => p.id === id)?.full_name).filter((x): x is string => !!x),
    mine: isTurnOf(m, u),
  }));
}

/** Các phiếu người đang đăng nhập được xem. Chưa chạy SQL 013 thì trả về null. */
export async function loadMaterials(projectId?: string): Promise<MaterialView[] | null> {
  const { supabase } = await getMe();
  let q = supabase.from("material_requests").select("id").order("created_at", { ascending: false }).limit(MATERIAL_LIMIT);
  if (projectId) q = q.eq("project_id", projectId);
  const { data, error } = await q;
  if (error) {
    console.error("Không đọc được phiếu vật tư:", error);
    return null;
  }
  const ids = data.map((r) => r.id as string);
  const admin = createAdminClient();
  // Chia nhỏ để đường dẫn truy vấn không quá dài
  const parts = await Promise.all(
    Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => admin.from("material_requests").select("*").in("id", ids.slice(i * 100, i * 100 + 100)).returns<MaterialRow[]>())
  );
  const rows = new Map(parts.flatMap((p) => p.data ?? []).map((r) => [r.id, r]));
  return toViews(ids.flatMap((id) => rows.get(id) ?? []));
}

export async function loadMaterial(id: string): Promise<MaterialDetail | null> {
  const row = await visibleRow(id);
  if (!row) return null;
  const admin = createAdminClient();
  const [[view], u, lk, { data: logs }, { data: allFiles }] = await Promise.all([
    toViews([row]),
    materialUser(),
    getLookups(),
    admin.from("material_logs").select("*").eq("request_id", id).order("created_at"),
    admin.from("material_files").select("*").eq("request_id", id).order("created_at"),
  ]);
  const price = canSeePrice(row, u);
  const files = (allFiles ?? []).filter((f) => price || !isPriceFile(f.step) || f.uploaded_by === u.id);
  const stored = files.map((f) => f.path as string).filter((p) => !isLink(p));
  const signed = stored.length ? (await admin.storage.from("task-files").createSignedUrls(stored, 3600)).data ?? [] : [];
  const urls = new Map(stored.map((p, i) => [p, signed[i]?.signedUrl ?? null]));
  return {
    ...view,
    canAct: canActOn(row, u),
    canCancel: canCancel(row, u),
    canAssign: canAssign(row, u),
    canAttach: !row.cancelled && (row.created_by === u.id || isAnyDoer(row, u.id) || u.can("material.buy") || u.can("material.approve") || u.can("material.approve_price")),
    stepDoers: FLOW.map((_, i) =>
      Object.entries(row.doers ?? {})
        .filter(([s]) => toFlow(Number(s)) === i)
        .flatMap(([, ids]) => ids.map((x) => lk.people.find((p) => p.id === x)?.full_name ?? "—"))
    ),
    logs: (logs ?? []).map((l) => ({
      step: l.step ?? null,
      id: l.id,
      who: lk.people.find((p) => p.id === l.user_id)?.full_name ?? "—",
      action: l.action,
      note: l.note,
      created_at: l.created_at,
    })).map((l) => (price ? l : hidePriceInLog(l))),
    files: files.map((f) => ({ id: f.id, name: f.name, step: f.step, link: isLink(f.path), url: isLink(f.path) ? f.path : urls.get(f.path) ?? null, created_at: f.created_at })),
  };
}

/** Số phiếu đang chạy của từng dự án (hiện trên nút Vật tư ở tab Dự án) */
export async function openMaterialCounts(): Promise<Map<string, number>> {
  const { supabase } = await getMe();
  const { data } = await supabase.from("material_requests").select("project_id").eq("cancelled", false).lt("step", 7).not("project_id", "is", null);
  const m = new Map<string, number>();
  for (const r of data ?? []) m.set(r.project_id, (m.get(r.project_id) ?? 0) + 1);
  return m;
}
