# s-proxy — Hybrid Surfshark VPN Proxy Hub for antidetect browsers (AdsPower, GoLogin) on Windows & macOS

A Tauri 2 tray-first application that turns Surfshark VPN into local SOCKS5/HTTP proxy endpoints (`127.0.0.1:<port>`) and synchronizes them directly to GoLogin browser profiles. Designed for cross-platform Windows and macOS environments.

## Overview of Modes

1. **Adapter Bridge Mode (`127.0.0.1:10800`)**
   - Binds directly to Surfshark's active network adapter IP (`IP_UNICAST_IF` on Windows via Wintun/OpenVPN or `IP_BOUND_IF` on macOS via `utun` NetworkExtension interfaces detected via `ifconfig -v` & `netstat`) + tunnel DNS.
   - Features a fail-closed kill-switch, ignoring non-Surfshark adapters and virtual network interfaces such as NetBird (`wt0`).

2. **Multi-Proxy Userspace WireGuard Mode (`127.0.0.1:10801+`)**
   - Parses Surfshark's local catalog entries (`general_locations.dat`, `static_locations.dat`, or macOS `/Applications/Surfshark.app/Contents/Resources/clusters.json`).
   - Spawns parallel userspace WireGuard proxy slots via `wireproxy` (with Darwin arm64/amd64 and Windows auto-installer support) so multiple GoLogin browser profiles can operate simultaneously across different country IPs.

## Profile-first flow (default screen)

Pick a profile, pick a country, press **Bật**. Slots, ports and tunnels are an internal detail; the technical screens live under **Nâng cao**.

1. Open the AdsPower app (Local API on). s-proxy connects on launch and lists your profiles.
2. Choose a country for a profile (the server is remembered: the IP stays fixed for that profile).
3. Press **Bật**. s-proxy runs five steps in a fixed order and shows "Bước n/5":
   `Preflight -> Tunnel -> VerifyIp -> AssignProxy -> OpenProfile`.

Guarantees (fail-closed):

- The profile is **never opened** before its exit IP is verified as a public address different from your ISP IP.
- If the exit leaks or cannot be read, up to 2 other servers of the same country are tried, then the run stops and the profile stays closed.
- After opening, s-proxy requires real traffic from the profile on its local proxy within 25 s. This is **detection after the fact**: AdsPower's API cannot read a profile's proxy back, so a profile that keeps its own saved `proxyid` could browse on that route for up to ~25 s before s-proxy closes it. Verify this on your own AdsPower profiles.
- Providers that cannot open profiles (GoLogin) are shown as "unverified", never "protected".
- WebRTC and DNS **inside the browser profile** are controlled by AdsPower: set the profile's WebRTC to Replace/Disable.

Design: `intent/2026-11-30-profile-first-flow.md` (what/why) and `.plan.md` (user flow, architecture, sequences, proof).

### Manual mode (no antidetect-browser API)

AdsPower's Local API is paid-only. Switch the Profile screen to **Thủ công / Manual**: add a profile (name + country), press **Bật** (tunnel + exit-IP check), then copy `socks5://127.0.0.1:<port>` into the browser profile's proxy settings by hand. s-proxy cannot prove that profile uses it, so the header never says "protected" in this mode; check the IP on `ipinfo.io` after opening the profile. Removing a manual profile only unlinks its slot; its port may be reused by the next profile of the same country, so update the proxy of the removed profile in your browser.

## Install on macOS (Apple Silicon)

The app is ad-hoc signed, not notarized (no Apple Developer ID). A DMG downloaded in a browser carries the quarantine flag and macOS reports "s-proxy is damaged". Install with `curl` instead, which sets no quarantine flag:

```bash
curl -fsSL https://github.com/0xdchu/s-proxy/releases/latest/download/install.sh | bash
```

The script (`scripts/install-macos.sh`) downloads the latest DMG, copies the app to `/Applications` and verifies its signature. It never uses `sudo`. Pin a version with `S_PROXY_VERSION=1.6.0`. Quit s-proxy first if it is running. Windows: use the `.exe`/`.msi` on the release page.

## Hard block with a firewall (recommended on macOS)

s-proxy verifies the tunnel before a profile opens but cannot force the browser to use it. To make a wrong proxy setting produce *no connection* instead of a leak, restrict the AdsPower browser kernel to loopback with a per-app firewall. Step-by-step for LuLu, with the evidence level and a test you must run: `docs/firewall-lulu.md`.

## UI stack

React 19 + TypeScript with Radix Primitives (Dialog/AlertDialog, Select, Tooltip, Toast, Switch, ToggleGroup, Progress, Collapsible), Radix Colors and Radix Icons, plain CSS files. English only for now. The UI only renders the `HubSnapshot` the Rust backend returns and invokes commands (`src/api.ts` is the single place that calls the backend). See `docs/UI.md` (components, rules, how to check a screen) and `docs/UI-port-brief.md`.

Check the UI without the app: `npm run build && node dev/serve.mjs` serves the production bundle with the Tauri CSP and a fake backend at http://localhost:4173 (`?provider=adspower|manual|gologin`, `fail=1`, `empty=1`, `setup=0`; `window.__csp` lists CSP violations, `window.__log` the invoked commands).

## Build & Verify Commands

- **Rust Unit Tests**: `cargo test --manifest-path src-tauri/Cargo.toml`
- **Clippy Lint**: `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
- **Frontend Build**: `npm run build`
- **Tauri Package**: `npm run tauri build` (`.app`/`.dmg` on macOS, NSIS/MSI on Windows)
