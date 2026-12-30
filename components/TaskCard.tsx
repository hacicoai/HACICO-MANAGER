import Link from "next/link";
import SelfTag from "@/components/SelfTag";
import { fmtShort, initials, isLate } from "@/lib/format";
import { repeatLabel, repeatOf } from "@/lib/repeat";
import { isClosed, PRIORITIES, type Task } from "@/lib/types";

export default function TaskCard({
  t,
  assignees,
  giver,
  project,
  selfMade,
  draggable,
  onDragStart,
}: {
  t: Task;
  assignees: string[];
  giver?: string; // người giao; để trống nếu người giao tự làm
  project?: string;
  selfMade?: boolean;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
}) {
  const late = isLate(t);
  return (
    <Link href={`/tasks/${t.id}`} className="card" draggable={draggable} onDragStart={onDragStart}>
      <strong>{t.title}</strong>
      <div className="meta">
        <span className={`tag pri-${t.priority}`}>{PRIORITIES.find((p) => p.key === t.priority)?.label}</span>
        {selfMade && <SelfTag />}
        {project && <span className="tag">{project}</span>}
        {repeatOf(t) && <span className="tag">↻ {repeatLabel(repeatOf(t))}</span>}
      </div>
      <div className="meta" style={{ marginTop: 6 }}>
        {assignees.length ? (
          <>
            {assignees.map((a, i) => <span key={i} className="avatar" style={{ width: 24, height: 24, fontSize: 10.5 }}>{initials(a)}</span>)}
            {assignees.join(", ")}
          </>
        ) : (
          <span>Chưa giao</span>
        )}
        <span style={{ flex: 1 }} />
        {t.due_date && <span className={late ? "late" : ""}>{late ? "Trễ · " : ""}{fmtShort(t.due_date)}</span>}
      </div>
      {giver && <div className="meta" style={{ marginTop: 4 }}>Người giao: {giver}</div>}
      {!isClosed(t) && t.progress > 0 && (
        <div className="prog">
          <i style={{ width: `${t.progress}%` }} />
        </div>
      )}
    </Link>
  );
}
