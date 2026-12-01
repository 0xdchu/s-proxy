//! Firewall guard: is the LuLu hard block (docs/firewall-lulu.md) actually in force?
//!
//! Read-only and macOS-only. It reads LuLu's and macOS's own configuration files and looks at
//! one process; it changes nothing and needs no root. It is a CONFIGURATION check, not a live
//! test: `Active` means the configuration looks right to this check, and anything it cannot
//! read becomes `Unknown`, never `Active`.
//!
//! Being conservative matters more than being exact: LuLu ranks matching rules exact, then
//! partial, then any; a program's own rule beats a directory rule on a tie; and an allow list
//! overrides every rule. Rather than re-implement all of that, any enabled Allow rule that COULD apply to a
//! process in the AdsPower kernel folder (and is not loopback-only) is reported as overriding.
//! The evaluation is pure so it can be tested with synthetic plists.
//!
//! The file/process probing and the tray watcher only exist on macOS; on other platforms those items
//! are unused (the pure evaluation and the parsers still compile and are tested everywhere).
#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

use plist::Value;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GuardLevel {
    /// The block is configured and nothing this check can read overrides it.
    Active,
    /// The user set up the block rule, but something is definitely wrong (see `problems`).
    Problem,
    /// A file could not be read: cannot say.
    Unknown,
    /// LuLu is installed but has no block rule for the AdsPower kernel folder (never set up).
    NotConfigured,
    /// LuLu is not installed (optional hint only).
    NotInstalled,
    /// Not macOS, or there is no AdsPower kernel folder to guard.
    NotApplicable,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GuardProblem {
    /// LuLu's firewall (its system extension) is not running. Closing the LuLu app alone is not a problem.
    ExtensionNotRunning,
    /// LuLu's own "Disable" switch is on.
    LuluDisabled,
    /// macOS has no enabled network filter for LuLu (the "filter network content" approval).
    FilterNotEnabled,
    /// LuLu's allow list is on: it is applied before every rule.
    AllowListActive,
    /// The block rule exists but is switched off.
    BlockRuleDisabled,
    /// The block rule is temporary (tied to a process or an expiry).
    BlockRuleTemporary,
    /// An Allow rule that can apply to the AdsPower browser overrides the block.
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
    /// A program path, a directory rule (`/dir/*`) or `*` (global).
    pub path: String,
    pub block: bool,
    pub disabled: bool,
    /// "Process + kids": the rule also applies to programs started by `path`.
    pub tree: bool,
    /// Tied to a process id or an expiry: not permanent.
    pub temporary: bool,
    /// LuLu finds a program's own rules by this key (its signing identifier, or its path if unsigned),
    /// not by the path stored in the rule.
    pub key: String,
    /// The address is a plain string. A regex, glob or CIDR address is matched differently (a regex
    /// "localhost" also matches "localhost.evil.com").
    pub addr_exact: bool,
    pub addr: String,
    pub port: String,
}

/// The LuLu preferences that can override rules.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LuluPrefs {
    pub disabled: bool,
    /// `useAllowList` is on and `allowList` is not empty.
    pub allow_list_active: bool,
}

#[derive(Debug, Clone)]
pub struct GuardInputs {
    pub installed: bool,
    pub extension_running: bool,
    /// None = the preferences file could not be read.
    pub prefs: Option<LuluPrefs>,
    pub filter: FilterState,
    /// None = the rules file could not be read.
    pub rules: Option<Vec<RuleInfo>>,
    /// The AdsPower kernel folder (no trailing slash).
    pub kernel_dir: String,
    pub kernel_dir_exists: bool,
}

/// LuLu's "any": only `*`, `0.0.0.0/0` and `::/0`. An empty or null value is NOT any.
fn is_any(s: &str) -> bool {
    matches!(s, "*" | "0.0.0.0/0" | "::/0")
}

fn is_loopback_addr(s: &str) -> bool {
    matches!(s, "127.0.0.1" | "::1" | "localhost")
}

/// `/a/b/*` -> `/a/b/` ; None when it is not a directory rule.
fn directory_prefix(path: &str) -> Option<&str> {
    if path.starts_with('/') && path.ends_with("/*") {
        Some(&path[..path.len() - 1])
    } else {
        None
    }
}

/// The vendor's Apple team id as it appears in a LuLu key (`<signing id>:<authority> (TEAMID)`).
const ADSPOWER_TEAM_ID: &str = "(Y28UF294S5)";

/// The AdsPower browser's signing identifier is `com.adspower.SunBrowser` (and helpers below it); the
/// kernel folder also holds `chromedriver`, signed by the same team. Anything the vendor signed that is
/// not the AdsPower app itself (`com.adspower.global*`) counts as a kernel program.
fn looks_like_the_kernel_key(key: &str) -> bool {
    key.to_ascii_lowercase().contains("sunbrowser")
        || (key.contains(ADSPOWER_TEAM_ID) && !key.starts_with("com.adspower.global"))
}

