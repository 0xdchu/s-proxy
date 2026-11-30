import { useMemo } from "react";
import { DICTIONARY, type I18nStrings } from "./strings";
import type { UiLanguage } from "./types";

/**
 * The UI ships in English only (owner decision 2026-11-30). To add a language again: add it to
 * `UiLanguage` (types.ts), give DICTIONARY and every `*.strings.ts` an entry for it, and make
 * `useHub().lang` return it.
 */
export const UI_LANG: UiLanguage = "en";

/** The shared dictionary (strings.ts). Read-only for screens. */
export function useT(): I18nStrings {
  return DICTIONARY[UI_LANG];
}

/**
 * Per-screen strings kept in the screen's own file, so parallel work never edits strings.ts:
 *   const L = useLocal({ en: { title: "Profile" } }); // define the dict at module level
 */
export function useLocal<T>(dict: Record<UiLanguage, T>): T {
  return useMemo(() => dict[UI_LANG], [dict]);
}

/** Replace {name} placeholders. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
