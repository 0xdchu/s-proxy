//! AdsPower Local API client (`http://127.0.0.1:50325`).
//!
//! Only two operations are needed by the hub: list profiles and rebind a
//! profile's proxy to a local s-proxy slot. Everything goes through the
//! AdsPower desktop app on the same machine, so no secret leaves the host.
//!
//! Docs: https://localapi-doc-en.adspower.com/ (`/api/v1/user/list`,
//! `/api/v1/user/update`). Rate limit is conservative (1 request/second).

use crate::browser_profiles::BrowserProfileSummary;
use crate::gologin::run_curl_with_config;
use std::time::Duration;

pub const DEFAULT_ADSPOWER_API_BASE: &str = "http://127.0.0.1:50325";
const PAGE_SIZE: usize = 100;
const MAX_PAGES: usize = 50;
const REQUEST_GAP: Duration = Duration::from_millis(1100);

/// The API key is sent in a header, so the base URL must stay on this machine.
/// DNS names (incl. `local.adspower.net`) are rejected on purpose: a hijacked
/// lookup would otherwise forward the key to a remote host.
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
        "Cannot reach AdsPower Local API at {base}: {err}. Open the AdsPower app and make sure the Local API is enabled."
    )
}

pub fn fetch_adspower_profiles_blocking(
    api_base: &str,
    api_key: &str,
) -> Result<Vec<BrowserProfileSummary>, String> {
    let base = validate_api_base(api_base)?;
    let key = validate_api_key(api_key)?;
    let auth = if key.is_empty() {
        String::new()
    } else {
        format!("header = \"Authorization: Bearer {key}\"\n")
    };

    let mut all = Vec::new();
    for page in 1..=MAX_PAGES {
        if page > 1 {
            std::thread::sleep(REQUEST_GAP);
        }
        let cfg = format!(
            "url = \"{base}/api/v1/user/list?page={page}&page_size={PAGE_SIZE}\"\n\
             noproxy = \"*\"\n\
             {auth}\
             header = \"User-Agent: s-proxy\"\n"
        );
        let raw = run_curl_with_config(&cfg, &["--fail-with-body"])
            .map_err(|e| unreachable_hint(&base, &e))?;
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
    let auth = if key.is_empty() {
        String::new()
    } else {
        format!("header = \"Authorization: Bearer {key}\"\n")
    };
    let cfg = format!(
        "url = \"{base}/api/v1/user/update\"\n\
         request = \"POST\"\n\
         noproxy = \"*\"\n\
         {auth}\
         header = \"Content-Type: application/json\"\n\
         header = \"User-Agent: s-proxy\"\n\
         data = \"{escaped}\"\n"
    );
    let raw = run_curl_with_config(&cfg, &["--fail-with-body"])
        .map_err(|e| unreachable_hint(&base, &e))?;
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
}
