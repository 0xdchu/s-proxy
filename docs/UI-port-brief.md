# Porting a screen to React + Radix (brief for builders)

Context: the whole UI is being rewritten from string-HTML (`src/main.ts`, `src/profiles.ts`) to React 19 + Radix Primitives.
Plan: `intent/2026-11-30-react-radix-ui.plan.md`. **Read first, in this order:** `CLAUDE.md`, `PRODUCT.md`, `docs/UI.md` (component API + rules: mandatory), `src/types.ts`, `src/api.ts`, `src/app/store.tsx`, `src/app/nav.tsx`, `src/app/shared-ui.tsx`, `src/i18n.ts`, `src/ui/*.tsx`, `src/lib/*.ts`.

## What "port" means
- Port the old screen FAITHFULLY: every control, state, handler, filter, empty/error state, tooltip text, and both languages. Do not drop behaviour and do not invent features. The old code is the spec: `src/main.ts` (and `src/profiles.ts`), still present in the working tree. The line ranges are in your task.
- Improve the VISUAL design: modern, calm product UI built from the shared kit. One clear primary action per area; consistent spacing (`var(--space-*)`); restrained colour (accent only for primary actions and state; green/amber/red only for state); icons from `@radix-ui/react-icons` (never emoji as icons; never emoji flags: use `CodeChip`); no nested cards; no kicker/eyebrow above headings; no coloured left/right border accents; headings and labels in the product's plain language; chips/badges never wrap mid-word; works from 740x520 up (wrap between items, truncate with ellipsis + `title`).
- Handlers move into the screen as small functions calling `api.*` through `run(key, fn, {success?})` from `useHub()`. Confirmation = `useConfirm()`. Notification = `useToast()` or `run`'s `success`. Pure logic comes from `src/lib/*` (already extracted verbatim): do not copy it again.
- Strings: reuse the shared dictionary `t = useT()` where the key exists (grep `src/strings.ts`; most old text is there). Text that does not exist (new controls, new labels) goes in your own `<Screen>.strings.ts` as `{vi, en}` used with `useLocal`. Never edit `src/strings.ts`.
- Language handling: everything reads `lang` from `useHub()`; helpers from `src/lib` that take a `lang` parameter must receive it.
- Local UI state (open dialogs, filters, form drafts) is `useState` in your component; state shared with other screens is `useSharedUi()`. Do not add global state.
- Lists keyed by stable ids. Controlled inputs. No `dangerouslySetInnerHTML`, no `innerHTML`, no `window.confirm/alert/prompt`, no `<style>` tags, no timers/polling (the store polls globally).

## Boundaries (parallel work!)
Own ONLY the files named in your task (under `src/screens/`). Do NOT edit `src/ui/**`, `src/app/**`, `src/api.ts`, `src/i18n.ts`, `src/strings.ts`, `src/types.ts`, `src/styles/**`, `src/lib/**`, `package.json`, `src/main.ts`, or any other screen. Need a change in a shared file? Don't: list it under "Requests" in your report (the main session applies it). No new dependencies. Do not commit.
Do not run `npm run build`, `vite build` or a dev server (other screens are mid-flight and would break it). Verify with `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -v allow-scripts | grep 'src/screens/<yours>'` until it prints nothing.

## Report (<= 250 words)
Files created; a checklist mapping each old control/handler/filter/state to its new place (so the reviewer can diff it against the old code); the tsc-filter result; "Requests" for shared files; anything you were unsure about.
