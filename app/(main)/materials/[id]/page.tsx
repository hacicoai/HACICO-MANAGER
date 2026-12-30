import { notFound } from "next/navigation";
import { BellSync } from "@/components/Bell";
import MaterialTicket from "@/components/MaterialTicket";
import { getLookups, getMe } from "@/lib/data";
import { loadMaterial } from "@/lib/materials-data";

export default async function MaterialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ supabase, me, can }, lk, m] = await Promise.all([getMe(), getLookups(), loadMaterial(id)]);
  if (!m) notFound();
  // Mở phiếu thì tắt chuông của phiếu đó
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).eq("url", `/materials/${id}`).is("read_at", null);
  const people = me.role === "admin" || can("material.buy") ? lk.people.filter((p) => p.active) : [];
  return <><BellSync id={id} /><MaterialTicket key={id} initial={m} people={people} canViewSteps={me.role === "admin"} projects={lk.projects.map((p) => ({ id: p.id, name: p.name }))} /></>;
}
