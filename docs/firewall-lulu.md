# Hard block: the AdsPower browser may only talk to 127.0.0.1 (LuLu, macOS)

s-proxy verifies the tunnel **before** a profile opens, but it cannot *force* the browser to use it. If AdsPower ignores the proxy that was assigned (a saved `proxyid`, a profile set to "no proxy"), the browser opens and can reach the internet with the host ISP IP until s-proxy notices. A per-app firewall closes that hole at the network layer: the browser kernel is allowed to reach only loopback (where s-proxy's SOCKS5 ports live), so a wrong proxy setting means **no connection**, not a leak. It also blocks WebRTC/STUN (UDP) from the browser.

This guide uses **LuLu** (free, open source, Objective-See). Little Snitch can do the same with its own rules; it is not covered here.

> Evidence level: written from LuLu's published source (GitHub `objective-see/LuLu`, `master`, read 2026-12-01) and from the AdsPower files on the author's Mac. LuLu was **not installed or run** while writing this, so button labels may differ slightly by LuLu version. Step 6 is a test you must run; do not trust the setup until it passes.

## What the source says (why these rules work)

- Rule lookup ranks matches: **exact** (address and port both set) > **partial** (address set, port `*`, or port set, address `*`) > **any** (`*:*`). So "allow `127.0.0.1` port `*`" (partial) beats "block `*:*`" (any).
- A port in a rule is a single value or `*`. There is **no port range**: you cannot write `10800-10899`. Allowing all loopback ports is the practical rule.
- LuLu has a preference **Allow localhost** (default on). When on, loopback connections are allowed for every app, so only the block rule is needed.
- **Directory rules** exist: a path ending in `/*` applies to every process whose path starts with that folder. That covers the browser, all its helpers and every kernel version in one rule.

## 1. Install LuLu

Download from https://objective-see.org/products/lulu.html (or `brew install --cask lulu`). Open it and approve the system extension: System Settings > Privacy & Security > allow the LuLu extension, and enable the LuLu network filter when macOS asks. Turn on "start at login" in LuLu's preferences. If macOS did not approve the extension, LuLu protects nothing.

## 2. Preferences

LuLu menu-bar icon > Settings. Keep **Allow localhost** on (loopback is what s-proxy uses). Leave "Block mode" off: it blocks every app without a rule and would break the rest of your Mac.

## 3. Find the browser kernel path

On the author's Mac (AdsPower Global):

```
/Applications/AdsPower Global.app                                   <- the AdsPower app itself (leave it alone)
~/Library/Application Support/adspower_global/cwd_global/chrome_157/SunBrowser.app   <- the browser kernel
~/Library/Application Support/adspower_global/cwd_global/chrome_157/chromedriver.app
```

Network connections come from `SunBrowser Helper` (the Chromium network process) inside `SunBrowser.app`, not from the main executable. The `157` changes when AdsPower updates its kernel, so block the parent folder:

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

1. **Direct profile must fail.** In AdsPower create a throwaway profile with *no proxy* and open it. Any website (try https://ipinfo.io) must fail to load (connection error or endless spinner), and LuLu's log shows blocked connections from SunBrowser. If the page loads, the rule is **not** working: stop and fix it.
2. **Profile via s-proxy must work.** Turn on a profile in s-proxy (or paste its SOCKS5 `127.0.0.1:<port>` into AdsPower). https://ipinfo.io must load and show the Surfshark country.
3. **WebRTC.** Open https://browserleaks.com/webrtc in that profile: no public IP of your ISP (VNPT) may appear.
4. Repeat test 1 after every AdsPower update.

## What this does not cover

- Only this Mac, and only while LuLu runs with its extension approved. If LuLu is quit or the extension is disabled, nothing is blocked.
- `AdsPower Global.app` itself is left unblocked (it needs the internet for its account and API); it does not browse the web for profiles.
- Other browsers, and other apps on the Mac, are not affected.
- "Allow localhost" lets the browser reach any local service, not just s-proxy's ports.
- DNS: with a SOCKS5 proxy the browser sends hostnames to the proxy; the block rule additionally stops the browser's own DNS (UDP) from leaving the Mac.
