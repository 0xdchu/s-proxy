//! Profile-first flow orchestrator.
//!
//! One button ("Bật") runs, in this fixed order:
//! `Preflight -> Tunnel -> VerifyIp -> AssignProxy -> OpenProfile`.
//! A profile is NEVER opened before `VerifyIp` passed in the same run, and every
//! failure after a tunnel was built stops that tunnel (no orphan `running` slot).
//!
//! Everything that touches the network, the VPN or the browser provider sits
//! behind [`FlowEnv`], so the ordering and cleanup rules are unit-tested with a
//! fake environment (see `tests`). `lib.rs` provides the real implementation.
//! Intent/plan: `intent/2026-11-30-profile-first-flow*.md`.

use crate::browser_profiles::BrowserProvider;
use crate::settings::SlotMode;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::future::Future;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

/// Alternative servers tried after the first one when the exit IP leaks or cannot be verified.
pub const MAX_ALT_SERVERS: usize = 2;

// ---------------------------------------------------------------------------
// Steps, errors, results
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FlowStep {
    Preflight,
    Tunnel,
    VerifyIp,
    AssignProxy,
    OpenProfile,
    CloseProfile,
    StopTunnel,
}

/// 1-based position and total, for "Bước 3/5". Providers that cannot open a
/// profile automatically skip the last step of Bật and the first step of Tắt.
pub fn step_position(step: FlowStep, can_open: bool) -> (usize, usize) {
    match step {
        FlowStep::Preflight => (1, if can_open { 5 } else { 4 }),
        FlowStep::Tunnel => (2, if can_open { 5 } else { 4 }),
        FlowStep::VerifyIp => (3, if can_open { 5 } else { 4 }),
        FlowStep::AssignProxy => (4, if can_open { 5 } else { 4 }),
        FlowStep::OpenProfile => (5, 5),
        FlowStep::CloseProfile => (1, 2),
        FlowStep::StopTunnel => (if can_open { 2 } else { 1 }, if can_open { 2 } else { 1 }),
    }
}

/// Machine-readable reason; the UI maps it to a localized one-line explanation + fix.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorKind {
    NoCountry,
    ProviderUnreachable,
    TunnelFailed,
    IpLeak,
    IpUnverifiable,
    AssignFailed,
    OpenFailed,
    CloseFailed,
    Busy,
    Cancelled,
    /// The profile opened but no traffic reached our tunnel: it uses another proxy or none.
    ProxyNotUsed,
    /// A background task died unexpectedly.
    Internal,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlowError {
    pub step: FlowStep,
    pub kind: ErrorKind,
    /// Technical detail in English (never contains secrets).
    pub detail: String,
}

