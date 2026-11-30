//! AdsPower Local API client (`http://127.0.0.1:50325`).
//!
//! Operations used by the hub: list profiles, rebind a profile's proxy to a
//! local s-proxy slot, and open/close/check a profile's browser. Everything goes
//! through the AdsPower desktop app on the same machine, so no secret leaves
//! the host.
//!
//! Docs: https://localapi-doc-en.adspower.com/ (`/status`, `/api/v1/user/list`,
//! `/api/v1/user/update`, `/api/v1/browser/{start,stop,active}`). Rate limit is
//! conservative: every call in this file goes through one process-wide gate
//! that keeps at least 1.1 s between two AdsPower requests.

use crate::browser_profiles::BrowserProfileSummary;
use crate::gologin::run_curl_with_config;
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub const DEFAULT_ADSPOWER_API_BASE: &str = "http://127.0.0.1:50325";
const PAGE_SIZE: usize = 100;
const MAX_PAGES: usize = 50;
const REQUEST_GAP: Duration = Duration::from_millis(1100);

/// Keeps a minimum gap between consecutive calls, across threads.
struct RateGate {
    min_gap: Duration,
    last_call: Mutex<Option<Instant>>,
}

impl RateGate {
    const fn new(min_gap: Duration) -> Self {
        Self { min_gap, last_call: Mutex::new(None) }
    }

    /// Blocks until `min_gap` has passed since the previous call, then records this one.
    /// The lock is held while sleeping, so concurrent callers are serialized (not strictly FIFO).
    /// The gap is measured between request starts, which is what AdsPower's limit counts.
    fn wait_for_turn(&self) {
        let mut last = self.last_call.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(prev) = *last {
            let elapsed = prev.elapsed();
            if elapsed < self.min_gap {
                std::thread::sleep(self.min_gap - elapsed);
            }
        }
        *last = Some(Instant::now());
    }
}

/// Shared by EVERY AdsPower network call in this file.
static ADSPOWER_GATE: RateGate = RateGate::new(REQUEST_GAP);

/// The API key is sent in a header, so the base URL must stay on this machine.
/// Only `127.0.0.1` and `localhost` are accepted; any other name (incl.
/// `local.adspower.net`) is rejected on purpose: a hijacked lookup would
/// otherwise forward the key to a remote host.
pub fn validate_api_base(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Ok(DEFAULT_ADSPOWER_API_BASE.to_string());
    }
    let rest = trimmed
        .strip_prefix("http://")
        .ok_or_else(|| "AdsPower API address must start with http://".to_string())?;
    let (host, port) = match rest.split_once(':') {
        Some((h, p)) => (h, Some(p)),
        None => (rest, None),
    };
    if host != "127.0.0.1" && host != "localhost" {
        return Err(
            "AdsPower API address must be 127.0.0.1 or localhost (e.g. http://127.0.0.1:50325)"
                .to_string(),
        );
    }
    if let Some(p) = port {
        let n: u16 = p
            .parse()
            .map_err(|_| "AdsPower API port is not a valid number".to_string())?;
        if n < 1024 {
            return Err("AdsPower API port must be 1024-65535".to_string());
        }
    }
    Ok(trimmed.to_string())
}

fn validate_api_key(key: &str) -> Result<&str, String> {
    let clean = key.trim();
    if clean.chars().any(|c| c == '\r' || c == '\n' || c == '"' || c == '\\') {
        return Err("AdsPower API key contains invalid characters".to_string());
    }
    Ok(clean)
}

fn validate_profile_id(id: &str) -> Result<&str, String> {
    let clean = id.trim();
    if clean.is_empty()
        || !clean
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Invalid AdsPower profile ID".to_string());
    }
    Ok(clean)
}

