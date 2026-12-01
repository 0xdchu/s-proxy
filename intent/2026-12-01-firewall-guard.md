# Intent: tell the user when the LuLu hard block is not actually in force

Owner request (2026-12-01): warn when LuLu is not running. The LuLu guide (`docs/firewall-lulu.md`) only protects while LuLu runs with BOTH approvals (system extension and network filter) and a block rule on the AdsPower kernel folder; on the author's Mac the menu said "LuLu: enabled" while nothing was filtered.

## What it checks (macOS only, read-only, no root, nothing is changed)
1. LuLu.app installed, and the AdsPower kernel folder (`~/Library/Application Support/adspower_global/cwd_global`) exists. Otherwise `not_installed` / `not_applicable`.
2. `rules.plist` has a BLOCK rule covering that folder (a `/dir/*` directory rule whose folder contains it, address and port "any" = `*`, `0.0.0.0/0` or `::/0`; an empty value is not "any"). If none: `not_configured` (a quiet hint, never a warning): the user never set the block up.
3. If one exists, then it must be enabled and permanent (no pid, no expiry), and:
   - LuLu's firewall extension process is running (anchored `pgrep -f` on the real command line; closing the LuLu app alone is NOT a problem, the extension enforces rules without it);
   - LuLu's own "disabled" switch is off (`preferences.plist`);
   - macOS has the network content filter of `com.objective-see.lulu.extension` enabled (`com.apple.networkextension.plist`; any enabled LuLu entry counts): the second approval that was missing on the author's Mac;
   - LuLu's allow list is not in use (`useAllowList` with a non-empty `allowList`): LuLu applies it before every rule;
   - no enabled ALLOW rule that could apply to a process in the kernel folder and is not loopback-only: a rule for a path inside the folder, a different directory rule that contains the folder (no defined order between directory rules), a global rule with a specific address or port (more specific beats "any"), or a "process + kids" rule on AdsPower itself.

## Levels
`active`, `problem` (the user set the block up, something is definitely wrong; listed), `unknown` (a file could not be read: never shown as active), `not_configured`, `not_installed`, `not_applicable`. The UI remembers (localStorage) that the guard was `active` once; after that a vanished block rule is shown as a problem instead of the hint.

## Known limits
Fast user switching (LuLu allows every flow for a different console user), LuLu failing open on a process it cannot inspect, and options the guard does not model. A symlinked home or folder is resolved to the real path first (LuLu compares real paths). The "user relies on the block" memory is localStorage (set when the guard has reported `active` or `problem`, i.e. a block rule existed); it is lost when the storage is cleared. After it is set, a vanished rule, LuLu or kernel folder is a problem, not a hint.

## Honesty rules
- It reads LuLu's configuration. It is NOT a live test: "active" means the configuration looks right to this check, using conservative rules (any Allow rule that could apply counts against it). It does not model every LuLu option, and LuLu's "Allow DNS traffic" (on by default) lets the resolver's DNS through for a blocked program. The wording says so and the guide's test (a profile with no proxy must not load pages) stays the proof.
- It never changes the protection level or the header pill, and never claims "protected".
- A file it cannot read or parse gives `unknown`, never `active`.

## Contract
New command `firewall_guard_status` -> `FirewallGuardView { level, problems[], kernelDir }`. Not part of `HubSnapshot`. New direct dependency `plist` (already in the tree via Tauri, same version).

## Proof
Unit tests on synthetic plists for every level and problem, parsing run against the real files on the author's Mac (ignored test), `cargo test`, clippy, `npm run build`, browser check with the mock, independent review.
