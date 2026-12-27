import { assigneesOf, type Profile, type Status, type Task } from "@/lib/types";

// Quy trình giao việc: Giao việc → Nhận việc → Đang làm → Chờ duyệt → Hoàn thành.
// Người nhận thấy phiếu chưa hợp lý thì sửa thẳng trên phiếu, việc sang "Điều chỉnh"; người giao
// bấm Đồng ý thì sang Đang làm, hoặc sửa lại và giao lại. Hoàn thành chỉ bấm được từ Chờ duyệt;
// Không hoàn thành bấm được từ Đang làm và Chờ duyệt, sau đó giao lại cho người khác thành một việc mới;
// duyệt không đạt thì trả về Đang làm kèm lý do.
// Các quy tắc ở đây phải khớp với trigger tasks_flow trong SQL 016.

type FlowTask = Pick<Task, "status" | "created_by" | "assignee_id" | "assignee_ids" | "reassigned_to">;
export type Actor = { id: string; admin: boolean; manage: boolean }; // manage = quyền task.manage

/** Đã chạy SQL 016 chưa (chưa chạy thì app dùng cách đổi trạng thái cũ) */
export const hasFlow = (t: Pick<Task, "reassigned_to">) => t.reassigned_to !== undefined;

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
  failed: [],
};

/** Người nhận sửa được phiếu (thành Điều chỉnh) khi chưa bắt đầu làm */
export const canAdjust = (t: FlowTask, me: Actor) =>
  isDoer(t, me) && !isApprover(t, me) && (t.status === "todo" || t.status === "accepted");

/** Bước này có phải ghi lý do không: không hoàn thành, trả lại việc, mở lại việc đã đóng */
export const needsReason = (from: Status, to: Status) =>
  to === "failed" || (to === "doing" && (from === "review" || from === "done" || from === "failed"));

/** null = được phép; khác null = lý do không được */
export function flowError(t: FlowTask, to: Status, me: Actor): string | null {
  if (isDoer(t, me) && DOER_NEXT[t.status].includes(to)) return null;
  if (to === "accepted") return "Chỉ người được giao mới bấm Nhận việc.";
  if (to === "adjust") return "Muốn điều chỉnh thì người nhận việc mở việc đó ra và bấm Điều chỉnh phiếu.";
  if (to === "done" && t.status !== "review") return "Chỉ bấm Hoàn thành được khi việc đang ở bước Chờ duyệt.";
  if (to === "failed" && t.status !== "doing" && t.status !== "review") return "Chỉ bấm Không hoàn thành được khi việc Đang làm hoặc Chờ duyệt.";
  if (t.reassigned_to) return "Việc này đã giao cho người khác nên không mở lại được.";
  if (isApprover(t, me)) return null;
  if (to === "done" || to === "failed") return "Người giao việc duyệt thì việc mới đóng lại.";
  return "Bạn không chuyển được việc sang bước này.";
}

/** Xem và chấm điểm, ghi chú: Quản trị; trưởng phòng với việc của phòng mình, trừ việc chính mình làm (khớp hàm can_score trong SQL 016) */
export function canScore(t: Pick<Task, "department_id" | "assignee_id" | "assignee_ids">, me: Profile, people: Pick<Profile, "id" | "department_id">[]): boolean {
  if (me.role === "admin") return true;
  if (me.role !== "manager" || !me.department_id) return false;
  const who = assigneesOf(t);
  if (who.includes(me.id)) return false;
  return t.department_id === me.department_id || people.some((p) => who.includes(p.id) && p.department_id === me.department_id);
}