/// `POST /api/v1/user/update` body that touches ONLY the proxy.
/// `fingerprint_config` is deliberately omitted so fingerprint settings stay as is.
/// `none` is refused: a profile without proxy would egress via the host ISP.
pub fn build_adspower_proxy_update_payload(
    profile_id: &str,
    mode: &str,
    host: &str,
    port: u16,
) -> Result<String, String> {
    let id = validate_profile_id(profile_id)?;
    let proxy_type = match mode.trim().to_ascii_lowercase().as_str() {
        "socks5" => "socks5",
        "http" => "http",
        "none" => {
            return Err(
                "Refusing to set an AdsPower profile to 'no proxy': it would leak the host ISP IP"
                    .to_string(),
            )
        }
        other => return Err(format!("Unsupported AdsPower proxy mode: {other}")),
    };
    let host = host.trim();
    if host != "127.0.0.1" {
        return Err("AdsPower profiles must point at the loopback proxy 127.0.0.1".to_string());
    }
    if port < 1024 {
        return Err(format!("Invalid proxy port for AdsPower: {port}"));
    }
    let payload = serde_json::json!({
        "user_id": id,
        "user_proxy_config": {
            "proxy_soft": "other",
            "proxy_type": proxy_type,
            "proxy_host": host,
            "proxy_port": port.to_string(),
            "proxy_user": "",
            "proxy_password": ""
        }
    });
    serde_json::to_string(&payload).map_err(|e| format!("Failed to serialize AdsPower payload: {e}"))
}

fn api_result_ok(raw: &str) -> Result<serde_json::Value, String> {
    let root: serde_json::Value =
        serde_json::from_str(raw).map_err(|e| format!("Invalid AdsPower JSON response: {e}"))?;
    let code = root.get("code").and_then(|v| v.as_i64()).unwrap_or(-1);
    if code != 0 {
        let msg = root.get("msg").and_then(|v| v.as_str()).unwrap_or("unknown error");
        return Err(format!("AdsPower API error (code {code}): {msg}"));
    }
    Ok(root)
}

pub fn parse_adspower_profiles_page(raw: &str) -> Result<Vec<BrowserProfileSummary>, String> {
    let root = api_result_ok(raw)?;
    let list = root
        .get("data")
        .and_then(|d| d.get("list"))
        .and_then(|l| l.as_array())
        .ok_or_else(|| "Unexpected AdsPower profiles response shape".to_string())?;

    let mut out = Vec::with_capacity(list.len());
    for item in list {
        let id = item.get("user_id").and_then(|v| v.as_str()).unwrap_or("").trim();
        if id.is_empty() {
            continue;
        }
        let name = item
            .get("name")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| {
                let serial = item.get("serial_number").and_then(|v| v.as_str()).unwrap_or(id);
                format!("Profile {serial}")
            });
        out.push(BrowserProfileSummary {
            id: id.to_string(),
            name,
            os: String::new(),
            // The list endpoint only reports the exit IP, not the configured proxy.
            proxy_mode: "unknown".to_string(),
            proxy_host: String::new(),
            proxy_port: 0,
        });
    }
    Ok(out)
}

fn unreachable_hint(base: &str, err: &str) -> String {
    format!(
        "Cannot reach AdsPower Local API at {base}: {err}. Open the AdsPower app and make sure the Local API is enabled (AdsPower only offers it on paid plans)."
    )
}

/// Waits for the shared rate gate, then runs one curl config against the Local API.
fn gated_curl(base: &str, cfg: &str) -> Result<String, String> {
    ADSPOWER_GATE.wait_for_turn();
    run_curl_with_config(cfg, &["--fail-with-body"]).map_err(|e| unreachable_hint(base, &e))
}

fn auth_header_line(key: &str) -> String {
    if key.is_empty() {
        String::new()
    } else {
        format!("header = \"Authorization: Bearer {key}\"\n")
    }
}

fn get_config(url: &str, key: &str) -> String {
    format!(
        "url = \"{url}\"\n\
         noproxy = \"*\"\n\
         {auth}\
         header = \"User-Agent: s-proxy\"\n",
        auth = auth_header_line(key)
    )
}