impl FlowError {
    pub fn new(step: FlowStep, kind: ErrorKind, detail: impl Into<String>) -> Self {
        Self { step, kind, detail: detail.into() }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct EgressInfo {
    pub exit_ip: String,
    pub country: String,
    pub city: String,
    pub latency_ms: u64,
    /// false when the host ISP IP could not be measured, so "exit != ISP" proves nothing.
    pub isp_known: bool,
}

/// Verdict of the exit-IP check through the local proxy port.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Verify {
    Safe(EgressInfo),
    /// Exit IP equals the host ISP IP.
    Leak(EgressInfo),
    /// No exit IP could be read (tunnel passes no traffic, all probes failed).
    Failed(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Tunnel {
    pub port: u16,
    pub server_id: String,
    pub server_label: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StartOutcome {
    pub port: u16,
    pub server_id: String,
    pub server_label: String,
    pub egress: EgressInfo,
    /// false when the provider cannot open profiles itself (user opens it manually).
    pub opened: bool,
}

// ---------------------------------------------------------------------------
// Environment seam
// ---------------------------------------------------------------------------

/// Everything the orchestrator needs from the outside world. Futures are
/// explicitly `Send` so `run_start` can be `tokio::spawn`ed.
pub trait FlowEnv: Sync {
    fn can_open_auto(&self) -> bool;
    fn report(&self, step: FlowStep);
    fn cancelled(&self) -> bool;

    fn preflight(&self) -> impl Future<Output = Result<(), String>> + Send;
    fn is_profile_open(&self, profile_id: &str) -> impl Future<Output = Result<bool, String>> + Send;
    /// Find/adopt/create the profile's slot, point it at a server of `country`
    /// (skipping `exclude`), and start it. Persists the chosen server.
    fn ensure_tunnel(
        &self,
        profile_id: &str,
        country: &str,
        exclude: &[String],
    ) -> impl Future<Output = Result<Tunnel, String>> + Send;
    fn verify_egress(&self, port: u16) -> impl Future<Output = Verify> + Send;
    fn stop_tunnel(&self, profile_id: &str) -> impl Future<Output = ()> + Send;
    fn assign_proxy(&self, profile_id: &str, port: u16) -> impl Future<Output = Result<(), String>> + Send;
    fn open_profile(&self, profile_id: &str) -> impl Future<Output = Result<(), String>> + Send;
    fn close_profile(&self, profile_id: &str) -> impl Future<Output = Result<(), String>> + Send;
    /// Connections accepted so far on the slot's local proxy port (baseline before opening).
    fn traffic_baseline(&self, port: u16) -> u64;
    /// True once the slot's proxy accepted a new connection after `baseline`: proof that the
    /// opened profile really goes through our tunnel (AdsPower may keep a `proxyid` that
    /// overrides what we assigned, and its API cannot read the proxy back).
    fn wait_for_proxy_traffic(&self, port: u16, baseline: u64) -> impl Future<Output = bool> + Send;
}

/// Loopback, private, link-local, CGNAT, unspecified and IPv6 unique-local/link-local addresses
/// can never be a VPN exit; reading one means the probe did not see the real exit.
pub fn is_non_public_ip(ip: &str) -> bool {
    use std::net::IpAddr;
    match ip.trim().parse::<IpAddr>() {
        Err(_) => true,
        Ok(IpAddr::V4(v4)) => {
            let o = v4.octets();
            v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_unspecified()
                || v4.is_broadcast()
                || (o[0] == 100 && (64..=127).contains(&o[1]))
        }
        Ok(IpAddr::V6(v6)) => {
            let seg0 = v6.segments()[0];
            v6.is_loopback() || v6.is_unspecified() || (seg0 & 0xfe00) == 0xfc00 || (seg0 & 0xffc0) == 0xfe80
        }
    }
}

fn cancelled_err(step: FlowStep) -> FlowError {
    FlowError::new(step, ErrorKind::Cancelled, "Cancelled by user")
}

/// Bật. See module docs for the invariants.
pub async fn run_start<E: FlowEnv>(
    env: &E,
    profile_id: &str,
    country: &str,
) -> Result<StartOutcome, FlowError> {
    let can_open = env.can_open_auto();
    if country.trim().is_empty() {
        return Err(FlowError::new(FlowStep::Preflight, ErrorKind::NoCountry, "No country chosen"));
    }

    // 1. Preflight
    env.report(FlowStep::Preflight);
    env.preflight()
        .await
        .map_err(|d| FlowError::new(FlowStep::Preflight, ErrorKind::ProviderUnreachable, d))?;
    if env.cancelled() {
        return Err(cancelled_err(FlowStep::Preflight));
    }

    // 2-3. Tunnel + VerifyIp, retrying other servers of the same country.
    let mut exclude: Vec<String> = Vec::new();
    let mut last_fail: Option<(ErrorKind, String)> = None;
    let (tunnel, egress) = loop {
        env.report(FlowStep::Tunnel);
        let tunnel = match env.ensure_tunnel(profile_id, country, &exclude).await {
            Ok(t) => t,
            Err(d) => {
                env.stop_tunnel(profile_id).await;
                return Err(match last_fail {
                    // Ran out of servers after a leak/verify failure: report that, it is the real cause.
                    Some((kind, prev)) => FlowError::new(
                        FlowStep::VerifyIp,
                        kind,
                        format!("{prev}; no other server available ({d})"),
                    ),
                    None => FlowError::new(FlowStep::Tunnel, ErrorKind::TunnelFailed, d),
                });
            }
        };
        if env.cancelled() {
            env.stop_tunnel(profile_id).await;
            return Err(cancelled_err(FlowStep::Tunnel));
        }

        env.report(FlowStep::VerifyIp);
        let failure = match env.verify_egress(tunnel.port).await {
            Verify::Safe(info) if is_non_public_ip(&info.exit_ip) => (
                ErrorKind::IpUnverifiable,
                format!("exit {:?} is not a public address", info.exit_ip),
            ),
            Verify::Safe(info) => break (tunnel, info),
            Verify::Leak(info) => (
                ErrorKind::IpLeak,
                format!("exit IP {} equals the host ISP IP", info.exit_ip),
            ),
            Verify::Failed(d) => (ErrorKind::IpUnverifiable, d),
        };

        // Not safe: this tunnel must not stay up while we look for another server.
        env.stop_tunnel(profile_id).await;
        exclude.push(tunnel.server_id.clone());
        if env.cancelled() {
            return Err(cancelled_err(FlowStep::VerifyIp));
        }
        if exclude.len() > MAX_ALT_SERVERS {
            return Err(FlowError::new(
                FlowStep::VerifyIp,
                failure.0,
                format!("{}; tried {} servers", failure.1, exclude.len()),
            ));
        }
        last_fail = Some(failure);
    };

    // 4. AssignProxy (the profile must be closed first: docs don't say a running browser picks up a new proxy)
    env.report(FlowStep::AssignProxy);
    // Checked BEFORE closing anything: a cancel must not close a browser the user had open.
    if env.cancelled() {
        env.stop_tunnel(profile_id).await;
        return Err(cancelled_err(FlowStep::AssignProxy));
    }
    if can_open {
        match env.is_profile_open(profile_id).await {
            Ok(false) => {}
            Ok(true) => {
                if let Err(d) = env.close_profile(profile_id).await {
                    env.stop_tunnel(profile_id).await;
                    return Err(FlowError::new(
                        FlowStep::AssignProxy,
                        ErrorKind::AssignFailed,
                        format!("could not close the running profile: {d}"),
                    ));
                }
            }
            Err(d) => {
                env.stop_tunnel(profile_id).await;
                return Err(FlowError::new(FlowStep::AssignProxy, ErrorKind::ProviderUnreachable, d));
            }
        }
    }
    if let Err(d) = env.assign_proxy(profile_id, tunnel.port).await {
        env.stop_tunnel(profile_id).await;
        return Err(FlowError::new(FlowStep::AssignProxy, ErrorKind::AssignFailed, d));
    }

    // 5. OpenProfile, then prove the profile really uses our tunnel.
    let mut opened = false;
    if can_open {
        if env.cancelled() {
            env.stop_tunnel(profile_id).await;
            return Err(cancelled_err(FlowStep::OpenProfile));
        }
        env.report(FlowStep::OpenProfile);
        let baseline = env.traffic_baseline(tunnel.port);
        if let Err(d) = env.open_profile(profile_id).await {
            // A slow browser may still come up after a reported failure: close it best-effort,
            // then drop the tunnel (a late browser would then have no network, fail-closed).
            let _ = env.close_profile(profile_id).await;
            env.stop_tunnel(profile_id).await;
            return Err(FlowError::new(FlowStep::OpenProfile, ErrorKind::OpenFailed, d));
        }
        // The browser is open now: from here every failure closes it before dropping the tunnel.
        if env.cancelled() {
            let _ = env.close_profile(profile_id).await;
            env.stop_tunnel(profile_id).await;
            return Err(cancelled_err(FlowStep::OpenProfile));
        }
        let used = env.wait_for_proxy_traffic(tunnel.port, baseline).await;
        // A cancel that arrived during the wait must win even if traffic showed up meanwhile.
        if env.cancelled() {
            let _ = env.close_profile(profile_id).await;
            env.stop_tunnel(profile_id).await;
            return Err(cancelled_err(FlowStep::OpenProfile));
        }
        if !used {
            let closed = env.close_profile(profile_id).await;
            env.stop_tunnel(profile_id).await;
            return Err(match closed {
                Ok(()) => FlowError::new(
                    FlowStep::OpenProfile,
                    ErrorKind::ProxyNotUsed,
                    "No traffic from the opened profile reached the tunnel; it may use another proxy or none. The profile was closed",
                ),
                // Opened, not using our tunnel, and we could not close it: it may be browsing
                // on another route right now. This is the loud case.
                Err(d) => FlowError::new(
                    FlowStep::OpenProfile,
                    ErrorKind::CloseFailed,
                    format!("The profile is open but not using the tunnel, and it could not be closed: {d}"),
                ),
            });
        }
        opened = true;
    }

    Ok(StartOutcome {
        port: tunnel.port,
        server_id: tunnel.server_id,
        server_label: tunnel.server_label,
        egress,
        opened,
    })
}

/// Tắt: close the browser first (unless `close_browser` is false: a run that failed before it
/// ever touched the browser must not close one the user opened by hand), then ALWAYS stop the tunnel (even if closing failed:
/// a profile still open then loses its proxy, which is fail-closed).
pub async fn run_stop<E: FlowEnv>(
    env: &E,
    profile_id: &str,
    close_browser: bool,
) -> Result<(), FlowError> {
    let mut close_err = None;
    if close_browser && env.can_open_auto() {
        env.report(FlowStep::CloseProfile);
        if let Err(d) = env.close_profile(profile_id).await {
            close_err = Some(d);
        }
    }
    env.report(FlowStep::StopTunnel);
    env.stop_tunnel(profile_id).await;
    match close_err {
        Some(d) => Err(FlowError::new(FlowStep::CloseProfile, ErrorKind::CloseFailed, d)),
        None => Ok(()),
    }
}

// ---------------------------------------------------------------------------
// Run registry (in-RAM state per profile)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum RunState {
    #[default]
    Off,
    Preparing,
    On,
    Error,
}

#[derive(Debug, Clone)]
pub struct ProfileRun {
    pub state: RunState,
    pub step: Option<FlowStep>,
    pub error: Option<FlowError>,
    pub exit: Option<EgressInfo>,
    pub server_label: String,
    pub port: u16,
    pub opened: bool,
    pub cancel: Arc<AtomicBool>,
    /// External connections (not s-proxy's own checks) the slot's proxy had accepted when the
    /// run became On; only later ones count as the profile's.
    pub traffic_baseline: u64,
    /// Monotonic time the run became On (None until then). `Instant`, so a wall-clock jump
    /// cannot end the grace period early or stretch it.
    pub on_since: Option<std::time::Instant>,
    /// Identity of the proxy counters the baseline belongs to. A restarted tunnel gets new
    /// counters starting at zero; the old baseline must not be applied to them.
    pub traffic_source: usize,
}

impl Default for ProfileRun {
    fn default() -> Self {
        Self {
            state: RunState::Off,
            step: None,
            error: None,
            exit: None,
            server_label: String::new(),
            port: 0,
            opened: false,
            cancel: Arc::new(AtomicBool::new(false)),
            traffic_baseline: 0,
            on_since: None,
            traffic_source: 0,
        }
    }
}

pub fn run_key(provider: BrowserProvider, profile_id: &str) -> String {
    let p = match provider {
        BrowserProvider::Gologin => "gologin",
        BrowserProvider::Manual => "manual",
        BrowserProvider::Adspower => "adspower",
    };
    format!("{p}:{profile_id}")
}

/// Mark a profile `Preparing` and hand out its cancel flag. Refuses a second
/// start while one is running or already on (no double Bật).
pub fn begin_run(
    runs: &mut HashMap<String, ProfileRun>,
    key: &str,
) -> Result<Arc<AtomicBool>, FlowError> {
    if let Some(existing) = runs.get(key) {
        match existing.state {
            RunState::Preparing => {
                return Err(FlowError::new(
                    existing.step.unwrap_or(FlowStep::Preflight),
                    ErrorKind::Busy,
                    "This profile is already starting",
                ))
            }
            RunState::On => {
                return Err(FlowError::new(FlowStep::Preflight, ErrorKind::Busy, "This profile is already on"))
            }
            RunState::Off | RunState::Error => {}
        }
    }
    let cancel = Arc::new(AtomicBool::new(false));
    runs.insert(
        key.to_string(),
        ProfileRun {
            state: RunState::Preparing,
            step: Some(FlowStep::Preflight),
            cancel: Arc::clone(&cancel),
            ..ProfileRun::default()
        },
    );
    Ok(cancel)
}

/// Ask a `Preparing` run to stop at its next checkpoint. True if there was one.
pub fn request_cancel(runs: &HashMap<String, ProfileRun>, key: &str) -> bool {
    match runs.get(key) {
        Some(run) if run.state == RunState::Preparing => {
            run.cancel.store(true, Ordering::SeqCst);
            true
        }
        _ => false,
    }
}

pub fn apply_start_result(run: &mut ProfileRun, res: Result<StartOutcome, FlowError>) {
    match res {
        Ok(o) => {
            run.state = RunState::On;
            run.step = None;
            run.error = None;
            run.port = o.port;
            run.server_label = o.server_label;
            run.exit = Some(o.egress);
            run.opened = o.opened;
        }
        Err(e) if e.kind == ErrorKind::Cancelled => {
            run.state = RunState::Off;
            run.step = None;
            run.error = None;
            run.exit = None;
            run.opened = false;
        }
        Err(e) => {
            run.state = RunState::Error;
            run.step = Some(e.step);
            run.error = Some(e);
            run.exit = None;
            run.opened = false;
        }
    }
}

/// Remember where the external-connection counter stood when the run became On (call right after a
/// start that ended On). `source` identifies the counters (see `traffic_source`).
pub fn mark_traffic_start(run: &mut ProfileRun, external_now: u64, source: usize, now: std::time::Instant) {
    run.traffic_baseline = external_now;
    run.traffic_source = source;
    run.on_since = Some(now);
}

pub fn apply_stop_result(run: &mut ProfileRun, res: Result<(), FlowError>) {
    run.on_since = None;
    run.traffic_baseline = 0;
    run.traffic_source = 0;
    run.step = None;
    run.exit = None;
    run.opened = false;
    match res {
        Ok(()) => {
            run.state = RunState::Off;
            run.error = None;
        }
        Err(e) => {
            // Tunnel is down either way; surface that the browser may still be open.
            run.state = RunState::Error;
            run.step = Some(e.step);
            run.error = Some(e);
        }
    }
}

/// Whether stopping a profile in this state should also close its browser. A run that failed
/// before the browser was involved must never close one the user opened by hand.
pub fn should_close_browser(state: RunState, error: Option<&FlowError>) -> bool {
    match (state, error) {
        (RunState::Error, Some(e)) => match e.kind {
            // We tried to close / open / use the browser: closing again is the intent.
            ErrorKind::AssignFailed
            | ErrorKind::OpenFailed
            | ErrorKind::ProxyNotUsed
            | ErrorKind::CloseFailed => true,
            // A crash: decided by how far the run got.
            ErrorKind::Internal => matches!(
                e.step,
                FlowStep::AssignProxy | FlowStep::OpenProfile | FlowStep::CloseProfile | FlowStep::StopTunnel
            ),
            // Never reached (or could not talk to) the browser.
            ErrorKind::NoCountry
            | ErrorKind::ProviderUnreachable
            | ErrorKind::TunnelFailed
            | ErrorKind::IpLeak
            | ErrorKind::IpUnverifiable
            | ErrorKind::Busy
            | ErrorKind::Cancelled => false,
        },
        _ => true,
    }
}

/// A run that says On while its tunnel is gone is an error, so the user can retry.
/// Returns true when it changed the run.
pub fn reconcile_dead_tunnel(run: &mut ProfileRun, tunnel_running: bool) -> bool {
    if run.state == RunState::On && !tunnel_running {
        run.state = RunState::Error;
        run.error = Some(FlowError::new(
            FlowStep::Tunnel,
            ErrorKind::TunnelFailed,
            "The tunnel stopped while the profile was on",
        ));
        return true;
    }
    false
}

/// True while any profile is starting or on (used to refuse a provider switch).
pub fn any_run_active(runs: &HashMap<String, ProfileRun>) -> bool {
    runs.values().any(|r| matches!(r.state, RunState::Preparing | RunState::On))
}

// ---------------------------------------------------------------------------
// Server and slot choice (pure)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ServerCandidate {
    pub id: String,
    pub country: String,
    pub country_code: String,
    pub load: u32,
}

/// Fixed IP per profile: keep the slot's current server when it still matches the
/// country and was not excluded; otherwise the least-loaded server of the country.
pub fn resolve_server<'a>(
    current_location_id: &str,
    candidates: &'a [ServerCandidate],
    country: &str,
    exclude: &[String],
) -> Option<&'a ServerCandidate> {
    let in_country = |c: &&ServerCandidate| {
        c.country_code.eq_ignore_ascii_case(country) && !exclude.contains(&c.id)
    };
    if !current_location_id.is_empty() {
        if let Some(cur) = candidates.iter().filter(in_country).find(|c| c.id == current_location_id) {
            return Some(cur);
        }
    }
    candidates
        .iter()
        .filter(in_country)
        .min_by(|a, b| a.load.cmp(&b.load).then_with(|| a.id.cmp(&b.id)))
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CountryOption {
    pub code: String,
    pub name: String,
    pub server_count: usize,
    pub best_load: u32,
}

pub fn build_country_options(candidates: &[ServerCandidate]) -> Vec<CountryOption> {
    let mut map: HashMap<String, CountryOption> = HashMap::new();
    for c in candidates {
        let code = c.country_code.to_ascii_uppercase();
        let entry = map.entry(code.clone()).or_insert_with(|| CountryOption {
            code,
            name: c.country.clone(),
            server_count: 0,
            best_load: u32::MAX,
        });
        entry.server_count += 1;
        entry.best_load = entry.best_load.min(c.load);
    }
    let mut out: Vec<CountryOption> = map.into_values().collect();
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()).then_with(|| a.code.cmp(&b.code)));
    out
}