/// Could this enabled Allow rule apply to a process in the kernel folder, and win or tie with the block?
/// `folder_keys` are the keys of rules whose path is inside the folder (the program's identity as LuLu sees it).
fn allow_can_override(r: &RuleInfo, kernel_slash: &str, folder_keys: &[&str]) -> bool {
    if r.block || r.disabled {
        return false;
    }
    // Loopback-only is what we want anyway, but only as a plain address: regexes are unanchored.
    if r.addr_exact && is_loopback_addr(&r.addr) {
        return false;
    }
    // A program (or directory rule) inside the folder: its own rule wins a tie, a specific one wins outright.
    if r.path.starts_with(kernel_slash) {
        return true;
    }
    // LuLu looks a program's own rules up by key, not by path: an Allow stored under the browser's key
    // (for example from an older install path) still applies to the current kernel.
    if !r.key.is_empty() && (looks_like_the_kernel_key(&r.key) || folder_keys.contains(&r.key.as_str())) {
        return true;
    }
    // A global rule is considered first; the directory block wins unless the rule is more specific.
    if r.path == "*" {
        return !(is_any(&r.addr) && is_any(&r.port));
    }
    // A different directory rule that contains the folder: directory rules have no defined order.
    if directory_prefix(&r.path).is_some_and(|d| kernel_slash.starts_with(d)) {
        return true;
    }
    // "Process + kids" applies to every program started by `path`, however it is named: an automation
    // script, Terminal or a renamed AdsPower all reach the browser they start. Cannot tell which, so any counts.
    r.tree
}

/// Pure: decide the level from what was observed.
pub fn evaluate(i: &GuardInputs) -> FirewallGuardView {
    if !i.installed {
        return FirewallGuardView::plain(GuardLevel::NotInstalled);
    }
    if !i.kernel_dir_exists {
        // No AdsPower browser kernel here: nothing to guard.
        return FirewallGuardView::plain(GuardLevel::NotApplicable);
    }
    let view = |level, problems| FirewallGuardView { level, problems, kernel_dir: i.kernel_dir.clone() };

    let Some(rules) = &i.rules else {
        return view(GuardLevel::Unknown, Vec::new());
    };
    let kernel_slash = format!("{}/", i.kernel_dir.trim_end_matches('/'));

    // A block rule that covers the whole folder, for any address and port.
    let covering: Vec<&RuleInfo> = rules
        .iter()
        .filter(|r| {
            r.block
                && is_any(&r.addr)
                && is_any(&r.port)
                && directory_prefix(&r.path).is_some_and(|d| kernel_slash.starts_with(d))
        })
        .collect();
    if covering.is_empty() {
        // The user never set the block up (or removed it): not a fault we can name.
        return view(GuardLevel::NotConfigured, Vec::new());
    }

    let mut problems = Vec::new();
    let mut unknown = false;

    if !i.extension_running {
        problems.push(GuardProblem::ExtensionNotRunning);
    }
    match i.prefs {
        Some(p) => {
            if p.disabled {
                problems.push(GuardProblem::LuluDisabled);
            }
            if p.allow_list_active {
                problems.push(GuardProblem::AllowListActive);
            }
        }
        None => unknown = true,
    }
    match i.filter {
        FilterState::Enabled => {}
        FilterState::Disabled | FilterState::NotConfigured => problems.push(GuardProblem::FilterNotEnabled),
        FilterState::Unreadable => unknown = true,
    }

    // Is there at least one block rule that is on and permanent?
    let usable = covering.iter().any(|r| !r.disabled && !r.temporary);
    if !usable {
        problems.push(if covering.iter().any(|r| r.disabled) {
            GuardProblem::BlockRuleDisabled
        } else {
            GuardProblem::BlockRuleTemporary
        });
    }
    let folder_keys: Vec<&str> = rules
        .iter()
        .filter(|r| r.path.starts_with(&kernel_slash) && !r.key.is_empty())
        .map(|r| r.key.as_str())
        .collect();
    if rules.iter().any(|r| allow_can_override(r, &kernel_slash, &folder_keys)) {
        problems.push(GuardProblem::AllowRuleOverrides);
    }

    let level = if !problems.is_empty() {
        GuardLevel::Problem
    } else if unknown {
        GuardLevel::Unknown
    } else {
        GuardLevel::Active
    };
    view(level, problems)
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

/// An NSKeyedArchiver "null" is the string `$null`; anything else is a real value.
fn is_set(v: &Value) -> bool {
    v.as_string() != Some("$null")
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
        let get = |k: &str| d.get(k).map(|v| deref(objects, v));
        let text = |k: &str| get(k).and_then(as_text).unwrap_or("").to_string();
        let action = get("action").and_then(as_i64)?;
        // `isDisabled` is null (not disabled) or a number.
        let disabled = get("isDisabled").and_then(as_i64).is_some_and(|n| n != 0);
        // ACTION_SCOPE_PROCESS_TREE = 2 (consts.h)
        let tree = get("scope").and_then(as_i64) == Some(2);
        // A pid or an expiry makes the rule temporary.
        let temporary = get("pid").is_some_and(is_set) || get("expiration").is_some_and(is_set);
        // EndpointTypeExact = 0 (consts.h); a missing value is treated as not exact (the safe side).
        let addr_exact = get("isEndpointAddrRegex").and_then(as_i64) == Some(0);
        out.push(RuleInfo {
            path: text("path"),
            block: action == 0,
            disabled,
            tree,
            temporary,
            key: text("key"),
            addr_exact,
            addr: text("endpointAddr"),
            port: text("endpointPort"),
        });
    }
    Some(out)
}