fn build_status_url(base: &str) -> String {
    format!("{base}/status")
}

fn build_browser_active_url(base: &str, profile_id: &str) -> Result<String, String> {
    let id = validate_profile_id(profile_id)?;
    Ok(format!("{base}/api/v1/browser/active?user_id={id}"))
}

fn build_browser_start_url(base: &str, profile_id: &str) -> Result<String, String> {
    let id = validate_profile_id(profile_id)?;
    Ok(format!("{base}/api/v1/browser/start?user_id={id}"))
}

fn build_browser_stop_url(base: &str, profile_id: &str) -> Result<String, String> {
    let id = validate_profile_id(profile_id)?;
    Ok(format!("{base}/api/v1/browser/stop?user_id={id}"))
}

/// `{"code":0,"data":{"status":"Active"|"Inactive"},"msg":"success"}` -> `true` only for `Active`.
pub fn parse_browser_active(raw: &str) -> Result<bool, String> {
    let root = api_result_ok(raw)?;
    let status = root
        .get("data")
        .and_then(|d| d.get("status"))
        .and_then(|s| s.as_str())
        .ok_or_else(|| "Unexpected AdsPower browser status response shape".to_string())?;
    // "Closed" must be certain (flow invariant: the profile is closed before its proxy is
    // changed), so anything but the two documented values is an error, not "closed".
    match status {
        "Active" => Ok(true),
        "Inactive" => Ok(false),
        other => Err(format!("Unexpected AdsPower browser status: {other:?}")),
    }
}

pub fn fetch_adspower_profiles_blocking(
    api_base: &str,
    api_key: &str,
) -> Result<Vec<BrowserProfileSummary>, String> {
    let base = validate_api_base(api_base)?;
    let key = validate_api_key(api_key)?;

    let mut all = Vec::new();
    for page in 1..=MAX_PAGES {
        let cfg = get_config(
            &format!("{base}/api/v1/user/list?page={page}&page_size={PAGE_SIZE}"),
            key,
        );
        let raw = gated_curl(&base, &cfg)?;
        let batch = parse_adspower_profiles_page(&raw)?;
        let batch_len = batch.len();
        all.extend(batch);
        if batch_len < PAGE_SIZE {
            break;
        }
    }
    Ok(all)
}

pub fn update_adspower_profile_proxy_blocking(
    api_base: &str,
    api_key: &str,
    profile_id: &str,
    mode: &str,
    host: &str,
    port: u16,
) -> Result<(), String> {
    let base = validate_api_base(api_base)?;
    let key = validate_api_key(api_key)?;
    let payload = build_adspower_proxy_update_payload(profile_id, mode, host, port)?;
    let escaped = payload.replace('\\', "\\\\").replace('"', "\\\"");
    let auth = auth_header_line(key);
    let cfg = format!(
        "url = \"{base}/api/v1/user/update\"\n\
         request = \"POST\"\n\
         noproxy = \"*\"\n\
         {auth}\
         header = \"Content-Type: application/json\"\n\
         header = \"User-Agent: s-proxy\"\n\
         data = \"{escaped}\"\n"
    );
    let raw = gated_curl(&base, &cfg)?;
    api_result_ok(&raw).map(|_| ())
}

/// `GET /status`: the Local API is up (and the key, if any, is accepted).
pub fn adspower_status_blocking(api_base: &str, api_key: &str) -> Result<(), String> {
    let base = validate_api_base(api_base)?;
    let key = validate_api_key(api_key)?;
    let cfg = get_config(&build_status_url(&base), key);
    let raw = gated_curl(&base, &cfg)?;
    api_result_ok(&raw).map(|_| ())
}

