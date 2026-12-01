//! Firewall guard: is the LuLu hard block (docs/firewall-lulu.md) actually in force?
//!
//! Read-only and macOS-only. It reads LuLu's and macOS's own configuration files and looks at
//! two processes; it changes nothing and needs no root. It is a CONFIGURATION check, not a live
//! test: `Active` means the configuration looks right, and anything it cannot read becomes
//! `Unknown`, never `Active`. The evaluation is pure so it can be tested with synthetic plists.

use plist::Value;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GuardLevel {
    /// Everything that can be checked holds: the block is configured and LuLu is filtering.
    Active,
    /// Something is definitely wrong (see `problems`).
    Problem,
    /// A file could not be read or the AdsPower folder is missing: cannot say.
    Unknown,
    /// LuLu is not installed (optional hint only).
    NotInstalled,
    /// Not macOS.
    NotApplicable,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GuardProblem {
    /// The LuLu menu-bar app is not running.
    LuluNotRunning,
    /// LuLu's system extension process is not running.
    ExtensionNotRunning,
    /// LuLu's own "Disable" switch is on.
    LuluDisabled,
    /// macOS has no enabled network filter for LuLu (the "filter network content" approval).
    FilterNotEnabled,
    /// No enabled block rule covers the AdsPower kernel folder.
    BlockRuleMissing,
    /// A block rule exists but is switched off.
    BlockRuleDisabled,
    /// An allow rule inside the kernel folder can override the block.
    AllowRuleOverrides,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FirewallGuardView {
    pub level: GuardLevel,
    pub problems: Vec<GuardProblem>,
    /// The folder the block rule must cover ("" when not applicable).
    pub kernel_dir: String,
}

impl FirewallGuardView {
    fn plain(level: GuardLevel) -> Self {
        Self { level, problems: Vec::new(), kernel_dir: String::new() }
    }
}

/// State of macOS's network content filter configured for LuLu.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FilterState {
    Enabled,
    Disabled,
    /// The file was read but has no LuLu filter at all (never approved).
    NotConfigured,
    Unreadable,
}

/// A LuLu rule, reduced to what the guard needs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RuleInfo {
    pub path: String,
    pub block: bool,
    pub disabled: bool,
    pub addr: String,
    pub port: String,
}

#[derive(Debug, Clone)]
pub struct GuardInputs {
    pub installed: bool,
    pub app_running: bool,
    pub extension_running: bool,
    /// LuLu's own "disabled" preference; None = unreadable.
    pub lulu_disabled: Option<bool>,
    pub filter: FilterState,
    /// None = the rules file could not be read.
    pub rules: Option<Vec<RuleInfo>>,
    /// The AdsPower kernel folder (no trailing slash).
    pub kernel_dir: String,
    pub kernel_dir_exists: bool,
}

fn is_any(s: &str) -> bool {
    s == "*" || s.is_empty()
}

fn is_loopback_addr(s: &str) -> bool {
    s == "127.0.0.1" || s == "::1" || s == "localhost"
}

/// `/a/b/*` -> `/a/b/` ; None when it is not a directory rule.
fn directory_prefix(path: &str) -> Option<&str> {
    if path.starts_with('/') && path.ends_with("/*") {
        Some(&path[..path.len() - 1])
    } else {
        None
    }
}

fn inside(dir_with_slash: &str, path: &str) -> bool {
    path.starts_with(dir_with_slash)
}

