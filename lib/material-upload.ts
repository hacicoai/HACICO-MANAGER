import { createClient } from "@/lib/supabase/client";

export const MATERIAL_ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.dwg,.zip,.rar";

/** Tải một tệp vật tư lên kho. Trả về đường dẫn, hoặc null nếu không tải được. */
export async function uploadMaterialFile(folder: string, f: File): Promise<string | null> {
  const safe = f.name.normalize("NFD").replace(/[^\w.\-]+/g, "_");
  const path = `vat-tu/${folder}/${crypto.randomUUID()}-${safe}`;
  try {
    const { error } = await createClient().storage.from("task-files").upload(path, f);
    if (error) console.error("Không tải được tệp:", error);
    return error ? null : path;
  } catch {
    return null;
  }
}
