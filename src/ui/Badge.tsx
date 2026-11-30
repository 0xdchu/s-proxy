import type { HTMLAttributes } from "react";

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

export function Badge({ tone = "neutral", mono, className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone; mono?: boolean }) {
  return <span className={`ui-badge ui-tone-${tone} ${mono ? "is-mono" : ""} ${className ?? ""}`} {...rest} />;
}

/** Coloured dot. Never the only signal: always pair it with text. */
export function Dot({ tone = "neutral", pulse }: { tone?: Tone | "busy"; pulse?: boolean }) {
  return <span className={`ui-dot ui-dot-${tone} ${pulse ? "is-pulse" : ""}`} aria-hidden="true" />;
}

/** Status pill with a dot (e.g. the protection indicator). */
export function Pill({ tone = "neutral", children, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span className={`ui-pill ui-tone-${tone}`} {...rest}>
      <Dot tone={tone} />
      <span>{children}</span>
    </span>
  );
}

/** Two-letter country/mode chip. No emoji flags: Windows does not render them. */
export function CodeChip({ code, title }: { code: string; title?: string }) {
  return (
    <span className="ui-chip" title={title}>
      {code}
    </span>
  );
}
