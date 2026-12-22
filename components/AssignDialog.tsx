"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createTaskHere } from "@/app/actions";
import TaskForm from "@/components/TaskForm";
import type { Department, Profile, Project, Task } from "@/lib/types";

// Giao việc ngay trên trang Công trình: bấm nút thì mở hộp nhập, giao xong
// hộp đóng lại và người dùng vẫn ở nguyên chỗ đang xem.
const Ctx = createContext<{ open: (projectId: string) => void; done: { projectId: string; text: string } | null }>({ open: () => {}, done: null });

export function AssignScope({
  departments,
  people,
  projects,
  defaults,
  children,
}: {
  departments: Department[];
  people: Profile[];
  projects: Project[];
  defaults: Partial<Task>;
  children: ReactNode;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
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
  const open = (id: string) => {
    setDone(null);
    setProjectId(id);
  };
  return (
    <Ctx.Provider value={{ open, done }}>
      {children}
      {projectId && (
        <dialog ref={ref} className="dlg" aria-label="Giao việc cho công trình" onClose={() => setProjectId(null)}>
          <div className="head">
            <h2>Giao việc: {projects.find((p) => p.id === projectId)?.name}</h2>
            <button type="button" className="btn ghost sm" onClick={() => ref.current?.close()}>✕ Đóng</button>
          </div>
          <TaskForm
            action={createTaskHere}
            departments={departments}
            people={people}
            projects={projects}
            defaults={{ ...defaults, project_id: projectId }}
            submitLabel="Giao việc"
            onDone={(f) => {
              const names = f.getAll("assignee_ids").map((id) => people.find((p) => p.id === id)?.full_name).filter(Boolean);
              setDone({ projectId, text: `Đã giao việc “${f.get("title")}”${names.length ? ` cho ${names.join(", ")}` : ""}.` });
              setProjectId(null);
              router.refresh();
            }}
          />
        </dialog>
      )}
    </Ctx.Provider>
  );
}

export function AssignButton({ projectId }: { projectId: string }) {
  const { open } = useContext(Ctx);
  return <button type="button" className="btn ghost sm" onClick={() => open(projectId)}>+ Giao việc cho công trình này</button>;
}

/** Dòng báo "Đã giao việc…" hiện trong đúng công trình vừa giao */
export function AssignDone({ projectId }: { projectId: string }) {
  const { done } = useContext(Ctx);
  if (done?.projectId !== projectId) return null;
  return <p className="msg" role="status" style={{ margin: "10px 0 0" }}>✓ {done.text}</p>;
}
