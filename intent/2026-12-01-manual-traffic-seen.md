# Intent: "traffic seen" for profiles the app cannot open (Manual, GoLogin)

Owner request (2026-12-01): in manual mode s-proxy "cannot tell whether the profile really uses this proxy". Show whether traffic actually reaches the tunnel.

## Why
AdsPower profiles are proven at start (a new connection on the slot's port within 25 s, else the profile is closed). Manual and GoLogin profiles are opened by the user, so nothing proves the browser uses the proxy. s-proxy already counts connections per local proxy port.

## What it shows (only when the profile is On and the provider cannot open it)
- **Waiting**: turned on less than 30 s ago, no connection since. "Waiting for traffic. Open the profile and use the proxy shown."
- **Seen**: at least one connection reached the tunnel since turn-on: count and "last N s ago".
- **Silent**: 30 s or more with no connection since turn-on. Amber warning: "No traffic yet. Is the profile open and set to this proxy?"

## Rules
- The baseline is taken when the run becomes On, i.e. after s-proxy's own exit-IP verification (which also uses the port). Only later connections count.
- It is evidence, not proof: one connection can be AdsPower's "Check proxy" button, and it says nothing about WebRTC/DNS or other connections. The UI says so in a tooltip. It never turns Manual into "protected"; the protection level is unchanged.
- Silent is a warning only. It does not stop anything, change the protection level or touch the tunnel.
- AdsPower-with-API profiles do not show it (already proven at open; idle would look like a false alarm).
- Not persisted; resets when the profile is turned off. No new dependency, no state.json change.

## Contract change
`ProfileCardView.traffic: Option<TrafficView> { level: waiting|seen|silent, connections, lastSeenSecs?, onForSecs }`; `ProxyMetrics.last_connection_ms`; `ProfileRun.{traffic_baseline,on_since_ms}`.

## Proof
Unit tests for the level computation (baseline excluded, restart, clock skew, last-seen older than turn-on), card test (only when On and cannot open), `cargo test`, clippy, `npm run build`, browser check with the mock for all three levels, independent review.
