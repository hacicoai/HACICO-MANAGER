import "server-only";
import { getLookups, getMe } from "@/lib/data";
import { canActOn, canAssign, canCancel, doersNow, isAnyDoer, FLOW, isTurnOf, MATERIAL_LIMIT, toFlow, type MaterialDetail, type MaterialRow, type MaterialView } from "@/lib/materials";
import { createAdminClient } from "@/lib/supabase/admin";

/** Người đang đăng nhập, theo dạng canActOn / canCancel cần */
export async function materialUser() {
  const { me, can } = await getMe();
  return { id: me.id, admin: me.role === "admin", can };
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
    project: m.project_id ? names.get(m.project_id) ?? "—" : "",
    requester: lk.people.find((p) => p.id === m.created_by)?.full_name ?? "—",
    doerNames: doersNow(m).map((id) => lk.people.find((p) => p.id === id)?.full_name).filter((x): x is string => !!x),
    mine: isTurnOf(m, u),
  }));
}

/** Các phiếu người đang đăng nhập được xem. Chưa chạy SQL 013 thì trả về null. */
export async function loadMaterials(projectId?: string): Promise<MaterialView[] | null> {
  const { supabase } = await getMe();
  let q = supabase.from("material_requests").select("*").order("created_at", { ascending: false }).limit(MATERIAL_LIMIT);
  if (projectId) q = q.eq("project_id", projectId);
  const { data, error } = await q;
  if (error) {
    console.error("Không đọc được phiếu vật tư:", error);
    return null;
  }
  return toViews(data as MaterialRow[]);
}

export async function loadMaterial(id: string): Promise<MaterialDetail | null> {
  const { supabase } = await getMe();
  const { data: row } = await supabase.from("material_requests").select("*").eq("id", id).maybeSingle<MaterialRow>();
  if (!row) return null;
  const [[view], u, lk, { data: logs }, { data: files }] = await Promise.all([
    toViews([row]),
    materialUser(),
    getLookups(),
    supabase.from("material_logs").select("*").eq("request_id", id).order("created_at"),
    supabase.from("material_files").select("*").eq("request_id", id).order("created_at"),
  ]);
  const signed = files?.length
    ? (await supabase.storage.from("task-files").createSignedUrls(files.map((f) => f.path), 3600)).data ?? []
    : [];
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
    })),
    files: (files ?? []).map((f, i) => ({ id: f.id, name: f.name, step: f.step, url: signed[i]?.signedUrl ?? null, created_at: f.created_at })),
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
