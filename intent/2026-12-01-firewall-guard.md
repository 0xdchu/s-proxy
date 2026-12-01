# Intent: tell the user when the LuLu hard block is not actually in force

Owner request (2026-12-01): warn when LuLu is not running. The LuLu guide (`docs/firewall-lulu.md`) only protects while LuLu runs with BOTH approvals (system extension and network filter) and a block rule on the AdsPower kernel folder; on the author's Mac the menu said "LuLu: enabled" while nothing was filtered.

## What it checks (macOS only, read-only, no root, nothing is changed)
1. LuLu.app installed; the LuLu app and its extension process running.
2. LuLu's own "disabled" switch (`/Library/Objective-See/LuLu/preferences.plist`).
3. The network content filter really enabled in macOS (`/Library/Preferences/com.apple.networkextension.plist`, the entry whose data provider is `com.objective-see.lulu.extension`). This is the second approval that was missing.
4. A BLOCK rule (enabled, any address, any port) whose directory covers the AdsPower kernel folder (`~/Library/Application Support/adspower_global/cwd_global`) in `/Library/Objective-See/LuLu/rules.plist`.
5. No ALLOW rule inside that folder that could override the block (LuLu lets a program's own rule win a tie with a directory rule).

## Levels
`active` (all five hold), `problem` (something is definitely wrong; listed), `unknown` (could not read a file or the AdsPower folder is missing: never shown as active), `not_installed` (neutral, optional hint, dismissible), `not_applicable` (not macOS).

## Honesty rules
- It reads LuLu's configuration. It is NOT a live test: "active" means the configuration looks right. The wording says so and the guide's test (a profile with no proxy must not load pages) stays the proof.
- It never changes the protection level or the header pill, and never claims "protected".
- A file it cannot read or parse gives `unknown`, never `active`.

## Contract
New command `firewall_guard_status` -> `FirewallGuardView { level, problems[], kernelDir }`. Not part of `HubSnapshot`. New direct dependency `plist` (already in the tree via Tauri, same version).

## Proof
Unit tests on synthetic plists for every level and problem, parsing run against the real files on the author's Mac (ignored test), `cargo test`, clippy, `npm run build`, browser check with the mock, independent review.
