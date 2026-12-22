import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cleanPerms, DEFAULT_PERMS, type Perm } from "@/lib/perms";
import { DEFAULT_PROJECT_KINDS, type Department, type Profile, type Project, type ProjectKind, type Stage, type Workflow } from "@/lib/types";

// cache(): trong một lần tải trang, layout và trang dùng chung kết quả, không gọi Supabase lặp lại
export const getMe = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ data: me, error }, granted] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle<Profile>(),
    supabase.rpc("my_perms"),
  ]);
  if (error) {
    console.error("Không đọc được hồ sơ:", error);
    await supabase.auth.signOut();
    redirect("/login?e=db");
  }
  if (!me) {
    await supabase.auth.signOut();
    redirect("/login?e=noprofile");
  }
  if (!me.active) {
    await supabase.auth.signOut();
    redirect("/login?e=inactive");
  }
  // Chưa chạy SQL 012 (chưa có hàm my_perms): dùng quyền theo chức vụ như trước. Lỗi khác thì không cấp quyền nào.
  const noSql = granted.error?.code === "PGRST202";
  if (granted.error && !noSql) console.error("Không đọc được quyền:", granted.error);
  const perms = me.role === "admin" || noSql ? DEFAULT_PERMS[me.role] : cleanPerms((granted.data as string[] | null) ?? []);
  const can = (p: Perm) => perms.includes(p);
  return { supabase, me, can, email: user.email ?? "" };
});

export const getLookups = cache(async () => {
  const supabase = await createClient();
  const [d, s, p, pr, w, k] = await Promise.all([
    supabase.from("departments").select("*").order("position"),
    supabase.from("stages").select("*").order("position"),
    supabase.from("profiles").select("*").order("full_name"),
    supabase.from("projects").select("*").eq("archived", false).order("created_at"),
    supabase.from("workflows").select("*").order("position"),
    supabase.from("project_kinds").select("id, name, position").order("position"),
  ]);
  return {
    departments: (d.data ?? []) as Department[],
    stages: (s.data ?? []) as Stage[],
    people: (p.data ?? []) as Profile[],
    projects: (pr.data ?? []) as Project[],
    workflows: (w.data ?? []) as Workflow[],
    kinds: k.error ? DEFAULT_PROJECT_KINDS : ((k.data ?? []) as ProjectKind[]),
  };
});
