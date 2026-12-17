import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Department, Profile, Project, Stage } from "@/lib/types";

export async function getMe() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  if (!me || !me.active) {
    await supabase.auth.signOut();
    redirect("/login?e=inactive");
  }
  return { supabase, me, email: user.email ?? "" };
}

export async function getLookups() {
  const supabase = await createClient();
  const [d, s, p, pr] = await Promise.all([
    supabase.from("departments").select("*").order("position"),
    supabase.from("stages").select("*").order("position"),
    supabase.from("profiles").select("*").order("full_name"),
    supabase.from("projects").select("*").eq("archived", false).order("created_at"),
  ]);
  return {
    departments: (d.data ?? []) as Department[],
    stages: (s.data ?? []) as Stage[],
    people: (p.data ?? []) as Profile[],
    projects: (pr.data ?? []) as Project[],
  };
}
