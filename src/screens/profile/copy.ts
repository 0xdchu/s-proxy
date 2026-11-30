import { fmt } from "../../i18n";
import type { I18nStrings } from "../../strings";
import type { FlowErrorKind, ProfileCardView } from "../../types";

export type ProfileT = I18nStrings["profiles"];

export function providerName(provider: string, t: ProfileT): string {
  if (provider === "manual") return t.providerManual;
  return provider === "adspower" ? "AdsPower" : "GoLogin";
}

/** Plain-language message + hint for a failed profile (the technical detail stays a tooltip). */
export function errorCopy(p: ProfileCardView, t: ProfileT): { message: string; hint: string } {
  const kind = p.error?.kind ?? "internal";
  const key = (kind === "cancelled" ? "internal" : kind) as Exclude<FlowErrorKind, "cancelled">;
  const copy = t.errors[key] ?? t.errors.internal;
  const name = providerName(p.provider, t);
  return { message: fmt(copy.message, { name }), hint: fmt(copy.hint, { name }) };
}

/** "+ Add profile" carries its own plus sign; the button shows an icon instead. */
export function stripPlus(label: string): string {
  return label.replace(/^\+\s*/, "");
}
