import { FLOW } from "@/lib/materials";

/** Thanh các bước của một phiếu (at: vị trí trong FLOW). Có onPick thì bấm được vào từng bước để xem. */
export default function MaterialSteps({ at, cancelled, picked, onPick }: { at: number; cancelled: boolean; picked?: number | null; onPick?: (i: number) => void }) {
  return (
    <ol className={`mflow${onPick ? " pickable" : ""}`} aria-label="Quy trình vật tư">
      {FLOW.map((s, i) => {
        const now = i === at && !cancelled;
        const cls = i < at || at === FLOW.length - 1 ? "done" : now ? "now" : "";
        return (
          <li key={s.name} className={`${cls}${picked === i ? " picked" : ""}`} aria-current={now ? "step" : undefined}>
            {onPick ? <button type="button" aria-expanded={picked === i} onClick={() => onPick(i)}>{s.name}</button> : s.name}
          </li>
        );
      })}
    </ol>
  );
}
