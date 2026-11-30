//! Antidetect-browser provider layer. The hub talks to ONE active provider
//! (chosen in Settings); adding Dolphin Anty / Multilogin / GemLogin later means
//! a new enum variant, a new `<name>.rs` client and two match arms below.

use crate::adspower::{fetch_adspower_profiles_blocking, update_adspower_profile_proxy_blocking};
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
}
