"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createTaskHere } from "@/app/actions";
import TaskForm from "@/components/TaskForm";
import type { TaskGroup } from "@/lib/groups";
import type { Department, Profile, Project, Task } from "@/lib/types";

// Giao việc ngay trên trang Dự án: bấm nút thì mở hộp nhập, giao xong
// hộp đóng lại và người dùng vẫn ở nguyên chỗ đang xem.
type Into = { id: string; groups: TaskGroup[] }; // giao thẳng vào một nhóm việc
const Ctx = createContext<{ open: (projectId: string, into?: Into, self?: boolean) => void; done: { projectId: string; text: string } | null }>({ open: () => {}, done: null });

export function AssignScope({
  departments,
  people,
  projects,
  groups,
  defaults,
  meId,
  flow,
  children,
}: {
  departments: Department[];
  people: Profile[];
  projects: Project[];
  groups: TaskGroup[] | null; // null = chưa chạy SQL 010
  defaults: Partial<Task>;
  meId: string;
  flow: boolean; // đã chạy SQL 016
  children: ReactNode;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [into, setInto] = useState<Into | undefined>();
  const [self, setSelf] = useState(false); // tự tạo việc cho mình
  const [done, setDone] = useState<{ projectId: string; text: string } | null>(null);
  useEffect(() => {
    if (!projectId) return;
    ref.current?.showModal();
    ref.current?.querySelector<HTMLInputElement>("input[name=title]")?.focus();
  }, [projectId]);
  // Next 15 đôi khi tải xong danh sách mới nhưng không vẽ lại màn hình. Vẽ lại nhẹ
  // vài lần sau khi giao việc để việc mới chắc chắn hiện ra.
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!done) return;
    let n = 0;
    const timer = setInterval(() => {
      redraw((x) => x + 1);
      if (++n >= 25) clearInterval(timer);
    }, 400);
    return () => clearInterval(timer);
  }, [done]);
  const open = (id: string, into?: Into, self = false) => {
    setDone(null);
    setInto(into);
    setSelf(self);
    setProjectId(id);
  };
  return (
    <Ctx.Provider value={{ open, done }}>
      {children}
      {projectId && (
        <dialog ref={ref} className="dlg" aria-label={self ? "Tự tạo việc trong dự án" : "Giao việc cho dự án"} onClose={() => setProjectId(null)}>
          <div className="head">
            <h2>{self ? "Tự tạo việc" : "Giao việc"}: {projects.find((p) => p.id === projectId)?.name}</h2>
            <button type="button" className="btn ghost sm" onClick={() => ref.current?.close()}>✕ Đóng</button>
          </div>
          <TaskForm
            action={createTaskHere}
            departments={departments}
            people={people}
            projects={projects}
            groups={into?.groups ? [...into.groups, ...(groups ?? []).filter((g) => g.project_id !== projectId)] : groups}
            defaults={{ ...defaults, project_id: projectId, group_id: into?.id ?? null }}
            selfId={self ? meId : undefined}
            flow={flow}
            submitLabel={self ? "Tạo việc" : "Giao việc"}
            onDone={(f) => {
              const names = f.getAll("assignee_ids").map((id) => people.find((p) => p.id === id)?.full_name).filter(Boolean);
              setDone({ projectId, text: self ? `Đã tạo việc “${f.get("title")}” cho bạn.` : `Đã giao việc “${f.get("title")}”${names.length ? ` cho ${names.join(", ")}` : ""}.` });
              setProjectId(null);
              router.refresh();
            }}
          />
        </dialog>
      )}
    </Ctx.Provider>
  );
}

/** Mở hộp giao việc từ nơi khác trên trang (VD: nút "+ Việc" của một nhóm) */
export const useAssign = () => useContext(Ctx).open;

export function AssignButton({ projectId }: { projectId: string }) {
  const { open } = useContext(Ctx);
  return <button type="button" className="btn ghost sm" onClick={() => open(projectId)}>+ Giao việc</button>;
}

export function SelfButton({ projectId }: { projectId: string }) {
  const { open } = useContext(Ctx);
  return <button type="button" className="btn ghost sm" onClick={() => open(projectId, undefined, true)}>+ Tự tạo việc</button>;
}

/** Dòng báo "Đã giao việc…" hiện trong đúng dự án vừa giao */
export function AssignDone({ projectId }: { projectId: string }) {
  const { done } = useContext(Ctx);
  if (done?.projectId !== projectId) return null;
  return <p className="msg" role="status" style={{ margin: "10px 0 0" }}>✓ {done.text}</p>;
}
