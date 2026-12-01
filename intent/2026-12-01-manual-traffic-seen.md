# Intent: "traffic seen" for profiles the app cannot open (Manual, GoLogin)

Owner request (2026-12-01): in manual mode s-proxy "cannot tell whether the profile really uses this proxy". Show whether traffic actually reaches the tunnel.

## Why
AdsPower profiles are proven at start (a new connection on the slot's port within 25 s, else the profile is closed). Manual and GoLogin profiles are opened by the user, so nothing proves the browser uses the proxy. s-proxy already counts connections per local proxy port.

## What it shows (only when the profile is On and the provider cannot open it)
- **Waiting**: turned on less than 30 s ago, no connection since. "Waiting for traffic. Open the profile and use the proxy shown."
- **Seen**: at least one connection reached this proxy's port since turn-on: the count. Neutral tone, never a green "success".
- **Silent**: 30 s or more with no connection since turn-on. Amber warning: "No traffic yet. Is the profile open and set to this proxy?"

## Rules
- Only connections that are not s-proxy's own count. While s-proxy sends its own requests through a port (the start-up verification, the user's "Check IP" button) a *window* is open (`ProxyMetrics::begin/end_internal_check`, ended by a drop guard even on panic): the external count is **frozen** for the whole window and everything accepted during it is booked as internal when the last overlapping check ends. A check therefore cannot look like the browser, neither while it runs nor afterwards. A real browser connection in the same window is hidden too: that can only delay or hide traffic (false "waiting/silent", or a false ProxyNotUsed that closes the profile), never invent it. The same external count feeds AdsPower's start-up proof of use.
- The baseline (external count) is taken when the run becomes On, in `finish_start`, under the same hub lock as the state change.
- A restarted tunnel gets new counters from zero; the baseline remembers the counters' unique id (`ProxyMetrics::id`, from a global counter, not an address that could be reused) and is ignored for new ones.
- The grace period uses the monotonic clock (`Instant`), not the wall clock.
- Known limit: if the tunnel restarts while a "Check IP" is running, that check's later attempts reach the new listener and can show a brief false "seen" on the card (the AdsPower wait is unaffected: new counters start below its baseline).
- Connections made before turn-on (a browser that was already open) are folded into the baseline and not counted; such a profile can show "silent" until it connects again.
- It is evidence, not proof: one connection can be AdsPower's "Check proxy" button, and it says nothing about WebRTC/DNS or other connections. The UI says so in a tooltip. It never turns Manual into "protected"; the protection level is unchanged.
- Silent is a warning only. It does not stop anything, change the protection level or touch the tunnel.
- AdsPower-with-API profiles do not show it (already proven at open; idle would look like a false alarm).
- Not persisted; resets when the profile is turned off. No new dependency, no state.json change.

## Contract change
`ProfileCardView.traffic: Option<TrafficView> { level: waiting|seen|silent, connections, onForSecs }`; `ProxyMetrics.internal_connections`; `ProfileRun.{traffic_baseline,on_since,traffic_source}`. No "last seen" time (it could not tell our own checks from the browser's).

## Proof
Unit tests for the level computation (baseline excluded, restart, clock skew, last-seen older than turn-on), card test (only when On and cannot open), `cargo test`, clippy, `npm run build`, browser check with the mock for all three levels, independent review.
