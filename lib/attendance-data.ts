import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SETTINGS, type AttSettings, type Attendance } from "@/lib/attendance";

export async function getAttSettings(supabase: SupabaseClient): Promise<AttSettings> {
  const { data } = await supabase.from("attendance_settings").select("*").eq("id", 1).maybeSingle<AttSettings>();
  return data ?? DEFAULT_SETTINGS;
}

export async function loadAttendance(supabase: SupabaseClient, from: string, to: string, userId?: string): Promise<Attendance[]> {
  let q = supabase.from("attendance").select("*").gte("work_date", from).lte("work_date", to).order("work_date");
  if (userId) q = q.eq("user_id", userId);
  const { data, error } = await q;
  if (error) console.error("Không đọc được chấm công:", error);
  return (data ?? []) as Attendance[];
}

export const monthParam = (m: string | undefined, fallback: string) => (m && /^\d{4}-\d{2}$/.test(m) ? m : fallback);
