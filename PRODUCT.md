# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Tauri 2 desktop app: a webview with vanilla TS/CSS; macOS used daily, Windows also supported.)

## Users

Professional MMO operators: about 20 years in the trade, 1-5 AdsPower profiles on macOS, each profile is one account that needs one fixed country IP through Surfshark and must never show the host ISP IP (VNPT). They do not want to learn technical concepts (slot, port, tunnel, adapter, wireproxy); they want to pick a country and press on, the way Surfshark works. Confirmed by the owner on 2026-11-30 after v1.3.0 left them unable to tell what to click.

## Product Purpose

s-proxy turns Surfshark WireGuard servers into local proxy endpoints and binds each antidetect-browser profile to its own country. Success: from opening the app to a profile running on the right country IP takes three actions (choose profile, choose country, press on), with no documentation, and a leak of the host ISP IP is impossible by construction.

## Positioning

The only tool that gives each antidetect profile its own Surfshark country at once, locally, with a hard fail-closed guarantee: a profile is never opened before its exit IP is verified and proven to go through the tunnel.

## Operating Context

Runs on the operator's own machine next to the AdsPower app (Local API on 127.0.0.1:50325, rate limit about 1 request/second). Surfshark WireGuard key and the wireproxy binary are prerequisites. Profiles are opened and closed through AdsPower's Local API. Antidetect provider is pluggable: AdsPower now; Dolphin Anty, Multilogin, GemLogin later.

## Capabilities and Constraints

- Fixed IP per profile (country and server are remembered); changing country is explicit.
- Fail-closed: never egress via host Wi-Fi/Ethernet; DNS resolves through the tunnel; bind 127.0.0.1; ports 10800..10899.
- All networking and provider calls live in Rust; the frontend only renders `HubSnapshot` and invokes commands. No UI framework, no state library, no new dependencies.
- Technical screens (slots, catalog, providers, status, settings) are kept under "Nâng cao".
- English-only UI for now (owner decision 2026-11-30: Vietnamese removed, to be added back when needed).
- WebRTC/DNS inside the browser profile are controlled by the antidetect browser, not by s-proxy.
- Undecided: confirm-on-quit when profiles are running; Intel Mac build; app notarization.

## Brand Commitments

Existing look is binding for this work: light white/grey surfaces, blue accent (#3B7BF6), Inter, dark right-hand deck, Surfshark-like clarity. Extend it; do not replace it.

## Evidence on Hand

Real usage feedback from the owner (2026-11-30). Intent and plan: `intent/2026-11-30-profile-first-flow.md` and `.plan.md`. No customers, testimonials or benchmarks exist; none may be invented.

## Product Principles

1. One obvious action per row: the screen answers "what do I click" without reading.
2. Status is never ambiguous: every profile shows off / starting (step n of m) / on / error, in words and colour, and one header indicator tells whether everything is protected.
3. Say what happened and what to do, in one sentence; never expose slot, port, adapter or tunnel jargon on the main screen.
4. Fail closed and show it: when something cannot be proven safe, the app stops and says why instead of looking fine.
5. Technical depth stays available but out of the way.
