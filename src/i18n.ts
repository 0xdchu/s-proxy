import { useMemo } from "react";
import { useHub } from "./app/store";
import { DICTIONARY, type I18nStrings } from "./strings";
import type { AppLanguage } from "./types";

/** The shared dictionary (strings.ts) for the current language. Read-only. */
export function useT(): I18nStrings {
  const { lang } = useHub();
  return DICTIONARY[lang];
}

/**
 * Per-screen strings kept in the screen's own file, so parallel work never edits strings.ts:
 *   const L = useLocal({ vi: { title: "Profile" }, en: { title: "Profile" } });
 */
export function useLocal<T>(dict: Record<AppLanguage, T>): T {
  const { lang } = useHub();
  return useMemo(() => dict[lang], [dict, lang]);
}

/** Replace {name} placeholders. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