#[derive(Debug, Clone)]
pub struct SlotInfo {
    pub id: String,
    pub mode: SlotMode,
    pub country_code: String,
    pub linked_profile_id: String,
    pub linked_provider: BrowserProvider,
    pub running: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SlotChoice {
    /// The profile already owns this slot.
    Reuse(String),
    /// An unlinked, stopped userspace slot of the same country becomes this profile's.
    Adopt(String),
    Create,
}

/// Order: own slot, then adopt an idle unlinked one of the same country, else create.
/// Never adopts a slot linked to anyone (any provider), a running slot (someone may be
/// using it right now), or a bridge slot.
pub fn choose_slot(
    slots: &[SlotInfo],
    provider: BrowserProvider,
    profile_id: &str,
    country: &str,
) -> SlotChoice {
    if let Some(s) = slots.iter().find(|s| {
        s.mode == SlotMode::UserspaceWg
            && s.linked_profile_id == profile_id
            && s.linked_provider == provider
    }) {
        return SlotChoice::Reuse(s.id.clone());
    }
    if let Some(s) = slots.iter().find(|s| {
        s.mode == SlotMode::UserspaceWg
            && s.linked_profile_id.is_empty()
            && !s.running
            && s.country_code.eq_ignore_ascii_case(country)
    }) {
        return SlotChoice::Adopt(s.id.clone());
    }
    SlotChoice::Create
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::{HashSet, VecDeque};
    use std::sync::Mutex;

    #[derive(Default)]
    struct Fake {
        can_open: bool,
        log: Mutex<Vec<String>>,
        verify: Mutex<VecDeque<Verify>>,
        fail: HashSet<&'static str>,
        open_initially: bool,
        cancel: AtomicBool,
        cancel_on: Option<&'static str>,
        ports: Mutex<u16>,
    }

    impl Fake {
        fn new(can_open: bool, verdicts: Vec<Verify>) -> Self {
            Self {
                can_open,
                verify: Mutex::new(verdicts.into()),
                ports: Mutex::new(10800),
                ..Default::default()
            }
        }
        fn failing(mut self, what: &'static str) -> Self {
            self.fail.insert(what);
            self
        }
        fn push(&self, s: impl Into<String>) {
            let s = s.into();
            if self.cancel_on == Some(s.split('(').next().unwrap_or("")) {
                self.cancel.store(true, Ordering::SeqCst);
            }
            self.log.lock().unwrap().push(s);
        }
        fn calls(&self) -> Vec<String> {
            self.log.lock().unwrap().clone()
        }
        fn has(&self, name: &str) -> bool {
            self.calls().iter().any(|c| c.starts_with(name))
        }
        fn count(&self, name: &str) -> usize {
            self.calls().iter().filter(|c| c.starts_with(name)).count()
        }
    }

    fn safe() -> Verify {
        Verify::Safe(EgressInfo { exit_ip: "84.17.46.12".into(), country: "US".into(), city: "NYC".into(), latency_ms: 40, isp_known: true })
    }
    fn leak() -> Verify {
        Verify::Leak(EgressInfo { exit_ip: "14.187.231.221".into(), ..Default::default() })
    }

    impl FlowEnv for Fake {
        fn can_open_auto(&self) -> bool {
            self.can_open
        }
        fn report(&self, step: FlowStep) {
            self.push(format!("report({step:?})"));
        }
        fn cancelled(&self) -> bool {
            self.cancel.load(Ordering::SeqCst)
        }
        async fn preflight(&self) -> Result<(), String> {
            self.push("preflight");
            if self.fail.contains("preflight") { Err("AdsPower not running".into()) } else { Ok(()) }
        }
        async fn is_profile_open(&self, _p: &str) -> Result<bool, String> {
            self.push("is_open");
            if self.fail.contains("is_open") { Err("api down".into()) } else { Ok(self.open_initially) }
        }
        async fn ensure_tunnel(&self, _p: &str, country: &str, exclude: &[String]) -> Result<Tunnel, String> {
            self.push(format!("tunnel({country},excl={})", exclude.len()));
            if self.fail.contains("tunnel") {
                return Err("wireproxy failed".into());
            }
            let mut port = self.ports.lock().unwrap();
            *port += 1;
            Ok(Tunnel { port: *port, server_id: format!("srv-{}", *port), server_label: format!("{country} #{}", *port) })
        }
        async fn verify_egress(&self, port: u16) -> Verify {
            self.push(format!("verify({port})"));
            self.verify.lock().unwrap().pop_front().unwrap_or_else(safe)
        }
        async fn stop_tunnel(&self, _p: &str) {
            self.push("stop_tunnel");
        }
        async fn assign_proxy(&self, _p: &str, port: u16) -> Result<(), String> {
            self.push(format!("assign({port})"));
            if self.fail.contains("assign") { Err("update refused".into()) } else { Ok(()) }
        }
        async fn open_profile(&self, _p: &str) -> Result<(), String> {
            self.push("open");
            if self.fail.contains("open") { Err("code -1".into()) } else { Ok(()) }
        }
        fn traffic_baseline(&self, _port: u16) -> u64 {
            self.push("baseline");
            7
        }
        async fn wait_for_proxy_traffic(&self, _port: u16, baseline: u64) -> bool {
            self.push(format!("wait_traffic(base={baseline})"));
            !self.fail.contains("traffic")
        }
        async fn close_profile(&self, _p: &str) -> Result<(), String> {
            self.push("close");
            if self.fail.contains("close") { Err("close refused".into()) } else { Ok(()) }
        }
    }

    fn core_calls(f: &Fake) -> Vec<String> {
        f.calls().into_iter().filter(|c| !c.starts_with("report(")).collect()
    }

    #[tokio::test]
    async fn start_happy_path_call_order() {
        let f = Fake::new(true, vec![safe()]);
        let out = run_start(&f, "p1", "US").await.expect("ok");
        assert_eq!(
            core_calls(&f),
            vec!["preflight", "tunnel(US,excl=0)", "verify(10801)", "is_open", "assign(10801)", "baseline", "open", "wait_traffic(base=7)"]
        );
        assert!(out.opened);
        assert_eq!(out.port, 10801);
        assert_eq!(out.egress.exit_ip, "84.17.46.12");
    }

    #[tokio::test]
    async fn leak_retries_two_alt_servers_then_fails_without_assign_or_open() {
        let f = Fake::new(true, vec![leak(), leak(), leak()]);
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::IpLeak);
        assert_eq!(err.step, FlowStep::VerifyIp);
        assert_eq!(f.count("tunnel("), 3);
        assert_eq!(f.count("stop_tunnel"), 3);
        assert!(f.calls().contains(&"tunnel(US,excl=2)".to_string()));
        assert!(!f.has("assign") && !f.has("open") && !f.has("is_open"));
    }

