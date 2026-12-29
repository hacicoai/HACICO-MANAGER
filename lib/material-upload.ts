import { createClient } from "@/lib/supabase/client";

export const MATERIAL_ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.dwg,.zip,.rar";

/** Tải một tệp vật tư lên kho. Trả về đường dẫn, hoặc lý do không tải được. */
export async function uploadMaterialFile(folder: string, f: File): Promise<{ path: string; error?: undefined } | { path?: undefined; error: string }> {
  const safe = f.name.normalize("NFD").replace(/[^\w.\-]+/g, "_");
  const path = `vat-tu/${folder}/${crypto.randomUUID()}-${safe}`;
  try {
    const { error } = await createClient().storage.from("task-files").upload(path, f);
    if (!error) return { path };
    console.error("Không tải được tệp:", error);
    return { error: /exceeded|too large/i.test(error.message) ? "tệp quá lớn" : /row-level security|jwt|unauthorized/i.test(error.message) ? "phiên đăng nhập đã hết, hãy đăng nhập lại" : `lỗi kho tệp: ${error.message}` };
  } catch {
    return { error: "mất kết nối" };
  }
}
