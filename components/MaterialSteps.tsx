import { MATERIAL_STEPS, STEP } from "@/lib/materials";

/** Thanh 8 bước của một phiếu: đã xong, đang chờ, chưa tới */
export default function MaterialSteps({ step, cancelled }: { step: number; cancelled: boolean }) {
  return (
    <ol className="mflow" aria-label="Quy trình vật tư">
      {MATERIAL_STEPS.map((s, i) => {
        const now = i === step && !cancelled;
        return (
          <li key={s.name} className={i < step || step === STEP.done ? "done" : now ? "now" : ""} aria-current={now ? "step" : undefined}>
            {s.name}
          </li>
        );
      })}
    </ol>
  );
}