    #[tokio::test]
    async fn leak_then_safe_on_second_server_succeeds() {
        let f = Fake::new(true, vec![leak(), safe()]);
        let out = run_start(&f, "p1", "MY").await.expect("ok");
        assert_eq!(out.port, 10802);
        assert!(f.calls().contains(&"assign(10802)".to_string()));
        assert_eq!(f.count("stop_tunnel"), 1, "the leaking tunnel is stopped, the good one stays up");
    }

    #[tokio::test]
    async fn unverifiable_exit_retries_then_fails() {
        let f = Fake::new(true, vec![Verify::Failed("timeout".into()); 3]);
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::IpUnverifiable);
        assert!(!f.has("assign") && !f.has("open"));
    }

    #[tokio::test]
    async fn out_of_servers_after_leak_reports_the_leak() {
        let f = Fake::new(true, vec![leak()]).failing("tunnel_second");
        // First tunnel ok + leak; make the second ensure_tunnel fail by flipping the flag mid-way.
        struct Flip(Fake);
        impl FlowEnv for Flip {
            fn can_open_auto(&self) -> bool { self.0.can_open_auto() }
            fn report(&self, s: FlowStep) { self.0.report(s) }
            fn cancelled(&self) -> bool { self.0.cancelled() }
            async fn preflight(&self) -> Result<(), String> { self.0.preflight().await }
            async fn is_profile_open(&self, p: &str) -> Result<bool, String> { self.0.is_profile_open(p).await }
            async fn ensure_tunnel(&self, p: &str, c: &str, e: &[String]) -> Result<Tunnel, String> {
                if e.is_empty() { self.0.ensure_tunnel(p, c, e).await } else { Err("no other server in country".into()) }
            }
            async fn verify_egress(&self, port: u16) -> Verify { self.0.verify_egress(port).await }
            async fn stop_tunnel(&self, p: &str) { self.0.stop_tunnel(p).await }
            async fn assign_proxy(&self, p: &str, port: u16) -> Result<(), String> { self.0.assign_proxy(p, port).await }
            async fn open_profile(&self, p: &str) -> Result<(), String> { self.0.open_profile(p).await }
            async fn close_profile(&self, p: &str) -> Result<(), String> { self.0.close_profile(p).await }
            fn traffic_baseline(&self, port: u16) -> u64 {
                self.0.traffic_baseline(port)
            }
            async fn wait_for_proxy_traffic(&self, port: u16, baseline: u64) -> bool {
                self.0.wait_for_proxy_traffic(port, baseline).await
            }
        }
        let flip = Flip(f);
        let err = run_start(&flip, "p1", "IS").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::IpLeak);
        assert_eq!(err.step, FlowStep::VerifyIp);
        assert!(err.detail.contains("no other server"));
        assert!(!flip.0.has("assign") && !flip.0.has("open"));
    }

    #[tokio::test]
    async fn adspower_down_fails_preflight_before_any_tunnel() {
        let f = Fake::new(true, vec![]).failing("preflight");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::ProviderUnreachable);
        assert_eq!(err.step, FlowStep::Preflight);
        assert!(!f.has("tunnel(") && !f.has("stop_tunnel") && !f.has("open"));
    }

    #[tokio::test]
    async fn no_country_is_rejected_without_any_call() {
        let f = Fake::new(true, vec![]);
        let err = run_start(&f, "p1", "  ").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::NoCountry);
        assert!(f.calls().is_empty());
    }

    #[tokio::test]
    async fn tunnel_failure_stops_tunnel_and_reports_tunnel_step() {
        let f = Fake::new(true, vec![]).failing("tunnel");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!((err.step, err.kind), (FlowStep::Tunnel, ErrorKind::TunnelFailed));
        assert_eq!(f.count("stop_tunnel"), 1);
    }

    #[tokio::test]
    async fn assign_failure_stops_tunnel_and_does_not_open() {
        let f = Fake::new(true, vec![safe()]).failing("assign");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!((err.step, err.kind), (FlowStep::AssignProxy, ErrorKind::AssignFailed));
        assert_eq!(f.count("stop_tunnel"), 1);
        assert!(!f.has("open"));
    }

    #[tokio::test]
    async fn open_failure_stops_tunnel() {
        let f = Fake::new(true, vec![safe()]).failing("open");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!((err.step, err.kind), (FlowStep::OpenProfile, ErrorKind::OpenFailed));
        assert_eq!(f.count("stop_tunnel"), 1);
        let calls = core_calls(&f);
        let close = calls.iter().position(|c| c == "close").expect("late browser is closed");
        let stop = calls.iter().rposition(|c| c == "stop_tunnel").unwrap();
        assert!(close < stop, "close the browser before dropping the tunnel");
    }

    #[tokio::test]
    async fn open_profile_is_closed_before_assign() {
        let mut f = Fake::new(true, vec![safe()]);
        f.open_initially = true;
        run_start(&f, "p1", "US").await.expect("ok");
        let calls = core_calls(&f);
        let close = calls.iter().position(|c| c == "close").expect("closed");
        let assign = calls.iter().position(|c| c.starts_with("assign")).expect("assigned");
        let open = calls.iter().position(|c| c == "open").expect("opened");
        assert!(close < assign && assign < open);
    }

    #[tokio::test]
    async fn close_failure_before_assign_stops_tunnel_and_skips_assign() {
        let mut f = Fake::new(true, vec![safe()]).failing("close");
        f.open_initially = true;
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::AssignFailed);
        assert!(!f.has("assign") && !f.has("open"));
        assert_eq!(f.count("stop_tunnel"), 1);
    }

    #[tokio::test]
    async fn cancel_during_tunnel_cleans_up() {
        let mut f = Fake::new(true, vec![safe()]);
        f.cancel_on = Some("tunnel");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::Cancelled);
        assert_eq!(f.count("stop_tunnel"), 1);
        assert!(!f.has("verify") && !f.has("assign") && !f.has("open"));
    }

    #[tokio::test]
    async fn provider_without_open_skips_open_step() {
        let f = Fake::new(false, vec![safe()]);
        let out = run_start(&f, "p1", "US").await.expect("ok");
        assert!(!out.opened);
        assert!(!f.has("is_open") && !f.has("close") && !f.has("open"));
        assert!(f.has("assign"));
    }

    #[tokio::test]
    async fn stop_closes_profile_before_tunnel() {
        let f = Fake::new(true, vec![]);
        run_stop(&f, "p1", true).await.expect("ok");
        assert_eq!(core_calls(&f), vec!["close", "stop_tunnel"]);
    }

    #[tokio::test]
    async fn stop_still_stops_tunnel_when_close_fails() {
        let f = Fake::new(true, vec![]).failing("close");
        let err = run_stop(&f, "p1", true).await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::CloseFailed);
        assert_eq!(core_calls(&f), vec!["close", "stop_tunnel"]);
    }

    #[tokio::test]
    async fn stop_without_open_support_only_stops_tunnel() {
        let f = Fake::new(false, vec![]);
        run_stop(&f, "p1", true).await.expect("ok");
        assert_eq!(core_calls(&f), vec!["stop_tunnel"]);
    }

    #[tokio::test]
    async fn profile_not_using_the_tunnel_is_closed_and_tunnel_stopped() {
        let f = Fake::new(true, vec![safe()]).failing("traffic");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!((err.step, err.kind), (FlowStep::OpenProfile, ErrorKind::ProxyNotUsed));
        let calls = core_calls(&f);
        let wait = calls.iter().position(|c| c.starts_with("wait_traffic")).unwrap();
        let close = calls.iter().rposition(|c| c == "close").expect("browser closed");
        let stop = calls.iter().rposition(|c| c == "stop_tunnel").expect("tunnel stopped");
        assert!(wait < close && close < stop);
    }

    #[tokio::test]
    async fn cancel_during_verify_does_not_close_the_users_browser() {
        let mut f = Fake::new(true, vec![safe()]);
        f.open_initially = true;
        f.cancel_on = Some("verify");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::Cancelled);
        assert!(!f.has("close") && !f.has("is_open") && !f.has("assign") && !f.has("open"));
        assert_eq!(f.count("stop_tunnel"), 1);
    }

    #[tokio::test]
    async fn cancel_after_open_closes_the_profile_and_stops_the_tunnel() {
        let mut f = Fake::new(true, vec![safe()]);
        f.cancel_on = Some("open");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::Cancelled);
        assert!(!f.has("wait_traffic"));
        let calls = core_calls(&f);
        let close = calls.iter().rposition(|c| c == "close").expect("closed");
        let stop = calls.iter().rposition(|c| c == "stop_tunnel").expect("stopped");
        assert!(close < stop);
    }

    #[tokio::test]
    async fn non_public_exit_ip_is_never_accepted_as_safe() {
        let private = Verify::Safe(EgressInfo { exit_ip: "10.0.0.5".into(), isp_known: true, ..Default::default() });
        let f = Fake::new(true, vec![private.clone(), private.clone(), private]);
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::IpUnverifiable);
        assert!(!f.has("assign") && !f.has("open"));
    }

    #[test]
    fn non_public_ip_detection() {
        for ip in ["10.1.2.3", "192.168.0.9", "172.16.5.5", "127.0.0.1", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "", "not-an-ip"] {
            assert!(is_non_public_ip(ip), "{ip:?} must be non-public");
        }
        for ip in ["84.17.46.12", "8.8.8.8", "100.63.0.1", "2a00:1450:4001::1"] {
            assert!(!is_non_public_ip(ip), "{ip:?} must be public");
        }
    }

    #[tokio::test]
    async fn stop_skips_browser_close_when_told() {
        let f = Fake::new(true, vec![]);
        run_stop(&f, "p1", false).await.expect("ok");
        assert_eq!(core_calls(&f), vec!["stop_tunnel"]);
    }

    #[tokio::test]
    async fn proxy_not_used_and_close_failed_is_loud_close_failed() {
        let f = Fake::new(true, vec![safe()]).failing("traffic").failing("close");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::CloseFailed, "an open, unproven profile must not look like a plain failure");
        assert_eq!(f.count("stop_tunnel"), 1);
    }

    #[tokio::test]
    async fn cancel_during_the_traffic_wait_wins_over_late_traffic() {
        let mut f = Fake::new(true, vec![safe()]);
        f.cancel_on = Some("wait_traffic");
        let err = run_start(&f, "p1", "US").await.unwrap_err();
        assert_eq!(err.kind, ErrorKind::Cancelled);
        let calls = core_calls(&f);
        let close = calls.iter().rposition(|c| c == "close").expect("browser closed");
        let stop = calls.iter().rposition(|c| c == "stop_tunnel").expect("tunnel stopped");
        assert!(close < stop);
    }

    #[tokio::test]
    async fn baseline_is_taken_right_before_open() {
        let f = Fake::new(true, vec![safe()]);
        run_start(&f, "p1", "US").await.expect("ok");
        let calls = core_calls(&f);
        let pos = |name: &str| calls.iter().position(|c| c.starts_with(name)).unwrap();
        assert!(pos("assign") < pos("baseline") && pos("baseline") < pos("open") && pos("open") < pos("wait_traffic"));
    }

    fn err_of(kind: ErrorKind, step: FlowStep) -> FlowError {
        FlowError::new(step, kind, "x")
    }

    #[test]
    fn stop_closes_the_browser_only_when_the_run_involved_it() {
        for kind in [ErrorKind::ProviderUnreachable, ErrorKind::TunnelFailed, ErrorKind::IpLeak, ErrorKind::IpUnverifiable] {
            assert!(!should_close_browser(RunState::Error, Some(&err_of(kind, FlowStep::VerifyIp))), "{kind:?}");
        }
        // Could not even ask AdsPower whether the user's own browser is open: leave it alone.
        assert!(!should_close_browser(RunState::Error, Some(&err_of(ErrorKind::ProviderUnreachable, FlowStep::AssignProxy))));
        for kind in [ErrorKind::AssignFailed, ErrorKind::OpenFailed, ErrorKind::ProxyNotUsed, ErrorKind::CloseFailed] {
            assert!(should_close_browser(RunState::Error, Some(&err_of(kind, FlowStep::OpenProfile))), "{kind:?}");
        }
        assert!(should_close_browser(RunState::Error, Some(&err_of(ErrorKind::Internal, FlowStep::OpenProfile))));
        assert!(!should_close_browser(RunState::Error, Some(&err_of(ErrorKind::Internal, FlowStep::Tunnel))));
        assert!(should_close_browser(RunState::On, None));
    }

    #[test]
    fn dead_tunnel_under_an_on_run_becomes_retryable() {
        let mut run = ProfileRun { state: RunState::On, ..ProfileRun::default() };
        assert!(!reconcile_dead_tunnel(&mut run, true));
        assert_eq!(run.state, RunState::On);
        assert!(reconcile_dead_tunnel(&mut run, false));
        assert_eq!(run.state, RunState::Error);
        let mut runs = HashMap::new();
        runs.insert("adspower:p1".to_string(), run);
        assert!(!any_run_active(&runs), "an errored run is not active");
        assert!(begin_run(&mut runs, "adspower:p1").is_ok(), "retry is allowed after reconcile");
        assert!(any_run_active(&runs), "a starting run is active");
    }

    #[test]
    fn traffic_start_is_marked_on_and_cleared_on_stop_and_restart() {
        let mut runs = HashMap::new();
        let key = run_key(BrowserProvider::Manual, "p1");
        begin_run(&mut runs, &key).unwrap();
        assert!(runs[&key].on_since.is_none(), "a starting run has no traffic window yet");
        let run = runs.get_mut(&key).unwrap();
        let t0 = std::time::Instant::now();
        mark_traffic_start(run, 7, 0xABC, t0);
        assert_eq!((run.traffic_baseline, run.traffic_source, run.on_since), (7, 0xABC, Some(t0)));
        apply_stop_result(run, Ok(()));
        assert_eq!((run.traffic_baseline, run.traffic_source), (0, 0));
        assert!(run.on_since.is_none(), "stop clears the window");
        mark_traffic_start(run, 9, 0xDEF, t0);
        run.state = RunState::Error;
        begin_run(&mut runs, &key).unwrap();
        assert!(runs[&key].on_since.is_none() && runs[&key].traffic_baseline == 0, "a retry starts a fresh window");
    }

    #[test]
    fn step_positions() {
        assert_eq!(step_position(FlowStep::VerifyIp, true), (3, 5));
        assert_eq!(step_position(FlowStep::VerifyIp, false), (3, 4));
        assert_eq!(step_position(FlowStep::OpenProfile, true), (5, 5));
    }

    #[test]
    fn double_start_rejected_and_error_state_can_retry() {
        let mut runs = HashMap::new();
        let key = run_key(BrowserProvider::Adspower, "p1");
        begin_run(&mut runs, &key).expect("first start");
        assert_eq!(begin_run(&mut runs, &key).unwrap_err().kind, ErrorKind::Busy);

        apply_start_result(runs.get_mut(&key).unwrap(), Err(FlowError::new(FlowStep::VerifyIp, ErrorKind::IpLeak, "x")));
        assert_eq!(runs[&key].state, RunState::Error);
        begin_run(&mut runs, &key).expect("retry after error");

        apply_start_result(
            runs.get_mut(&key).unwrap(),
            Ok(StartOutcome { port: 10801, server_id: "s".into(), server_label: "l".into(), egress: EgressInfo::default(), opened: true }),
        );
        assert_eq!(runs[&key].state, RunState::On);
        assert_eq!(begin_run(&mut runs, &key).unwrap_err().kind, ErrorKind::Busy);
    }

    #[test]
    fn cancel_flag_only_for_preparing_and_cancelled_result_goes_off() {
        let mut runs = HashMap::new();
        let key = run_key(BrowserProvider::Adspower, "p1");
        assert!(!request_cancel(&runs, &key));
        let flag = begin_run(&mut runs, &key).unwrap();
        assert!(request_cancel(&runs, &key));
        assert!(flag.load(Ordering::SeqCst));
        apply_start_result(runs.get_mut(&key).unwrap(), Err(cancelled_err(FlowStep::Tunnel)));
        assert_eq!(runs[&key].state, RunState::Off);
        assert!(runs[&key].error.is_none());
    }

    #[test]
    fn run_keys_do_not_collide_across_providers() {
        assert_ne!(run_key(BrowserProvider::Adspower, "x"), run_key(BrowserProvider::Gologin, "x"));
    }

    fn cand(id: &str, cc: &str, load: u32) -> ServerCandidate {
        ServerCandidate { id: id.into(), country: format!("Country {cc}"), country_code: cc.into(), load }
    }

    #[test]
    fn pick_server_lowest_load_excluding() {
        let c = vec![cand("a", "US", 40), cand("b", "US", 10), cand("c", "US", 10), cand("d", "MY", 1)];
        assert_eq!(resolve_server("", &c, "US", &[]).unwrap().id, "b");
        assert_eq!(resolve_server("", &c, "us", &["b".into()]).unwrap().id, "c");
        assert_eq!(resolve_server("", &c, "US", &["a".into(), "b".into(), "c".into()]), None);
        assert_eq!(resolve_server("", &c, "DE", &[]), None);
    }

    #[test]
    fn keeps_current_server_when_country_matches_and_not_excluded() {
        let c = vec![cand("a", "US", 90), cand("b", "US", 5), cand("m", "MY", 1)];
        assert_eq!(resolve_server("a", &c, "US", &[]).unwrap().id, "a", "fixed IP wins over lower load");
        assert_eq!(resolve_server("a", &c, "US", &["a".into()]).unwrap().id, "b");
        assert_eq!(resolve_server("m", &c, "US", &[]).unwrap().id, "b", "country changed: current server no longer valid");
    }

    #[test]
    fn country_options_group_sort_and_best_load() {
        let c = vec![cand("a", "US", 40), cand("b", "US", 10), cand("d", "MY", 7)];
        let opts = build_country_options(&c);
        assert_eq!(opts.len(), 2);
        assert_eq!(opts[0].code, "MY");
        assert_eq!((opts[1].code.as_str(), opts[1].server_count, opts[1].best_load), ("US", 2, 10));
    }

    fn slot(id: &str, mode: SlotMode, cc: &str, linked: &str, prov: BrowserProvider, running: bool) -> SlotInfo {
        SlotInfo { id: id.into(), mode, country_code: cc.into(), linked_profile_id: linked.into(), linked_provider: prov, running }
    }

    #[test]
    fn adopt_unlinked_slot_same_country() {
        let slots = vec![
            slot("my", SlotMode::UserspaceWg, "MY", "", BrowserProvider::Gologin, false),
            slot("ca", SlotMode::UserspaceWg, "CA", "", BrowserProvider::Gologin, false),
        ];
        assert_eq!(choose_slot(&slots, BrowserProvider::Adspower, "p1", "my"), SlotChoice::Adopt("my".into()));
        assert_eq!(choose_slot(&slots, BrowserProvider::Adspower, "p1", "US"), SlotChoice::Create);
    }

    #[test]
    fn never_adopt_linked_running_or_bridge_slot() {
        let slots = vec![
            slot("bridge", SlotMode::AdapterBridge, "MY", "", BrowserProvider::Gologin, false),
            slot("linked", SlotMode::UserspaceWg, "MY", "other", BrowserProvider::Adspower, false),
            slot("stale", SlotMode::UserspaceWg, "MY", "gl-1", BrowserProvider::Gologin, false),
            slot("busy", SlotMode::UserspaceWg, "MY", "", BrowserProvider::Gologin, true),
        ];
        assert_eq!(choose_slot(&slots, BrowserProvider::Adspower, "p1", "MY"), SlotChoice::Create);
    }

    #[test]
    fn own_slot_is_reused_even_for_another_country() {
        let slots = vec![
            slot("my", SlotMode::UserspaceWg, "MY", "", BrowserProvider::Gologin, false),
            slot("mine", SlotMode::UserspaceWg, "CA", "p1", BrowserProvider::Adspower, false),
        ];
        assert_eq!(choose_slot(&slots, BrowserProvider::Adspower, "p1", "MY"), SlotChoice::Reuse("mine".into()));
        // Same profile id under another provider does not count as ours.
        assert_ne!(choose_slot(&slots, BrowserProvider::Gologin, "p1", "XX"), SlotChoice::Reuse("mine".into()));
    }
}
