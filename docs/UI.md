# UI guide (React 19 + Radix Primitives)

The UI only renders the `HubSnapshot` the Rust backend returns and calls commands. It never keeps a second source of truth.

## Layout
```
src/main.tsx            entry
src/app/                App (shell, rail, Advanced tabs), store.tsx (HubProvider/useHub), nav.tsx (useNav)
src/api.ts              every backend command, typed (one place that calls invoke)
src/i18n.ts             useT() shared dictionary, useLocal({en}) per-screen strings, fmt()
src/lib/                pure logic (timezone/geo/format/location grouping, settingsPayloadFrom)
src/ui/                 shared components (below). Styles in ui/ui.css, tokens in styles/tokens.css
src/screens/            one file (+ .css, .strings.ts, optional folder) per screen
dev/                    fake backend + server with the Tauri CSP, for visual QA (see "Checking a screen")
```

## State and commands
```tsx
const { snapshot, lang, busy, run, applySnapshot } = useHub();
await run("slot:toggle:" + id, () => api.toggleSlot(id, true), { success: "..." });
//        ^ busy key (spinner/disable)  ^ command returns the NEW snapshot  ^ optional toast
busy.has("slot:toggle:" + id)  // is it in flight?
```
`run` applies the returned snapshot and turns a failure into an error toast. Polling for starting/on profiles is global (store.tsx); screens never run timers.

## Shared selection state
`useSharedUi()` (src/app/shared-ui.tsx): `catalogTz`, `catalogProvider`, `deckSlotId`, `deckLocationId` (+ setters) for state that two screens read (catalog <-> quick-connect deck). `useNav().goAdvanced(tab)` jumps between screens.

## Strings
The UI is **English only** for now (owner decision 2026-11-30). `const t = useT();` is the shared dictionary (`strings.ts`, read-only for screens). New text goes in the screen's own file:
```tsx
const L = useLocal({ en: { title: "Profile" } }); // define the dict at module level
fmt("Step {n}/{total}", { n: 3, total: 5 })
```
To bring a language back: add it to `UiLanguage` (types.ts), give `DICTIONARY` and every `*.strings.ts` an entry, and make `useHub().lang` return it.  `lib/` helpers still take a `lang` parameter (always "en"); their Vietnamese branches were removed.

## Components (`import { ... } from "../ui"`)
| Component | Notes |
|---|---|
| `Button` (`variant` primary/secondary/ghost/danger/danger-ghost, `size` sm/md, `loading`, `icon`), `IconButton` (`label` required) | disabled/loading/focus built in |
| `Card`, `CardHeader({title, description, actions})`, `EmptyState` | cards are never nested |
| `Badge({tone: neutral/accent/success/warning/danger, mono})`, `Dot`, `Pill`, `CodeChip({code})` | colour is never the only signal: pair with text |
| `Field({label, hint, error}, (id, describedBy) => control)`, `TextInput` | wires label/aria |
| `SelectField({value, onValueChange, options \| groups, placeholder, size})` | Radix Select; option value must not be "" |
| `useConfirm()` -> `await confirm({title, body, confirmLabel, cancelLabel, danger})` | the ONLY confirmation (window.confirm shows nothing in the macOS webview) |
| `Modal({open, onOpenChange, title, description, footer})` | forms in a dialog |
| `Tip({content, wrapDisabled})` | tooltip; `wrapDisabled` around a disabled button so the reason still shows |
| `Tabs/TabsList/TabsTrigger/TabsContent`, `Segmented`, `SwitchRow`, `StepProgress`, `Disclosure` | Radix-based |
| `useToast()` -> `toast(msg, "info"\|"success"\|"error")` | |
Icons: `@radix-ui/react-icons` (never emoji as icons; flag emoji do not render on Windows: use `CodeChip`).

## Rules
- Focus ring: a global `:focus-visible` OUTLINE (base.css). Never remove it or draw focus with `box-shadow` (components own their shadows); text inputs are the one exception (border + 3px soft ring, outline off). Text contrast >= 4.5:1 (tokens are checked: white on accent 5.2, badges on tints use the 12 steps).
- Screens stay mounted after their first visit (App.tsx): filters and half-typed forms survive tab switches; one-time effects run once per session. Do not rely on unmount/mount to reset state.
- Plain CSS files next to the screen (`Screen.css`), class names prefixed per screen (`pf-`, `hub-`, ...). Use tokens (`var(--space-3)`, `var(--text-2)`, `var(--accent)`...), never raw hex.
- No `innerHTML`/`dangerouslySetInnerHTML`, no `window.confirm/alert/prompt`, no inline `<style>`: the CSP is `style-src 'self'` and must never be loosened. `style={{...}}` (CSSOM) is fine.
- Radix components that inject `<style>` (ScrollArea) are not used. `react-remove-scroll` (inside Dialog/AlertDialog/Select) logs a harmless blocked-inline-style CSP report; that is expected.
- States on every control: hover, `:focus-visible`, disabled, loading. Transitions 150-200 ms, state changes only. Numbers/IPs `font-variant-numeric: tabular-nums`.
- Works from 740x520 up; wrap between items, never mid-word (`white-space: nowrap` on chips/badges, truncate with ellipsis + `title`).
- Everything user-controlled (profile names, errors) is rendered through React (escaped by default).

## Checking a screen
```
npx vite build && node dev/serve.mjs 4173        # production bundle + Tauri CSP + fake backend
open http://localhost:4173/?provider=manual
# scenarios: provider=adspower|manual|gologin  fail=1  empty=1  setup=0
# in the page: window.__log (invoked commands)   window.__csp (CSP violations)
```
