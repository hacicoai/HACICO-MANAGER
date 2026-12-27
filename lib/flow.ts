import { assigneesOf, type Status, type Task } from "@/lib/types";

// Quy trình giao việc: Giao việc → Nhận việc → Đang làm → Chờ duyệt → Hoàn thành.
// Người nhận thấy phiếu chưa hợp lý thì sửa thẳng trên phiếu, việc sang "Điều chỉnh"; người giao
// bấm Đồng ý thì sang Đang làm, hoặc sửa lại và giao lại. Hoàn thành chỉ bấm được từ Chờ duyệt;
// duyệt không đạt thì trả về Đang làm kèm lý do.
// Các quy tắc ở đây phải khớp với trigger tasks_flow trong SQL 016.

type FlowTask = Pick<Task, "status" | "created_by" | "assignee_id" | "assignee_ids" | "status_note">;
export type Actor = { id: string; admin: boolean; manage: boolean }; // manage = quyền task.manage

/** Đã chạy SQL 016 chưa (chưa chạy thì app dùng cách đổi trạng thái cũ) */
export const hasFlow = (t: Pick<Task, "status_note">) => t.status_note !== undefined;

/** Người được duyệt, trả lại, sửa nội dung: người giao, Quản trị, hoặc người có quyền sửa việc mà không tự làm việc đó */
export const isApprover = (t: FlowTask, me: Actor) =>
  me.admin || t.created_by === me.id || (me.manage && !assigneesOf(t).includes(me.id));

export const isDoer = (t: FlowTask, me: Actor) => assigneesOf(t).includes(me.id);

/** Tự tạo việc cho riêng mình thì không cần bước nhận */
export const firstStatus = (assignees: string[], creator: string | null): Status =>
  creator && assignees.length === 1 && assignees[0] === creator ? "accepted" : "todo";

const DOER_NEXT: Record<Status, Status[]> = {
  todo: ["accepted", "doing"],
  accepted: ["doing"],
  adjust: [],
  doing: ["review"],
  review: [],
  done: [],
};

/** Người nhận sửa được phiếu (thành Điều chỉnh) khi chưa bắt đầu làm */
export const canAdjust = (t: FlowTask, me: Actor) =>
  isDoer(t, me) && !isApprover(t, me) && (t.status === "todo" || t.status === "accepted");

/** Bước này có phải ghi lý do không: trả lại việc, mở lại việc đã xong */
export const needsReason = (from: Status, to: Status) =>
  to === "doing" && (from === "review" || from === "done");

/** null = được phép; khác null = lý do không được */
export function flowError(t: FlowTask, to: Status, me: Actor): string | null {
  if (isDoer(t, me) && DOER_NEXT[t.status].includes(to)) return null;
  if (to === "accepted") return "Chỉ người được giao mới bấm Nhận việc.";
  if (to === "adjust") return "Muốn điều chỉnh thì người nhận việc mở việc đó ra và bấm Điều chỉnh phiếu.";
  if (to === "done" && t.status !== "review") return "Chỉ bấm Hoàn thành được khi việc đang ở bước Chờ duyệt.";
  if (isApprover(t, me)) return null;
  if (to === "done") return "Người giao việc duyệt thì việc mới hoàn thành.";
  return "Bạn không chuyển được việc sang bước này.";
}
