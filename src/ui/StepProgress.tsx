import * as Progress from "@radix-ui/react-progress";

/** Segmented step bar ("Bước 3/5"): segments up to `current` are filled. */
export function StepProgress({ current, total, label }: { current: number; total: number; label: string }) {
  return (
    <Progress.Root className="ui-steps" value={current} max={total} aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`ui-step ${i < current ? "is-done" : ""}`} />
      ))}
    </Progress.Root>
  );
}