/// macOS's `com.apple.networkextension.plist` -> state of the content filter provided by LuLu's extension.
/// With several LuLu entries, any enabled one counts.
pub fn parse_filter_state(root: &Value) -> FilterState {
    let Some(objects) = objects_of(root) else {
        return FilterState::Unreadable;
    };
    let mut seen = false;
    for o in objects {
        let Some(d) = o.as_dictionary() else { continue };
        let (Some(provider), Some(enabled)) = (d.get("Provider"), d.get("Enabled")) else { continue };
        let Some(pd) = deref(objects, provider).as_dictionary() else { continue };
        let bundle = pd.get("DataProviderBundleIdentifier").map(|v| deref(objects, v)).and_then(as_text);
        if bundle == Some("com.objective-see.lulu.extension") {
            seen = true;
            if deref(objects, enabled).as_boolean().unwrap_or(false) {
                return FilterState::Enabled;
            }
        }
    }
    if seen {
        FilterState::Disabled
    } else {
        FilterState::NotConfigured
    }
}

/// LuLu's `preferences.plist` (a plain dictionary).
pub fn parse_lulu_prefs(root: &Value) -> Option<LuluPrefs> {
    let d = root.as_dictionary()?;
    let disabled = d.get("disabled").and_then(as_i64)? != 0;
    let use_allow = d.get("useAllowList").and_then(as_i64).is_some_and(|n| n != 0);
    let allow_list = d.get("allowList").and_then(|v| v.as_string()).unwrap_or("");
    Some(LuluPrefs { disabled, allow_list_active: use_allow && !allow_list.is_empty() })
}

// ---------------------------------------------------------------------------
// Observing the machine (macOS)
// ---------------------------------------------------------------------------

const LULU_APP: &str = "/Applications/LuLu.app";
const LULU_PREFS: &str = "/Library/Objective-See/LuLu/preferences.plist";
const LULU_RULES: &str = "/Library/Objective-See/LuLu/rules.plist";
const NE_CONFIG: &str = "/Library/Preferences/com.apple.networkextension.plist";
/// The full command line of LuLu's firewall extension (anchored: no other command line can match).
const EXTENSION_PATTERN: &str = r"^/Library/SystemExtensions/[^ ]+/com\.objective-see\.lulu\.extension\.systemextension/Contents/MacOS/com\.objective-see\.lulu\.extension$";

/// AdsPower's browser kernel folder, relative to the home directory.
pub fn kernel_dir_for(home: &Path) -> PathBuf {
    home.join("Library/Application Support/adspower_global/cwd_global")
}

fn read_plist(path: &str) -> Option<Value> {
    Value::from_file(path).ok()
}

