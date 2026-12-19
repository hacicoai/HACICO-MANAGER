import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_PROJECT_KINDS, DEFAULT_SCOPES, type Scope, type Department, type Profile, type Project, type ProjectKind, type Stage, type Workflow } from "@/lib/types";

export async function getMe() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle<Profile>();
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
  return { supabase, me, email: user.email ?? "" };
}

export async function getLookups() {
  const supabase = await createClient();
  const [d, s, p, pr, w, k, v] = await Promise.all([
    supabase.from("departments").select("*").order("position"),
    supabase.from("stages").select("*").order("position"),
    supabase.from("profiles").select("*").order("full_name"),
    supabase.from("projects").select("*").eq("archived", false).order("created_at"),
    supabase.from("workflows").select("*").order("position"),
    supabase.from("project_kinds").select("id, name, position").order("position"),
    supabase.from("view_scopes").select("role, task_scope"),
  ]);
  return {
    departments: (d.data ?? []) as Department[],
    stages: (s.data ?? []) as Stage[],
    people: (p.data ?? []) as Profile[],
    projects: (pr.data ?? []) as Project[],
    workflows: (w.data ?? []) as Workflow[],
    scopes: {
      ...DEFAULT_SCOPES,
      ...Object.fromEntries(((v.error ? [] : v.data) ?? []).map((r: { role: string; task_scope: Scope }) => [r.role, r.task_scope])),
    } as Record<"manager" | "staff", Scope>,
    kinds: k.error ? DEFAULT_PROJECT_KINDS : ((k.data ?? []) as ProjectKind[]),
  };
}