/// `GET /api/v1/browser/active`: is the profile's browser currently running?
pub fn adspower_browser_active_blocking(
    api_base: &str,
    api_key: &str,
    profile_id: &str,
) -> Result<bool, String> {
    let base = validate_api_base(api_base)?;
    let key = validate_api_key(api_key)?;
    let url = build_browser_active_url(&base, profile_id)?;
    let raw = gated_curl(&base, &get_config(&url, key))?;
    parse_browser_active(&raw)
}

/// `GET /api/v1/browser/start`: opens the profile's browser, no extra flags.
pub fn open_adspower_browser_blocking(
    api_base: &str,
    api_key: &str,
    profile_id: &str,
) -> Result<(), String> {
    let base = validate_api_base(api_base)?;
    let key = validate_api_key(api_key)?;
    let url = build_browser_start_url(&base, profile_id)?;
    // Launching a browser is slower than a plain API call: allow 45 s (later --max-time wins).
    ADSPOWER_GATE.wait_for_turn();
    let raw = run_curl_with_config(&get_config(&url, key), &["--fail-with-body", "--max-time", "45"])
        .map_err(|e| unreachable_hint(&base, &e))?;
    api_result_ok(&raw).map(|_| ())
}

/// `GET /api/v1/browser/stop`: closes the profile's browser.
pub fn close_adspower_browser_blocking(
    api_base: &str,
    api_key: &str,
    profile_id: &str,
) -> Result<(), String> {
    let base = validate_api_base(api_base)?;
    let key = validate_api_key(api_key)?;
    let url = build_browser_stop_url(&base, profile_id)?;
    let raw = gated_curl(&base, &get_config(&url, key))?;
    api_result_ok(&raw).map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn payload_touches_only_proxy_and_never_fingerprint() {
        let json = build_adspower_proxy_update_payload("h1yynkm", "socks5", "127.0.0.1", 10801).unwrap();
        let v: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert_eq!(v["user_id"], "h1yynkm");
        assert_eq!(v["user_proxy_config"]["proxy_soft"], "other");
        assert_eq!(v["user_proxy_config"]["proxy_type"], "socks5");
        assert_eq!(v["user_proxy_config"]["proxy_host"], "127.0.0.1");
        assert_eq!(v["user_proxy_config"]["proxy_port"], "10801");
        assert!(v.get("fingerprint_config").is_none());
        assert_eq!(v.as_object().unwrap().len(), 2);
    }

    #[test]
    fn refuses_no_proxy_and_non_loopback() {
        assert!(build_adspower_proxy_update_payload("abc", "none", "127.0.0.1", 10801).is_err());
        assert!(build_adspower_proxy_update_payload("abc", "socks5", "10.0.0.5", 10801).is_err());
        assert!(build_adspower_proxy_update_payload("abc", "socks5", "127.0.0.1", 80).is_err());
        assert!(build_adspower_proxy_update_payload("a\"b", "socks5", "127.0.0.1", 10801).is_err());
        assert!(build_adspower_proxy_update_payload("", "socks5", "127.0.0.1", 10801).is_err());
    }

    #[test]
    fn api_base_must_be_loopback() {
        assert_eq!(validate_api_base("").unwrap(), DEFAULT_ADSPOWER_API_BASE);
        assert_eq!(validate_api_base("http://localhost:50325/").unwrap(), "http://localhost:50325");
        assert!(validate_api_base("http://127.0.0.1").is_ok());
        assert!(validate_api_base("http://local.adspower.net:50325").is_err());
        assert!(validate_api_base("http://evil.example:50325").is_err());
        assert!(validate_api_base("https://127.0.0.1:50325").is_err());
        assert!(validate_api_base("http://127.0.0.1:abc").is_err());
        assert!(validate_api_base("http://127.0.0.1:80").is_err());
    }

    #[test]
    fn parses_profile_list_page() {
        let sample = r#"{"code":0,"data":{"list":[
            {"serial_number":"7","user_id":"k12abc","name":"Shop US","ip":"1.2.3.4"},
            {"serial_number":"8","user_id":"k12abd","name":""},
            {"serial_number":"9","name":"no id"}
        ],"page":1,"page_size":100},"msg":"Success"}"#;
        let list = parse_adspower_profiles_page(sample).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].id, "k12abc");
        assert_eq!(list[0].name, "Shop US");
        assert_eq!(list[1].name, "Profile 8");
    }

    #[test]
    fn surfaces_api_error_code() {
        let err = parse_adspower_profiles_page(r#"{"code":-1,"msg":"API key invalid"}"#).unwrap_err();
        assert!(err.contains("API key invalid"));
        assert!(api_result_ok(r#"{"code":0,"data":{},"msg":"Success"}"#).is_ok());
    }

    #[test]
    fn adspower_rate_gate_spaces_calls() {
        let gap = Duration::from_millis(40);
        let gate = RateGate::new(gap);
        gate.wait_for_turn();
        let first = Instant::now();
        gate.wait_for_turn();
        assert!(first.elapsed() >= gap - Duration::from_millis(1));
        let second = Instant::now();
        gate.wait_for_turn();
        assert!(second.elapsed() >= gap - Duration::from_millis(1));
    }

    #[test]
    fn browser_urls_are_built_for_valid_ids() {
        let base = "http://127.0.0.1:50325";
        assert_eq!(build_status_url(base), "http://127.0.0.1:50325/status");
        assert_eq!(
            build_browser_active_url(base, " k12abc ").unwrap(),
            "http://127.0.0.1:50325/api/v1/browser/active?user_id=k12abc"
        );
        assert_eq!(
            build_browser_start_url(base, "k_1-b").unwrap(),
            "http://127.0.0.1:50325/api/v1/browser/start?user_id=k_1-b"
        );
        assert_eq!(
            build_browser_stop_url(base, "k12abc").unwrap(),
            "http://127.0.0.1:50325/api/v1/browser/stop?user_id=k12abc"
        );
    }

    #[test]
    fn browser_urls_reject_bad_profile_ids() {
        let base = "http://127.0.0.1:50325";
        for bad in ["a\"b", "a\nb", "a\rb", "a/b", "a\\b", "a b", "a&x=1", "a?b", ""] {
            assert!(build_browser_active_url(base, bad).is_err(), "active accepted {bad:?}");
            assert!(build_browser_start_url(base, bad).is_err(), "start accepted {bad:?}");
            assert!(build_browser_stop_url(base, bad).is_err(), "stop accepted {bad:?}");
        }
    }

    #[test]
    fn parses_browser_active_status() {
        let active = r#"{"code":0,"data":{"status":"Active","ws":{}},"msg":"success"}"#;
        let inactive = r#"{"code":0,"data":{"status":"Inactive"},"msg":"success"}"#;
        assert!(parse_browser_active(active).unwrap());
        assert!(!parse_browser_active(inactive).unwrap());
        assert!(parse_browser_active(r#"{"code":0,"data":{},"msg":"success"}"#).is_err());
        let err = parse_browser_active(r#"{"code":-1,"data":{},"msg":"failed"}"#).unwrap_err();
        assert!(err.contains("failed") && err.contains("-1"));
    }

    #[test]
    fn browser_active_status_is_strict() {
        assert_eq!(parse_browser_active(r#"{"code":0,"data":{"status":"Active"},"msg":"success"}"#), Ok(true));
        assert_eq!(parse_browser_active(r#"{"code":0,"data":{"status":"Inactive"},"msg":"success"}"#), Ok(false));
        for bad in ["active", "Starting", "", "inactive"] {
            let raw = format!(r#"{{"code":0,"data":{{"status":"{bad}"}},"msg":"success"}}"#);
            assert!(parse_browser_active(&raw).is_err(), "{bad:?} must not read as closed");
        }
        assert!(parse_browser_active(r#"{"code":0,"data":{},"msg":"success"}"#).is_err());
    }
}
