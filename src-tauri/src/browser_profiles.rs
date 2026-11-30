//! Antidetect-browser provider layer. The hub talks to ONE active provider
//! (chosen in Settings); adding Dolphin Anty / Multilogin / GemLogin later means
//! a new enum variant, a new `<name>.rs` client and two match arms below.

use crate::adspower::{
    adspower_browser_active_blocking, adspower_status_blocking, close_adspower_browser_blocking,
    fetch_adspower_profiles_blocking, open_adspower_browser_blocking,
    update_adspower_profile_proxy_blocking,
};
use crate::gologin::{
    fetch_gologin_profiles_blocking, update_gologin_profile_proxy_blocking, GoLoginProfileSummary,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum BrowserProvider {
    Adspower,
    // Must stay last: `other` makes an unknown provider name (e.g. written by a
    // newer build) fall back to GoLogin instead of failing the whole state file.
    #[default]
    #[serde(other)]
    Gologin,
}

impl BrowserProvider {
    pub fn label(self) -> &'static str {
        match self {
            BrowserProvider::Gologin => "GoLogin",
            BrowserProvider::Adspower => "AdsPower",
        }
    }

    /// Whether the hub can open/close/check a profile's browser itself.
    pub fn can_open_auto(self) -> bool {
        matches!(self, BrowserProvider::Adspower)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserProfileSummary {
    pub id: String,
    pub name: String,
    pub os: String,
    pub proxy_mode: String,
    pub proxy_host: String,
    pub proxy_port: u16,
}

impl From<GoLoginProfileSummary> for BrowserProfileSummary {
    fn from(p: GoLoginProfileSummary) -> Self {
        Self {
            id: p.id,
            name: p.name,
            os: p.os,
            proxy_mode: p.proxy_mode,
            proxy_host: p.proxy_host,
            proxy_port: p.proxy_port,
        }
    }
}

/// Secrets for the active provider. Intentionally has no `Debug` impl.
#[derive(Clone)]
pub struct BrowserCredentials {
    pub provider: BrowserProvider,
    pub gologin_token: String,
    pub adspower_api_base: String,
    pub adspower_api_key: String,
}

pub fn fetch_profiles_blocking(creds: &BrowserCredentials) -> Result<Vec<BrowserProfileSummary>, String> {
    match creds.provider {
        BrowserProvider::Gologin => fetch_gologin_profiles_blocking(&creds.gologin_token)
            .map(|v| v.into_iter().map(Into::into).collect()),
        BrowserProvider::Adspower => {
            fetch_adspower_profiles_blocking(&creds.adspower_api_base, &creds.adspower_api_key)
        }
    }
}

pub fn update_profile_proxy_blocking(
    creds: &BrowserCredentials,
    profile_id: &str,
    mode: &str,
    host: &str,
    port: u16,
) -> Result<(), String> {
    match creds.provider {
        BrowserProvider::Gologin => {
            update_gologin_profile_proxy_blocking(&creds.gologin_token, profile_id, mode, host, port)
        }
        BrowserProvider::Adspower => update_adspower_profile_proxy_blocking(
            &creds.adspower_api_base,
            &creds.adspower_api_key,
            profile_id,
            mode,
            host,
            port,
        ),
    }
}

const GOLOGIN_NO_AUTO_OPEN: &str = "GoLogin profiles cannot be opened automatically";

/// Cheap "can we talk to the provider" check. AdsPower pings `/status`;
/// GoLogin only needs a token (no network call).
pub fn provider_preflight_blocking(creds: &BrowserCredentials) -> Result<(), String> {
    match creds.provider {
        BrowserProvider::Gologin => {
            if creds.gologin_token.trim().is_empty() {
                Err("GoLogin API token is not set".to_string())
            } else {
                Ok(())
            }
        }
        BrowserProvider::Adspower => {
            adspower_status_blocking(&creds.adspower_api_base, &creds.adspower_api_key)
        }
    }
}

pub fn open_profile_blocking(creds: &BrowserCredentials, profile_id: &str) -> Result<(), String> {
    match creds.provider {
        BrowserProvider::Gologin => Err(GOLOGIN_NO_AUTO_OPEN.to_string()),
        BrowserProvider::Adspower => open_adspower_browser_blocking(
            &creds.adspower_api_base,
            &creds.adspower_api_key,
            profile_id,
        ),
    }
}

pub fn close_profile_blocking(creds: &BrowserCredentials, profile_id: &str) -> Result<(), String> {
    match creds.provider {
        BrowserProvider::Gologin => Err(GOLOGIN_NO_AUTO_OPEN.to_string()),
        BrowserProvider::Adspower => close_adspower_browser_blocking(
            &creds.adspower_api_base,
            &creds.adspower_api_key,
            profile_id,
        ),
    }
}

pub fn profile_is_open_blocking(
    creds: &BrowserCredentials,
    profile_id: &str,
) -> Result<bool, String> {
    match creds.provider {
        BrowserProvider::Gologin => Err(GOLOGIN_NO_AUTO_OPEN.to_string()),
        BrowserProvider::Adspower => adspower_browser_active_blocking(
            &creds.adspower_api_base,
            &creds.adspower_api_key,
            profile_id,
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn provider_serializes_snake_case_and_defaults_to_gologin() {
        assert_eq!(serde_json::to_string(&BrowserProvider::Adspower).unwrap(), "\"adspower\"");
        assert_eq!(BrowserProvider::default(), BrowserProvider::Gologin);
        let p: BrowserProvider = serde_json::from_str("\"gologin\"").unwrap();
        assert_eq!(p, BrowserProvider::Gologin);
        let unknown: BrowserProvider = serde_json::from_str("\"dolphin\"").unwrap();
        assert_eq!(unknown, BrowserProvider::Gologin);
    }

    #[test]
    fn gologin_cannot_open_automatically_and_never_hits_the_network() {
        let creds = BrowserCredentials {
            provider: BrowserProvider::Gologin,
            gologin_token: "token".to_string(),
            adspower_api_base: String::new(),
            adspower_api_key: String::new(),
        };
        assert!(!BrowserProvider::Gologin.can_open_auto());
        assert!(BrowserProvider::Adspower.can_open_auto());
        let msg = "GoLogin profiles cannot be opened automatically";
        assert_eq!(open_profile_blocking(&creds, "abc").unwrap_err(), msg);
        assert_eq!(close_profile_blocking(&creds, "abc").unwrap_err(), msg);
        assert_eq!(profile_is_open_blocking(&creds, "abc").unwrap_err(), msg);
        assert!(provider_preflight_blocking(&creds).is_ok());
        let empty = BrowserCredentials { gologin_token: "  ".to_string(), ..creds };
        assert!(provider_preflight_blocking(&empty).is_err());
    }
}
