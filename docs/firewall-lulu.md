# Hard block: the AdsPower browser may only talk to 127.0.0.1 (LuLu, macOS)

s-proxy verifies the tunnel **before** a profile opens, but it cannot *force* the browser to use it. If AdsPower ignores the proxy that was assigned (a saved `proxyid`, a profile set to "no proxy"), the browser opens and can reach the internet with the host ISP IP until s-proxy notices. A per-app firewall closes that hole at the network layer: the browser kernel is allowed to reach only loopback (where s-proxy's SOCKS5 ports live), so a wrong proxy setting means **no connection**, not a leak. It also blocks WebRTC/STUN (UDP) from the browser.

This guide uses **LuLu** (free, open source, Objective-See). Little Snitch can do the same with its own rules; it is not covered here.

> Evidence level: first written from LuLu's published source (GitHub `objective-see/LuLu`, `master`, read 2026-12-01), then **run on the author's Mac on 2026-12-01** (macOS 27.3, LuLu 4.6.0, AdsPower Global kernel `chrome_158`). Results: a profile with no proxy could not load any page (`ERR_INVALID_HANDLE`); a profile using s-proxy's `socks5://127.0.0.1:<port>` loaded pages, and its browser held only loopback connections (62 to the s-proxy port, none elsewhere). The IP ipinfo.io showed inside that browser (Indonesia / Jakarta) was identical to the exit IP measured through the s-proxy port from the shell, and browserleaks.com/webrtc reported "No Leak" with no local or public candidate. That WebRTC result cannot tell the firewall apart from AdsPower's own WebRTC setting: both would give it. Step 6 is still a test you must run on your own Mac; do not trust the setup until it passes.

## What the source says (why these rules work)

- Rule lookup ranks matches: **exact** (address and port both set) > **partial** (address set, port `*`, or port set, address `*`) > **any** (`*:*`). So "allow `127.0.0.1` port `*`" (partial) beats "block `*:*`" (any).
- A port in a rule is a single value or `*`. There is **no port range**: you cannot write `10800-10899`. Allowing all loopback ports is the practical rule.
- LuLu has a preference **Allow localhost** (default on). When on, loopback connections are allowed for every app, so only the block rule is needed.
- **Directory rules** exist: a path ending in `/*` applies to every process whose path starts with that folder. That covers the browser, all its helpers and every kernel version in one rule.

## 1. Install LuLu

Download from https://objective-see.org/products/lulu.html (or `brew install --cask lulu`). Open it and approve the system extension: System Settings > Privacy & Security > allow the LuLu extension, and enable the LuLu network filter when macOS asks. Turn on "start at login" in LuLu's preferences. If macOS did not approve the extension, LuLu protects nothing.

**There are two separate approvals**, and the second is easy to miss: (a) the system extension (System Settings > Privacy & Security), and (b) the prompt **"LuLu would like to filter network content"**. Until (b) is allowed, nothing is filtered even though the LuLu menu says "LuLu: enabled" (that label is LuLu's own switch, not proof). If a block test passes traffic, look for (b): System Settings > Login Items & Extensions > Network Extensions, or quit and reopen LuLu to make the prompt appear again. On the author's Mac the test below passed traffic until (b) was allowed, and blocked it right after.

## 2. Preferences

LuLu menu-bar icon > Settings. Keep **Allow localhost** on (loopback is what s-proxy uses). Leave "Block mode" off: it blocks every app without a rule and would break the rest of your Mac.

## 3. Find the browser kernel path

On the author's Mac (AdsPower Global):

```
/Applications/AdsPower Global.app                                   <- the AdsPower app itself (leave it alone)
~/Library/Application Support/adspower_global/cwd_global/chrome_157/SunBrowser.app   <- the browser kernel
~/Library/Application Support/adspower_global/cwd_global/chrome_157/chromedriver.app
```

Network connections come from `SunBrowser Helper` (the Chromium network process) inside `SunBrowser.app`, not from the main executable. The version number changes when AdsPower updates its kernel (it went from `chrome_157` to `chrome_158` while this guide was being tested), so block the parent folder:

```
/Users/<your-user>/Library/Application Support/adspower_global/cwd_global/*
```

To confirm on your Mac while a profile is open: `ps -axo command | grep -i "[S]unBrowser" | head -3` shows the real path.

## 4. Add the block rule

LuLu > Rules > `+` (add rule):

| Field | Value |
|---|---|
| Path | `/Users/<your-user>/Library/Application Support/adspower_global/cwd_global/*` |
| Remote address | `*` (any) |
| Remote port | `*` (any) |
| Action | **Block** |
| Duration | Permanent |

If this dialog refuses a path ending in `/*`: start a profile once, wait for LuLu's alert for `SunBrowser Helper`, choose **Block** with scope covering all endpoints, and repeat for each helper that alerts. That rule is bound to the kernel version, so it must be redone after AdsPower updates its kernel.

## 5. Only if "Allow localhost" is off

Add two **Allow** rules for the same path, remote port `*`: address `127.0.0.1`, and address `::1`.

## 6. Test it (required)

1. **Direct profile must fail.** In AdsPower create a throwaway profile with *no proxy* and open it. Any website (try https://ipinfo.io) must fail to load. The error Chrome shows when LuLu cuts the connection is **`ERR_INVALID_HANDLE`**. If the page loads, the rule is **not** working: stop and fix it (see the two approvals above).
   - `ERR_PROXY_CONNECTION_FAILED` is a different thing: the profile *has* a proxy and nothing answers there. Either s-proxy's tunnel for that port is not on, or the profile points to a proxy that is not on this Mac (a remote proxy is blocked too, silently, by design).
2. **Profile via s-proxy must work.** Turn on a profile in s-proxy (or paste its SOCKS5 `127.0.0.1:<port>` into AdsPower). https://ipinfo.io must load and show the Surfshark country.
3. **WebRTC.** Open https://browserleaks.com/webrtc in that profile: no public IP of your ISP (VNPT) may appear.
4. Repeat test 1 after every AdsPower update.

## What LuLu will and will not ask

- With "Allow installed" on (the default), programs that were installed **before** LuLu, such as an older `wireproxy`, are allowed automatically and LuLu does not ask. A program installed after LuLu (a fresh s-proxy) makes LuLu ask: choose **Allow** for `s-proxy` and `wireproxy`, or the tunnel cannot reach Surfshark.
- LuLu never asks about the AdsPower kernel folder: the block rule matches first. If an alert about `SunBrowser` does appear, the rule is not matching; do not click Allow.
- A browser connection to a remote proxy or any website is cut without a prompt. That is the point.

## How to test the rule without an AdsPower account

The browser kernel's launcher refuses to run outside AdsPower (exit 255), and a copied system `curl` is killed by macOS (exit 137), so neither tests anything. Compile a tiny program that tries one TCP connect, put it in a temporary subfolder of `cwd_global`, run it, then delete the folder: connecting to `127.0.0.1` must succeed and connecting to an internet IP must fail (`Bad file descriptor`). Compare with a normal process (for example `python3`) that must still connect. Do not conclude anything from a run that exits without output.

## s-proxy warns you when the block is not in force (macOS)

The Profile and Security screens show a banner built from LuLu's own files (read-only): LuLu's firewall extension running, LuLu not switched off, the macOS network filter approved, a permanent block rule for the AdsPower kernel folder, no allow list, and no Allow rule that could override the block. It is a **configuration check, not a live test**: it can miss a LuLu option it does not model, so keep running test 1. If you never added the block rule you only get a dismissible hint.

What the guard does **not** see (LuLu behaviours it cannot model, so "on" can still be wrong; this is why test 1 stays the proof):
- LuLu lets **every** flow through while another macOS user is the console user (fast user switching), and when it cannot inspect a process it fails open.
- It does not model every rule LuLu can hold. To stay safe it counts any enabled Allow rule that could reach the browser against you (a program inside the folder, a rule stored under the browser's signing key, a parent folder, a global rule with a specific address or port, any "process + kids" rule, a regex address), so it can warn about rules that would in fact do nothing.
- If you had the block working and LuLu, the rule or the AdsPower folder later disappears, the banner turns into a warning. That memory lives in the app's browser storage (not in `state.json`), so clearing it, or a different build of the app, makes the guard forget that you relied on the block and show only the quiet hint.

## What this does not cover

- Only this Mac, and only while LuLu runs with its extension **and** network filter approved. If LuLu is quit, disabled (menu "Disable"), or the filter permission is revoked, nothing is blocked. Before running real profiles, repeat test 1.
- `AdsPower Global.app` itself is left unblocked (it needs the internet for its account and API); it does not browse the web for profiles.
- Other browsers, and other apps on the Mac, are not affected.
- "Allow localhost" lets the browser reach any local service, not just s-proxy's ports.
- DNS: with a SOCKS5 proxy the browser sends hostnames to the proxy, so it needs no local DNS. LuLu's "Allow DNS traffic" setting is on by default and lets the system resolver's DNS through on behalf of a blocked program, so the block does not stop every DNS query; turn that setting off if you want it strict (untested here).