/// Pure: decide the level from what was observed.
pub fn evaluate(i: &GuardInputs) -> FirewallGuardView {
    if !i.installed {
        return FirewallGuardView::plain(GuardLevel::NotInstalled);
    }
    let mut problems = Vec::new();
    let mut unknown = false;

    if !i.app_running {
        problems.push(GuardProblem::LuluNotRunning);
    }
    if !i.extension_running {
        problems.push(GuardProblem::ExtensionNotRunning);
    }
    match i.lulu_disabled {
        Some(true) => problems.push(GuardProblem::LuluDisabled),
        Some(false) => {}
        None => unknown = true,
    }
    match i.filter {
        FilterState::Enabled => {}
        FilterState::Disabled | FilterState::NotConfigured => problems.push(GuardProblem::FilterNotEnabled),
        FilterState::Unreadable => unknown = true,
    }

    if !i.kernel_dir_exists {
        // Nothing to protect, or AdsPower lives elsewhere: we cannot judge the rule.
        unknown = true;
    } else if let Some(rules) = &i.rules {
        let kernel_slash = format!("{}/", i.kernel_dir.trim_end_matches('/'));
        let mut covering_block = false;
        let mut covering_block_disabled = false;
        for r in rules {
            // A directory rule covers the kernel folder when its folder is a prefix of it.
            let covers = directory_prefix(&r.path).is_some_and(|d| kernel_slash.starts_with(d));
            if r.block && is_any(&r.addr) && is_any(&r.port) && covers {
                if r.disabled {
                    covering_block_disabled = true;
                } else {
                    covering_block = true;
                }
            }
            // An enabled allow rule for a program inside the folder wins a tie with the directory
            // block in LuLu, except one that only allows loopback (what we want anyway).
            let overrides = !r.block && !r.disabled && inside(&kernel_slash, &r.path) && !is_loopback_addr(&r.addr);
            if overrides && !problems.contains(&GuardProblem::AllowRuleOverrides) {
                problems.push(GuardProblem::AllowRuleOverrides);
            }
        }
        if !covering_block {
            problems.push(if covering_block_disabled {
                GuardProblem::BlockRuleDisabled
            } else {
                GuardProblem::BlockRuleMissing
            });
        }
    } else {
        unknown = true;
    }

    let level = if !problems.is_empty() {
        GuardLevel::Problem
    } else if unknown {
        GuardLevel::Unknown
    } else {
        GuardLevel::Active
    };
    FirewallGuardView { level, problems, kernel_dir: i.kernel_dir.clone() }
}

// ---------------------------------------------------------------------------
// Parsing LuLu's / macOS's files (NSKeyedArchiver plists)
// ---------------------------------------------------------------------------

/// Follow an NSKeyedArchiver reference (`Uid`) into the `$objects` array; other values are returned as is.
fn deref<'a>(objects: &'a [Value], v: &'a Value) -> &'a Value {
    match v {
        Value::Uid(u) => objects.get(u.get() as usize).unwrap_or(v),
        other => other,
    }
}

fn objects_of(root: &Value) -> Option<&[Value]> {
    root.as_dictionary()?.get("$objects")?.as_array().map(|a| a.as_slice())
}

fn as_text(v: &Value) -> Option<&str> {
    v.as_string().filter(|s| *s != "$null")
}

fn as_i64(v: &Value) -> Option<i64> {
    v.as_signed_integer().or_else(|| v.as_boolean().map(i64::from))
}

/// LuLu's `rules.plist` -> the rules inside. None when the structure is not recognised.
pub fn parse_rules(root: &Value) -> Option<Vec<RuleInfo>> {
    let objects = objects_of(root)?;
    let mut out = Vec::new();
    for o in objects {
        let Some(d) = o.as_dictionary() else { continue };
        if !(d.contains_key("action") && d.contains_key("endpointAddr") && d.contains_key("path")) {
            continue;
        }
        let text = |k: &str| d.get(k).map(|v| deref(objects, v)).and_then(as_text).unwrap_or("").to_string();
        let action = d.get("action").map(|v| deref(objects, v)).and_then(as_i64)?;
        // `isDisabled` is null (not disabled) or a number.
        let disabled = d.get("isDisabled").map(|v| deref(objects, v)).and_then(as_i64).is_some_and(|n| n != 0);
        out.push(RuleInfo {
            path: text("path"),
            block: action == 0,
            disabled,
            addr: text("endpointAddr"),
            port: text("endpointPort"),
        });
    }
    Some(out)
}

/// macOS's `com.apple.networkextension.plist` -> state of the content filter provided by LuLu's extension.
pub fn parse_filter_state(root: &Value) -> FilterState {
    let Some(objects) = objects_of(root) else {
        return FilterState::Unreadable;
    };
    for o in objects {
        let Some(d) = o.as_dictionary() else { continue };
        let (Some(provider), Some(enabled)) = (d.get("Provider"), d.get("Enabled")) else { continue };
        let provider = deref(objects, provider);
        let Some(pd) = provider.as_dictionary() else { continue };
        let bundle = pd.get("DataProviderBundleIdentifier").map(|v| deref(objects, v)).and_then(as_text);
        if bundle == Some("com.objective-see.lulu.extension") {
            let on = deref(objects, enabled).as_boolean().unwrap_or(false);
            return if on { FilterState::Enabled } else { FilterState::Disabled };
        }
    }
    FilterState::NotConfigured
}