#[cfg(target_os = "macos")]
fn extension_running() -> bool {
    std::process::Command::new("/usr/bin/pgrep")
        .args(["-f", EXTENSION_PATTERN])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

#[cfg(target_os = "macos")]
pub fn observe(home: &Path) -> GuardInputs {
    // LuLu sees the real path of a process, so resolve a symlinked home or folder the same way.
    let plain = kernel_dir_for(home);
    let kernel = plain.canonicalize().unwrap_or(plain);
    GuardInputs {
        installed: Path::new(LULU_APP).exists() || home.join("Applications/LuLu.app").exists(),
        extension_running: extension_running(),
        prefs: read_plist(LULU_PREFS).as_ref().and_then(parse_lulu_prefs),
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

// ---------------------------------------------------------------------------
// Tray: the warning must reach a user whose window is closed
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrayState {
    Active,
    Warning,
    Unknown,
    NotSet,
}

/// One line for the tray menu.
pub fn tray_line(view: &FirewallGuardView, relied: bool) -> (TrayState, &'static str) {
    match view.level {
        GuardLevel::Problem => (TrayState::Warning, "WARNING: firewall block not in force (open s-proxy)"),
        GuardLevel::Active => (TrayState::Active, "Firewall guard: on (settings check, not a live test)"),
        GuardLevel::Unknown => (TrayState::Unknown, "Firewall guard: cannot verify"),
        // Quiet for someone who never used the block; a warning once a block rule was seen here.
        GuardLevel::NotConfigured | GuardLevel::NotInstalled | GuardLevel::NotApplicable => {
            if relied {
                (TrayState::Warning, "WARNING: firewall block gone (open s-proxy)")
            } else {
                (TrayState::NotSet, "Firewall guard: not set up (optional)")
            }
        }
    }
}

/// Remember (for this run) that the user relies on the block: a covering block rule was seen.
pub fn relied_after(previous: bool, level: GuardLevel) -> bool {
    previous || matches!(level, GuardLevel::Active | GuardLevel::Problem)
}

/// Refresh the tray menu line and tooltip every 20 s, whether or not the window is open.
#[cfg(target_os = "macos")]
pub fn spawn_tray_watch(app: tauri::AppHandle, item: tauri::menu::MenuItem<tauri::Wry>, tray_id: &'static str, default_tooltip: &'static str) {
    tauri::async_runtime::spawn(async move {
        let mut relied = false;
        loop {
            let view = tokio::task::spawn_blocking(check_blocking)
                .await
                .unwrap_or_else(|_| FirewallGuardView::plain(GuardLevel::Unknown));
            relied = relied_after(relied, view.level);
            let (state, text) = tray_line(&view, relied);
            let _ = item.set_text(text);
            if let Some(tray) = app.tray_by_id(tray_id) {
                let tooltip = if state == TrayState::Warning {
                    format!("{default_tooltip} - {text}")
                } else {
                    default_tooltip.to_string()
                };
                let _ = tray.set_tooltip(Some(tooltip));
            }
            tokio::time::sleep(std::time::Duration::from_secs(20)).await;
        }
    });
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
        RuleInfo {
            path: path.into(),
            block,
            disabled: false,
            tree: false,
            temporary: false,
            key: String::new(),
            addr_exact: true,
            addr: "*".into(),
            port: "*".into(),
        }
    }
    fn block_rule() -> RuleInfo {
        rule(&format!("{KERNEL}/*"), true)
    }
    fn allow_app() -> RuleInfo {
        rule("/Applications/AdsPower Global.app", false)
    }
    fn good() -> GuardInputs {
        GuardInputs {
            installed: true,
            extension_running: true,
            prefs: Some(LuluPrefs { disabled: false, allow_list_active: false }),
            filter: FilterState::Enabled,
            rules: Some(vec![block_rule(), allow_app()]),
            kernel_dir: KERNEL.into(),
            kernel_dir_exists: true,
        }
    }
    fn with_rules(rules: Vec<RuleInfo>) -> GuardInputs {
        GuardInputs { rules: Some(rules), ..good() }
    }
    fn problems_of(i: &GuardInputs) -> Vec<GuardProblem> {
        evaluate(i).problems
    }

    #[test]
    fn everything_in_place_is_active() {
        let v = evaluate(&good());
        assert_eq!((v.level, v.problems.len()), (GuardLevel::Active, 0));
        assert_eq!(v.kernel_dir, KERNEL);
    }

    #[test]
    fn not_installed_and_no_kernel_folder_are_not_faults() {
        assert_eq!(evaluate(&GuardInputs { installed: false, ..good() }).level, GuardLevel::NotInstalled);
        let v = evaluate(&GuardInputs { kernel_dir_exists: false, ..good() });
        assert_eq!((v.level, v.problems.len()), (GuardLevel::NotApplicable, 0));
    }

    #[test]
    fn a_user_who_never_set_the_block_up_gets_a_hint_not_a_warning() {
        // LuLu installed, nothing covers the folder, and even a dead extension is not "their" fault.
        let v = evaluate(&GuardInputs { extension_running: false, filter: FilterState::NotConfigured, rules: Some(vec![allow_app()]), ..good() });
        assert_eq!((v.level, v.problems.len()), (GuardLevel::NotConfigured, 0));
    }

    #[test]
    fn each_failure_is_reported_on_its_own_once_the_block_is_set_up() {
        let cases: Vec<(GuardInputs, GuardProblem)> = vec![
            (GuardInputs { extension_running: false, ..good() }, GuardProblem::ExtensionNotRunning),
            (GuardInputs { prefs: Some(LuluPrefs { disabled: true, allow_list_active: false }), ..good() }, GuardProblem::LuluDisabled),
            (GuardInputs { prefs: Some(LuluPrefs { disabled: false, allow_list_active: true }), ..good() }, GuardProblem::AllowListActive),
            (GuardInputs { filter: FilterState::NotConfigured, ..good() }, GuardProblem::FilterNotEnabled),
            (GuardInputs { filter: FilterState::Disabled, ..good() }, GuardProblem::FilterNotEnabled),
        ];
        for (inputs, expect) in cases {
            let v = evaluate(&inputs);
            assert_eq!(v.level, GuardLevel::Problem, "{expect:?}");
            assert_eq!(v.problems, vec![expect], "exactly the one failing check");
        }
    }

    #[test]
    fn the_menu_says_enabled_but_the_network_filter_was_never_approved() {
        let v = evaluate(&GuardInputs { filter: FilterState::NotConfigured, ..good() });
        assert_eq!((v.level, v.problems), (GuardLevel::Problem, vec![GuardProblem::FilterNotEnabled]));
    }

    #[test]
    fn a_disabled_or_temporary_block_rule_is_not_a_block() {
        let mut off = block_rule();
        off.disabled = true;
        assert_eq!(problems_of(&with_rules(vec![off])), vec![GuardProblem::BlockRuleDisabled]);
        let mut temp = block_rule();
        temp.temporary = true;
        assert_eq!(problems_of(&with_rules(vec![temp.clone()])), vec![GuardProblem::BlockRuleTemporary]);
        // A permanent one next to a temporary one is enough.
        assert_eq!(evaluate(&with_rules(vec![temp, block_rule()])).level, GuardLevel::Active);
    }

    #[test]
    fn the_block_rule_must_cover_the_folder_and_everything() {
        // A parent folder rule covers it.
        let parent = rule("/Users/u/Library/Application Support/adspower_global/*", true);
        assert_eq!(evaluate(&with_rules(vec![parent])).level, GuardLevel::Active);
        // Anything narrower is "not set up": another folder, one app (no /*), one address, one port,
        // a sibling whose NAME is a prefix ("cwd" vs "cwd_global"), and an empty address or port.
        let other = rule("/Users/u/Library/Application Support/other/*", true);
        let app = rule(&format!("{KERNEL}/chrome_158/SunBrowser.app"), true);
        let mut narrow = block_rule();
        narrow.addr = "1.2.3.4".into();
        let mut narrow_port = block_rule();
        narrow_port.port = "443".into();
        let sibling = rule("/Users/u/Library/Application Support/adspower_global/cwd/*", true);
        let mut empty_addr = block_rule();
        empty_addr.addr = String::new();
        let mut empty_port = block_rule();
        empty_port.port = String::new();
        for r in [other, app, narrow, narrow_port, sibling, empty_addr, empty_port] {
            let v = evaluate(&with_rules(vec![r.clone()]));
            assert_eq!(v.level, GuardLevel::NotConfigured, "{r:?}");
        }
        // LuLu's other spellings of "any" do count.
        let mut cidr = block_rule();
        cidr.addr = "0.0.0.0/0".into();
        cidr.port = "*".into();
        assert_eq!(evaluate(&with_rules(vec![cidr])).level, GuardLevel::Active);
    }

    #[test]
    fn an_allow_rule_that_can_reach_the_browser_overrides_the_block() {
        let in_folder = rule(&format!("{KERNEL}/chrome_158/SunBrowser.app/Contents/MacOS/SunBrowser"), false);
        let dir_in_folder = rule(&format!("{KERNEL}/chrome_158/*"), false);
        let parent_dir = rule("/Users/u/Library/Application Support/*", false);
        let mut global_specific = rule("*", false);
        global_specific.port = "443".into();
        let mut global_addr = rule("*", false);
        global_addr.addr = "1.2.3.4".into();
        let mut tree = rule("/Applications/AdsPower Global.app", false);
        tree.tree = true;
        // "Process + kids" on ANY program reaches what it starts (Terminal, a script, a renamed AdsPower).
        let mut tree_terminal = rule("/Applications/Terminal.app", false);
        tree_terminal.tree = true;
        let mut tree_python = rule("/usr/bin/python3", false);
        tree_python.tree = true;
        // Item rules are found by KEY: an Allow with an old path but the browser's key still applies.
        let mut old_path_same_key = rule("/Users/u/Old/SunBrowser", false);
        old_path_same_key.key = "com.adspower.SunBrowser".into();
        // A regex "localhost" is unanchored: it also matches localhost.evil.com.
        let mut regex_loopback = rule(&format!("{KERNEL}/z"), false);
        regex_loopback.addr = "localhost".into();
        regex_loopback.addr_exact = false;
        let mut specific_in_folder = rule(&format!("{KERNEL}/x"), false);
        specific_in_folder.addr = "1.2.3.4".into();
        specific_in_folder.port = "443".into();
        for r in [in_folder, dir_in_folder, parent_dir, global_specific, global_addr, tree, tree_terminal, tree_python, old_path_same_key, regex_loopback, specific_in_folder] {
            let v = evaluate(&with_rules(vec![block_rule(), r.clone()]));
            assert_eq!((v.level, v.problems.clone()), (GuardLevel::Problem, vec![GuardProblem::AllowRuleOverrides]), "{r:?}");
        }
    }

    #[test]
    fn allow_rules_that_cannot_reach_the_browser_are_harmless() {
        let mut lo = rule(&format!("{KERNEL}/x"), false);
        lo.addr = "127.0.0.1".into();
        let mut off = rule(&format!("{KERNEL}/y"), false);
        off.disabled = true;
        let outside = rule("/Applications/AdsPower Global.app", false);
        let global_any = rule("*", false); // considered first; the directory block still wins
        let other_dir = rule("/Users/u/Documents/*", false);
        let unrelated_block = rule("/Applications/Foo.app", true);
        let v = evaluate(&with_rules(vec![block_rule(), lo, off, outside, global_any, other_dir, unrelated_block]));
        assert_eq!((v.level, v.problems), (GuardLevel::Active, vec![]));
    }

    #[test]
    fn a_rule_keyed_like_a_program_inside_the_folder_counts_even_with_another_path() {
        // The key of a rule that lives inside the folder is the program's identity for LuLu.
        let mut inside = rule(&format!("{KERNEL}/chrome_158/Helper"), true);
        inside.key = "com.vendor.helper".into();
        let mut elsewhere = rule("/somewhere/else/Helper", false);
        elsewhere.key = "com.vendor.helper".into();
        let v = evaluate(&with_rules(vec![block_rule(), inside, elsewhere]));
        assert_eq!((v.level, v.problems), (GuardLevel::Problem, vec![GuardProblem::AllowRuleOverrides]));
        // An unrelated key is harmless.
        let mut other = rule("/somewhere/else/Other", false);
        other.key = "com.vendor.other".into();
        assert_eq!(evaluate(&with_rules(vec![block_rule(), other])).level, GuardLevel::Active);
    }

    #[test]
    fn anything_the_vendor_signed_counts_as_the_kernel_but_the_adspower_app_does_not() {
        let team = "(Y28UF294S5)";
        // chromedriver lives in the kernel folder; an Allow for it stored elsewhere must still count.
        let mut chromedriver = rule("/old/chromedriver", false);
        chromedriver.key = format!("org.chromium.chromedriver:Developer ID Application: Zhiqiang Sun {team}");
        assert_eq!(problems_of(&with_rules(vec![block_rule(), chromedriver])), vec![GuardProblem::AllowRuleOverrides]);
        // The real AdsPower app and its helper (keys as seen on a real Mac) are fine.
        let mut app = allow_app();
        app.key = format!("com.adspower.global:Developer ID Application: Zhiqiang Sun {team}");
        let mut helper = rule("/Applications/AdsPower Global.app/Contents/Frameworks/AdsPower Global Helper.app", false);
        helper.key = format!("com.adspower.global.helper:Developer ID Application: Zhiqiang Sun {team}");
        assert_eq!(evaluate(&with_rules(vec![block_rule(), app, helper])).level, GuardLevel::Active);
        // Another vendor's key is unrelated.
        let mut other = rule("/x/other", false);
        other.key = "com.other.app:Developer ID Application: Someone Else (ABCDE12345)".into();
        assert_eq!(evaluate(&with_rules(vec![block_rule(), other])).level, GuardLevel::Active);
    }

    #[test]
    fn tray_line_warns_only_when_it_matters() {
        let v = |level| FirewallGuardView { level, problems: vec![], kernel_dir: String::new() };
        assert_eq!(tray_line(&v(GuardLevel::Problem), false).0, TrayState::Warning);
        assert_eq!(tray_line(&v(GuardLevel::Active), false).0, TrayState::Active);
        assert_eq!(tray_line(&v(GuardLevel::Unknown), true).0, TrayState::Unknown, "unreadable is never shown as active or as ok");
        // Never set up: quiet. Once relied on: the same level is a warning.
        for level in [GuardLevel::NotConfigured, GuardLevel::NotInstalled, GuardLevel::NotApplicable] {
            assert_eq!(tray_line(&v(level), false).0, TrayState::NotSet, "{level:?}");
            assert_eq!(tray_line(&v(level), true).0, TrayState::Warning, "{level:?}");
        }
        assert!(tray_line(&v(GuardLevel::Active), false).1.contains("not a live test"));
    }

    #[test]
    fn reliance_is_remembered_once_a_block_rule_was_seen() {
        assert!(!relied_after(false, GuardLevel::NotConfigured));
        assert!(!relied_after(false, GuardLevel::Unknown));
        assert!(relied_after(false, GuardLevel::Active));
        assert!(relied_after(false, GuardLevel::Problem));
        assert!(relied_after(true, GuardLevel::NotInstalled), "stays remembered");
    }

    #[test]
    fn a_plain_loopback_address_is_harmless_but_not_a_regex() {
        let mut plain = rule(&format!("{KERNEL}/x"), false);
        plain.addr = "127.0.0.1".into();
        assert_eq!(evaluate(&with_rules(vec![block_rule(), plain])).level, GuardLevel::Active);
    }

    #[test]
    fn what_cannot_be_read_is_unknown_never_active() {
        for inputs in [
            GuardInputs { rules: None, ..good() },
            GuardInputs { filter: FilterState::Unreadable, ..good() },
            GuardInputs { prefs: None, ..good() },
        ] {
            assert_eq!(evaluate(&inputs).level, GuardLevel::Unknown);
        }
        // A definite problem still wins over an unreadable file (when the rules were readable).
        let v = evaluate(&GuardInputs { extension_running: false, prefs: None, ..good() });
        assert_eq!(v.level, GuardLevel::Problem);
    }

    // ----- parsing, with synthetic NSKeyedArchiver plists -----

    fn s(x: &str) -> Value {
        Value::String(x.into())
    }
    fn uid(i: u64) -> Value {
        Value::Uid(Uid::new(i))
    }
    fn int(n: i64) -> Value {
        Value::Integer(n.into())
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
    /// scope/pid/expiration: None -> `$null`.
    #[allow(clippy::too_many_arguments)]
    fn rules_archive(path: &str, action: i64, disabled: Option<i64>, addr: &str, port: &str, scope: Option<i64>, pid: Option<i64>, expiry: bool) -> Value {
        // 0 $null, 1 path, 2 addr, 3 port, 4 action, 5 isDisabled, 6 scope, 7 pid, 8 expiration, 9 the rule
        let opt = |n: Option<i64>| n.map(int).unwrap_or_else(|| s("$null"));
        archive(vec![
            s("$null"),
            s(path),
            s(addr),
            s(port),
            int(action),
            opt(disabled),
            opt(scope),
            opt(pid),
            if expiry { dict(vec![("NS.time", Value::Real(8.0e8))]) } else { s("$null") },
            dict(vec![
                ("path", uid(1)),
                ("endpointAddr", uid(2)),
                ("endpointPort", uid(3)),
                ("action", uid(4)),
                ("isDisabled", uid(5)),
                ("scope", uid(6)),
                ("pid", uid(7)),
                ("expiration", uid(8)),
            ]),
        ])
    }

    #[test]
    fn parses_a_rule_with_uid_references() {
        let v = rules_archive("/x/y/*", 0, None, "*", "*", Some(0), None, false);
        assert_eq!(
            parse_rules(&v),
            Some(vec![RuleInfo { path: "/x/y/*".into(), block: true, disabled: false, tree: false, temporary: false, key: String::new(), addr_exact: false, addr: "*".into(), port: "*".into() }])
        );
        let v = rules_archive("/x/app", 1, Some(1), "1.2.3.4", "443", Some(2), None, false);
        let r = &parse_rules(&v).unwrap()[0];
        assert_eq!((r.block, r.disabled, r.tree, r.addr.as_str(), r.port.as_str()), (false, true, true, "1.2.3.4", "443"));
        assert_eq!(parse_rules(&Value::String("not a plist".into())), None);
        assert_eq!(parse_rules(&dict(vec![("a", s("b"))])), None, "no $objects");
    }

    #[test]
    fn parses_the_key_and_whether_the_address_is_a_plain_string() {
        // 0 $null, 1 path, 2 addr, 3 port, 4 action, 5 key, 6 address type, 7 the rule
        let rule_with = |ty: i64| {
            archive(vec![
                s("$null"),
                s("/x/app"),
                s("127.0.0.1"),
                s("*"),
                int(1),
                s("com.vendor.app"),
                int(ty),
                dict(vec![
                    ("path", uid(1)),
                    ("endpointAddr", uid(2)),
                    ("endpointPort", uid(3)),
                    ("action", uid(4)),
                    ("key", uid(5)),
                    ("isEndpointAddrRegex", uid(6)),
                ]),
            ])
        };
        let r = &parse_rules(&rule_with(0)).unwrap()[0];
        assert_eq!((r.key.as_str(), r.addr_exact), ("com.vendor.app", true));
        for ty in [1, 2, 3] {
            assert!(!parse_rules(&rule_with(ty)).unwrap()[0].addr_exact, "type {ty} (regex/CIDR/glob) is not a plain address");
        }
    }

    #[test]
    fn a_pid_or_an_expiry_makes_a_rule_temporary() {
        assert!(parse_rules(&rules_archive("/x/*", 0, None, "*", "*", None, Some(123), false)).unwrap()[0].temporary);
        assert!(parse_rules(&rules_archive("/x/*", 0, None, "*", "*", None, None, true)).unwrap()[0].temporary);
        assert!(!parse_rules(&rules_archive("/x/*", 0, None, "*", "*", None, None, false)).unwrap()[0].temporary);
    }

    #[test]
    fn a_dangling_uid_does_not_panic_or_invent_values() {
        // The path reference points past the end of $objects: the rule gets an empty path (never "covers").
        let v = archive(vec![
            s("$null"),
            int(0),
            dict(vec![("path", uid(99)), ("endpointAddr", uid(1)), ("endpointPort", uid(1)), ("action", uid(1))]),
        ]);
        let rules = parse_rules(&v).unwrap();
        assert_eq!(rules.len(), 1);
        assert_eq!(rules[0].path, "");
    }

    fn filter_archive(configs: &[(&str, bool, bool)]) -> Value {
        // objects: 0 $null, then per config: bundle string, provider dict, [enabled value], config dict
        let mut objects = vec![s("$null")];
        for (bundle, enabled, enabled_behind_uid) in configs {
            let base = objects.len() as u64;
            objects.push(s(bundle)); // base
            objects.push(dict(vec![("DataProviderBundleIdentifier", uid(base))])); // base+1
            let enabled_value = if *enabled_behind_uid {
                objects.push(Value::Boolean(*enabled)); // base+2
                uid(base + 2)
            } else {
                Value::Boolean(*enabled)
            };
            objects.push(dict(vec![("Provider", uid(base + 1)), ("Enabled", enabled_value)]));
        }
        archive(objects)
    }

    #[test]
    fn parses_the_lulu_content_filter_state() {
        let lulu = "com.objective-see.lulu.extension";
        assert_eq!(parse_filter_state(&filter_archive(&[(lulu, true, false)])), FilterState::Enabled);
        assert_eq!(parse_filter_state(&filter_archive(&[(lulu, false, false)])), FilterState::Disabled);
        // Enabled stored behind a Uid reference.
        assert_eq!(parse_filter_state(&filter_archive(&[(lulu, true, true)])), FilterState::Enabled);
        assert_eq!(parse_filter_state(&filter_archive(&[(lulu, false, true)])), FilterState::Disabled);
        // Only Apple's own firewall is configured: LuLu's filter was never approved.
        assert_eq!(parse_filter_state(&filter_archive(&[("com.apple.ALF.ApplicationFirewall", false, false)])), FilterState::NotConfigured);
        // Several LuLu entries: any enabled one counts, whatever the order.
        assert_eq!(parse_filter_state(&filter_archive(&[(lulu, false, false), (lulu, true, false)])), FilterState::Enabled);
        assert_eq!(parse_filter_state(&filter_archive(&[(lulu, true, false), (lulu, false, false)])), FilterState::Enabled);
        assert_eq!(parse_filter_state(&Value::String("x".into())), FilterState::Unreadable);
    }

    #[test]
    fn parses_lulu_preferences_including_the_allow_list() {
        let p = |pairs: Vec<(&str, Value)>| parse_lulu_prefs(&dict(pairs));
        assert_eq!(p(vec![("disabled", Value::Boolean(true))]), Some(LuluPrefs { disabled: true, allow_list_active: false }));
        assert_eq!(p(vec![("disabled", Value::Boolean(false))]), Some(LuluPrefs { disabled: false, allow_list_active: false }));
        // The real file stores useAllowList as the integer 0.
        assert!(!p(vec![("disabled", Value::Boolean(false)), ("useAllowList", int(0)), ("allowList", s(""))]).unwrap().allow_list_active);
        // Switched on but empty: LuLu ignores it.
        assert!(!p(vec![("disabled", Value::Boolean(false)), ("useAllowList", int(1)), ("allowList", s(""))]).unwrap().allow_list_active);
        assert!(p(vec![("disabled", Value::Boolean(false)), ("useAllowList", int(1)), ("allowList", s("/x/list.txt"))]).unwrap().allow_list_active);
        assert_eq!(p(vec![("other", Value::Boolean(false))]), None);
    }

    #[test]
    fn kernel_folder_is_under_the_home_directory() {
        // Compare path components, not text: Windows joins with a backslash.
        let p = kernel_dir_for(Path::new("/Users/u"));
        assert!(p.starts_with("/Users/u"));
        assert!(p.ends_with("Library/Application Support/adspower_global/cwd_global"));
        assert_eq!(p.components().count(), Path::new("/Users/u/Library/Application Support/adspower_global/cwd_global").components().count());
    }

    #[test]
    fn the_extension_pattern_is_anchored_and_has_no_wildcard() {
        // pgrep -f takes a POSIX regex; checked against the real process and a lookalike by hand.
        assert!(EXTENSION_PATTERN.starts_with('^') && EXTENSION_PATTERN.ends_with('$'));
        assert!(!EXTENSION_PATTERN.contains(".*"), "no wildcard that could match a log stream command line");
    }

    /// Run by hand on a Mac that has LuLu: `cargo test real_files -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn real_files_on_this_machine() {
        let v = check_blocking();
        println!("guard on this machine: {v:?}");
        let ne = read_plist(NE_CONFIG).map(|p| parse_filter_state(&p));
        let rules = read_plist(LULU_RULES).and_then(|p| parse_rules(&p));
        let prefs = read_plist(LULU_PREFS).as_ref().and_then(parse_lulu_prefs);
        println!("filter: {ne:?}; prefs: {prefs:?}; rules parsed: {:?}", rules.as_ref().map(|r| r.len()));
        assert!(rules.is_some(), "rules.plist must parse");
    }
}
