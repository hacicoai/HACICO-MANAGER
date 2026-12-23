import { FLOW } from "@/lib/materials";

/** Thanh các bước của một phiếu (at: vị trí trong FLOW): đã xong, đang chờ, chưa tới */
export default function MaterialSteps({ at, cancelled }: { at: number; cancelled: boolean }) {
  return (
    <ol className="mflow" aria-label="Quy trình vật tư">
      {FLOW.map((s, i) => {
        const now = i === at && !cancelled;
        return (
          <li key={s.name} className={i < at || at === FLOW.length - 1 ? "done" : now ? "now" : ""} aria-current={now ? "step" : undefined}>
            {s.name}
          </li>
        );
      })}
    </ol>
  );
}