/// LuLu's `preferences.plist` (a plain dictionary) -> the "disabled" switch.
pub fn parse_lulu_disabled(root: &Value) -> Option<bool> {
    root.as_dictionary()?.get("disabled")?.as_boolean()
}

// ---------------------------------------------------------------------------
// Observing the machine (macOS)
// ---------------------------------------------------------------------------

const LULU_APP: &str = "/Applications/LuLu.app";
const LULU_PREFS: &str = "/Library/Objective-See/LuLu/preferences.plist";
const LULU_RULES: &str = "/Library/Objective-See/LuLu/rules.plist";
const NE_CONFIG: &str = "/Library/Preferences/com.apple.networkextension.plist";

/// AdsPower's browser kernel folder, relative to the home directory.
pub fn kernel_dir_for(home: &Path) -> PathBuf {
    home.join("Library/Application Support/adspower_global/cwd_global")
}

fn read_plist(path: &str) -> Option<Value> {
    Value::from_file(path).ok()
}

#[cfg(target_os = "macos")]
fn process_running(pgrep_args: &[&str]) -> bool {
    std::process::Command::new("/usr/bin/pgrep")
        .args(pgrep_args)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

#[cfg(target_os = "macos")]
pub fn observe(home: &Path) -> GuardInputs {
    let kernel = kernel_dir_for(home);
    GuardInputs {
        installed: Path::new(LULU_APP).exists() || home.join("Applications/LuLu.app").exists(),
        app_running: process_running(&["-x", "LuLu"]),
        extension_running: process_running(&["-f", "com.objective-see.lulu.extension"]),
        lulu_disabled: read_plist(LULU_PREFS).as_ref().and_then(parse_lulu_disabled),
        filter: read_plist(NE_CONFIG).as_ref().map(parse_filter_state).unwrap_or(FilterState::Unreadable),
        rules: read_plist(LULU_RULES).as_ref().and_then(parse_rules),
        kernel_dir: kernel.to_string_lossy().into_owned(),
        kernel_dir_exists: kernel.is_dir(),
    }
}

/// The guard's verdict for this machine. Blocking (spawns `pgrep`, reads three small files).
pub fn check_blocking() -> FirewallGuardView {
    #[cfg(target_os = "macos")]
    {
        match std::env::var("HOME") {
            Ok(h) if !h.is_empty() => evaluate(&observe(Path::new(&h))),
            _ => FirewallGuardView::plain(GuardLevel::Unknown),
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        FirewallGuardView::plain(GuardLevel::NotApplicable)
    }
}

#[tauri::command]
pub async fn firewall_guard_status() -> Result<FirewallGuardView, String> {
    tokio::task::spawn_blocking(check_blocking).await.map_err(|e| format!("Firewall check failed: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use plist::{Dictionary, Uid};

    const KERNEL: &str = "/Users/u/Library/Application Support/adspower_global/cwd_global";

    fn rule(path: &str, block: bool) -> RuleInfo {
        RuleInfo { path: path.into(), block, disabled: false, addr: "*".into(), port: "*".into() }
    }
    fn block_rule() -> RuleInfo {
        rule(&format!("{KERNEL}/*"), true)
    }
    fn good() -> GuardInputs {
        GuardInputs {
            installed: true,
            app_running: true,
            extension_running: true,
            lulu_disabled: Some(false),
            filter: FilterState::Enabled,
            rules: Some(vec![block_rule(), rule("/Applications/AdsPower Global.app", false)]),
            kernel_dir: KERNEL.into(),
            kernel_dir_exists: true,
        }
    }

    #[test]
    fn everything_in_place_is_active() {
        let v = evaluate(&good());
        assert_eq!((v.level, v.problems.len()), (GuardLevel::Active, 0));
        assert_eq!(v.kernel_dir, KERNEL);
    }

    #[test]
    fn not_installed_is_only_a_hint() {
        let v = evaluate(&GuardInputs { installed: false, ..good() });
        assert_eq!(v.level, GuardLevel::NotInstalled);
        assert!(v.problems.is_empty());
    }

    #[test]
    fn each_failure_is_reported_on_its_own() {
        let cases: Vec<(GuardInputs, GuardProblem)> = vec![
            (GuardInputs { app_running: false, ..good() }, GuardProblem::LuluNotRunning),
            (GuardInputs { extension_running: false, ..good() }, GuardProblem::ExtensionNotRunning),
            (GuardInputs { lulu_disabled: Some(true), ..good() }, GuardProblem::LuluDisabled),
            (GuardInputs { filter: FilterState::NotConfigured, ..good() }, GuardProblem::FilterNotEnabled),
            (GuardInputs { filter: FilterState::Disabled, ..good() }, GuardProblem::FilterNotEnabled),
            (GuardInputs { rules: Some(vec![]), ..good() }, GuardProblem::BlockRuleMissing),
        ];
        for (inputs, expect) in cases {
            let v = evaluate(&inputs);
            assert_eq!(v.level, GuardLevel::Problem, "{expect:?}");
            assert_eq!(v.problems, vec![expect], "exactly the one failing check");
        }
    }

    #[test]
    fn the_menu_says_enabled_but_the_network_filter_was_never_approved() {
        // The real failure seen on the author's Mac: LuLu running and not disabled, filter missing.
        let v = evaluate(&GuardInputs { filter: FilterState::NotConfigured, ..good() });
        assert_eq!((v.level, v.problems), (GuardLevel::Problem, vec![GuardProblem::FilterNotEnabled]));
    }

    #[test]
    fn a_disabled_block_rule_is_not_a_block() {
        let mut r = block_rule();
        r.disabled = true;
        let v = evaluate(&GuardInputs { rules: Some(vec![r]), ..good() });
        assert_eq!(v.problems, vec![GuardProblem::BlockRuleDisabled]);
    }

    #[test]
    fn the_block_rule_must_cover_the_folder_and_everything() {
        // A parent folder rule covers it.
        let parent = rule("/Users/u/Library/Application Support/adspower_global/*", true);
        assert_eq!(evaluate(&GuardInputs { rules: Some(vec![parent]), ..good() }).level, GuardLevel::Active);
        // A rule for a different folder, a single app (no /*), or a rule limited to one address/port does not.
        let other = rule("/Users/u/Library/Application Support/other/*", true);
        let app = rule(&format!("{KERNEL}/chrome_158/SunBrowser.app"), true);
        let mut narrow = block_rule();
        narrow.addr = "1.2.3.4".into();
        let mut narrow_port = block_rule();
        narrow_port.port = "443".into();
        for r in [other, app, narrow, narrow_port] {
            let v = evaluate(&GuardInputs { rules: Some(vec![r.clone()]), ..good() });
            assert_eq!(v.problems, vec![GuardProblem::BlockRuleMissing], "{r:?}");
        }
        // A sibling folder whose NAME is a prefix of the kernel folder's must not count ("cwd" vs "cwd_global").
        let sibling = rule("/Users/u/Library/Application Support/adspower_global/cwd/*", true);
        assert_eq!(evaluate(&GuardInputs { rules: Some(vec![sibling]), ..good() }).problems, vec![GuardProblem::BlockRuleMissing]);
    }

    #[test]
    fn an_allow_rule_inside_the_kernel_folder_overrides_the_block() {
        let allow = rule(&format!("{KERNEL}/chrome_158/SunBrowser.app/Contents/MacOS/SunBrowser"), false);
        let v = evaluate(&GuardInputs { rules: Some(vec![block_rule(), allow]), ..good() });
        assert_eq!((v.level, v.problems), (GuardLevel::Problem, vec![GuardProblem::AllowRuleOverrides]));
        // Allowing only loopback inside the folder is harmless; a disabled allow is harmless; one outside is harmless.
        let mut lo = rule(&format!("{KERNEL}/x"), false);
        lo.addr = "127.0.0.1".into();
        let mut off = rule(&format!("{KERNEL}/y"), false);
        off.disabled = true;
        let outside = rule("/Applications/AdsPower Global.app", false);
        let v = evaluate(&GuardInputs { rules: Some(vec![block_rule(), lo, off, outside]), ..good() });
        assert_eq!(v.level, GuardLevel::Active);
    }

    #[test]
    fn what_cannot_be_read_is_unknown_never_active() {
        for inputs in [
            GuardInputs { rules: None, ..good() },
            GuardInputs { filter: FilterState::Unreadable, ..good() },
            GuardInputs { lulu_disabled: None, ..good() },
            GuardInputs { kernel_dir_exists: false, ..good() },
        ] {
            assert_eq!(evaluate(&inputs).level, GuardLevel::Unknown);
        }
        // A definite problem still wins over an unreadable file.
        let v = evaluate(&GuardInputs { app_running: false, rules: None, ..good() });
        assert_eq!(v.level, GuardLevel::Problem);
    }

    // ----- parsing, with synthetic NSKeyedArchiver plists -----

    fn s(x: &str) -> Value {
        Value::String(x.into())
    }
    fn uid(i: u64) -> Value {
        Value::Uid(Uid::new(i))
    }
    fn dict(pairs: Vec<(&str, Value)>) -> Value {
        let mut d = Dictionary::new();
        for (k, v) in pairs {
            d.insert(k.into(), v);
        }
        Value::Dictionary(d)
    }
    fn archive(objects: Vec<Value>) -> Value {
        dict(vec![("$objects", Value::Array(objects))])
    }

    /// One rule as LuLu stores it: scalar fields referenced by Uid.
    fn rules_archive(path: &str, action: i64, disabled: Option<i64>, addr: &str, port: &str) -> Value {
        // 0 $null, 1 path, 2 addr, 3 port, 4 action, 5 isDisabled (null or number), 6 the rule
        let dis = match disabled {
            Some(n) => Value::Integer(n.into()),
            None => s("$null"),
        };
        archive(vec![
            s("$null"),
            s(path),
            s(addr),
            s(port),
            Value::Integer(action.into()),
            dis,
            dict(vec![
                ("path", uid(1)),
                ("endpointAddr", uid(2)),
                ("endpointPort", uid(3)),
                ("action", uid(4)),
                ("isDisabled", uid(5)),
            ]),
        ])
    }

    #[test]
    fn parses_a_rule_with_uid_references() {
        let v = rules_archive("/x/y/*", 0, None, "*", "*");
        assert_eq!(parse_rules(&v), Some(vec![RuleInfo { path: "/x/y/*".into(), block: true, disabled: false, addr: "*".into(), port: "*".into() }]));
        let v = rules_archive("/x/app", 1, Some(1), "1.2.3.4", "443");
        let r = &parse_rules(&v).unwrap()[0];
        assert_eq!((r.block, r.disabled, r.addr.as_str(), r.port.as_str()), (false, true, "1.2.3.4", "443"));
        assert_eq!(parse_rules(&Value::String("not a plist".into())), None);
        assert_eq!(parse_rules(&dict(vec![("a", s("b"))])), None, "no $objects");
    }

    fn filter_archive(bundle: &str, enabled: bool) -> Value {
        // 0 $null, 1 bundle id string, 2 provider dict, 3 the configuration with Provider+Enabled
        archive(vec![
            s("$null"),
            s(bundle),
            dict(vec![("DataProviderBundleIdentifier", uid(1))]),
            dict(vec![("Provider", uid(2)), ("Enabled", Value::Boolean(enabled))]),
        ])
    }

    #[test]
    fn parses_the_lulu_content_filter_state() {
        assert_eq!(parse_filter_state(&filter_archive("com.objective-see.lulu.extension", true)), FilterState::Enabled);
        assert_eq!(parse_filter_state(&filter_archive("com.objective-see.lulu.extension", false)), FilterState::Disabled);
        // Only Apple's own firewall is configured: LuLu's filter was never approved.
        assert_eq!(parse_filter_state(&filter_archive("com.apple.ALF.ApplicationFirewall", false)), FilterState::NotConfigured);
        assert_eq!(parse_filter_state(&Value::String("x".into())), FilterState::Unreadable);
    }

    #[test]
    fn parses_lulu_preferences() {
        assert_eq!(parse_lulu_disabled(&dict(vec![("disabled", Value::Boolean(true))])), Some(true));
        assert_eq!(parse_lulu_disabled(&dict(vec![("disabled", Value::Boolean(false))])), Some(false));
        assert_eq!(parse_lulu_disabled(&dict(vec![("other", Value::Boolean(false))])), None);
    }

    #[test]
    fn kernel_folder_is_under_the_home_directory() {
        assert_eq!(
            kernel_dir_for(Path::new("/Users/u")).to_string_lossy(),
            "/Users/u/Library/Application Support/adspower_global/cwd_global"
        );
    }

    /// Run by hand on a Mac that has LuLu: `cargo test real_files -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn real_files_on_this_machine() {
        let v = check_blocking();
        println!("guard on this machine: {v:?}");
        let ne = read_plist(NE_CONFIG).map(|p| parse_filter_state(&p));
        let rules = read_plist(LULU_RULES).and_then(|p| parse_rules(&p));
        println!("filter: {ne:?}; rules parsed: {:?}", rules.as_ref().map(|r| r.len()));
        assert!(rules.is_some(), "rules.plist must parse");
    }
}
