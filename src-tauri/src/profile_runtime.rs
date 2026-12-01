//! Glue between the pure orchestrator (`profile_flow`) and the running app:
//! the real [`FlowEnv`], the three IPC commands (`set_profile_country`,
//! `start_profile`, `stop_profile`) and the snapshot views for the Profile screen.
//!
//! A profile owns exactly one `userspace_wg` slot (`linked_profile_*` on the slot is
//! the binding), so `state.json` is unchanged. Slots are an internal detail here.

use crate::browser_profiles::{
    close_profile_blocking, open_profile_blocking, profile_is_open_blocking, BrowserProfileSummary,
    provider_preflight_blocking, update_profile_proxy_blocking, BrowserCredentials, BrowserProvider,
};
use crate::gologin::{
    check_slot_egress_blocking, detect_host_isp_ip_with_interface_blocking, EgressCheckResult, LeakStatus,
};
use crate::profile_flow::{
    apply_start_result, apply_stop_result, begin_run, build_country_options, choose_slot, mark_traffic_start,
    reconcile_dead_tunnel, request_cancel, should_close_browser,
    resolve_server, run_key, run_start, run_stop, step_position, CountryOption, EgressInfo, ErrorKind, StartOutcome,
    FlowEnv, FlowError, FlowStep, RunState, ServerCandidate, SlotChoice, SlotInfo, Tunnel, Verify,
};
use crate::providers::VpnProvider;
use crate::settings::{
    save_state_to_path, state_file_path, validate_slots, ProxySlotConfig, SlotMode, DEFAULT_MAX_PORT,
};
use crate::surfshark::SurfsharkLocation;
use crate::wireguard::resolve_wireproxy_binary;
use crate::{start_slot_internal, HubCore, HubSnapshot, SharedHub, SlotRuntimeStatus};
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::State;

// ---------------------------------------------------------------------------
// Snapshot views
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum LinkState {
    #[default]
    Idle,
    Ok,
    Error,
}

/// Last known result of talking to the antidetect browser (set by `fetch_browser_profiles`).
#[derive(Debug, Clone, Default)]
pub struct BrowserLink {
    pub state: LinkState,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileCardView {
    pub provider: BrowserProvider,
    pub id: String,
    pub name: String,
    pub country_code: String,
    pub server_label: String,
    /// Local proxy of this profile's slot, e.g. `socks5://127.0.0.1:10801` ("" when no slot yet).
    pub proxy_uri: String,
    pub port: u16,
    pub state: RunState,
    pub step: Option<FlowStep>,
    pub step_index: usize,
    pub step_total: usize,
    pub exit: Option<EgressInfo>,
    pub error: Option<FlowError>,
    pub can_open_auto: bool,
    pub opened: bool,
    /// Evidence that the profile's browser talks to this tunnel. Only for a profile that is On
    /// and that s-proxy cannot open itself (Manual, GoLogin); None otherwise.
    pub traffic: Option<TrafficView>,
}

/// How long a freshly turned-on profile may stay quiet before we call it silent.
pub const TRAFFIC_GRACE: std::time::Duration = std::time::Duration::from_secs(30);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TrafficLevel {
    /// On for less than the grace period, nothing seen yet.
    Waiting,
    /// At least one connection reached this proxy port since the profile was turned on.
    Seen,
    /// Grace period over and still nothing: the profile may not be using this proxy.
    Silent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrafficView {
    pub level: TrafficLevel,
    /// Connections accepted on the port since the profile was turned on (s-proxy's own checks
    /// excluded). Any local program counts: this is a hint, not proof about the browser.
    pub connections: u64,
    /// Seconds since the profile was turned on.
    pub on_for_secs: u64,
}

/// Pure: classify the traffic on a slot's port since the run became On.
/// `external_now` is the proxy's external-connection count now; below the baseline (counters
/// reset) counts as zero. `now` earlier than `on_since` counts as zero elapsed time.
pub fn traffic_view(on_since: std::time::Instant, baseline: u64, external_now: u64, now: std::time::Instant) -> TrafficView {
    let connections = external_now.saturating_sub(baseline);
    let elapsed = now.saturating_duration_since(on_since);
    let level = if connections > 0 {
        TrafficLevel::Seen
    } else if elapsed < TRAFFIC_GRACE {
        TrafficLevel::Waiting
    } else {
        TrafficLevel::Silent
    };
    TrafficView { level, connections, on_for_secs: elapsed.as_secs() }
}

/// The counters of the proxy listening for the slot on `port`, if it is running.
pub fn slot_metrics(core: &HubCore, port: u16) -> Option<Arc<crate::proxy_engine::ProxyMetrics>> {
    let slot = core.persisted.slots.iter().find(|s| s.port == port)?;
    Some(Arc::clone(&core.runtimes.get(&slot.id)?.proxy_handle.as_ref()?.metrics))
}

/// Run a request that s-proxy itself sends through a slot's port (an exit-IP check). While it runs
/// the port's external count is frozen, and everything accepted meanwhile is booked as internal, so
/// the check can never look like the browser's traffic (neither while it runs nor afterwards). A real
/// browser connection in the same window is hidden too: that can only delay or hide traffic, never invent it.
pub fn counting_internal<R>(metrics: Option<Arc<crate::proxy_engine::ProxyMetrics>>, f: impl FnOnce() -> R) -> R {
    struct EndOnDrop(Option<Arc<crate::proxy_engine::ProxyMetrics>>);
    impl Drop for EndOnDrop {
        fn drop(&mut self) {
            if let Some(m) = &self.0 {
                m.end_internal_check();
            }
        }
    }
    if let Some(m) = &metrics {
        m.begin_internal_check();
    }
    let _end = EndOnDrop(metrics); // ends the window even if the check panics
    f()
}


#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserLinkView {
    pub provider: BrowserProvider,
    pub state: LinkState,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupStatus {
    pub browser: BrowserLinkView,
    pub wg_key: bool,
    pub wireproxy: bool,
    pub ready: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProtectionLevel {
    /// Every profile that is on has a verified exit IP different from the host ISP IP.
    Protected,
    /// At least one profile is on but the host ISP IP could not be measured, so the
    /// "exit differs from ISP" check proved nothing (flow rule §4.5: never silent).
    Unverified,
    Unsafe,
    Idle,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProtectionView {
    pub level: ProtectionLevel,
    pub reason: String,
    pub active_count: usize,
}

pub struct ProfileViews {
    pub profiles: Vec<ProfileCardView>,
    pub countries: Vec<CountryOption>,
    pub setup: SetupStatus,
    pub protection: ProtectionView,
}

fn surfshark_candidates(locs: &[SurfsharkLocation]) -> Vec<ServerCandidate> {
    locs.iter()
        .map(|l| ServerCandidate {
            id: l.id.clone(),
            country: l.country.clone(),
            country_code: l.country_code.clone(),
            load: l.load,
        })
        .collect()
}

fn linked_slot<'a>(
    core: &'a HubCore,
    provider: BrowserProvider,
    profile_id: &str,
) -> Option<&'a ProxySlotConfig> {
    core.persisted.slots.iter().find(|s| {
        s.mode == SlotMode::UserspaceWg
            && s.linked_profile_id == profile_id
            && s.linked_profile_provider == provider
    })
}

/// Apply a finished start to its run and, if it ended On, mark where the traffic counter stands.
/// One function, one lock: the state change and the baseline cannot be separated by a connection.
pub fn finish_start(core: &mut HubCore, key: &str, mut res: Result<StartOutcome, FlowError>, now: std::time::Instant) {
    if let Some(run) = core.profile_runs.get_mut(key) {
        // A crash is attributed to the step it died in, not to the first one.
        if let (Err(e), Some(last)) = (&mut res, run.step) {
            if e.kind == ErrorKind::Internal {
                e.step = last;
            }
        }
        apply_start_result(run, res);
    }
    mark_traffic_if_on(core, key, now);
}

/// After a start result has been applied: if the run is On, remember where the external-connection
/// counter stands (s-proxy's own verification is internal and already excluded). Done under the
/// same hub lock as the state change, so no browser connection can fall between the two.
pub fn mark_traffic_if_on(core: &mut HubCore, key: &str, now: std::time::Instant) {
    let Some(port) = core.profile_runs.get(key).filter(|r| r.state == RunState::On).map(|r| r.port) else {
        return;
    };
    let (external, source) = match slot_metrics(core, port) {
        Some(m) => (m.external_connections(), m.id),
        None => (0, 0),
    };
    if let Some(run) = core.profile_runs.get_mut(key) {
        mark_traffic_start(run, external, source, now);
    }
}

pub fn build_profile_views(core: &HubCore) -> ProfileViews {
    build_profile_views_at(core, std::time::Instant::now())
}

pub fn build_profile_views_at(core: &HubCore, now: std::time::Instant) -> ProfileViews {
    let settings = &core.persisted.settings;
    let provider = settings.browser_provider;
    let can_open = provider.can_open_auto();

    let mut unsafe_reason: Option<String> = None;
    let mut active_count = 0usize;
    let mut unverified = false;

    let profiles: Vec<ProfileCardView> = core
        .browser_profiles
        .iter()
        .map(|p| {
            let slot = linked_slot(core, provider, &p.id);
            let run = core.profile_runs.get(&run_key(provider, &p.id));

            let mut state = run.map(|r| r.state).unwrap_or(RunState::Off);
            let mut step = run.and_then(|r| r.step);
            let mut error = run.and_then(|r| r.error.clone());
            let exit = run.and_then(|r| r.exit.clone());

            // The tunnel is the safety net: if it died under a profile that claims to be on,
            // say so (the profile has no network then, which is fail-closed, but the user must know).
            if state == RunState::On {
                let running = slot
                    .and_then(|s| core.runtimes.get(&s.id))
                    .is_some_and(|rt| rt.status == SlotRuntimeStatus::Running);
                if !running {
                    state = RunState::Error;
                    step = Some(FlowStep::Tunnel);
                    error = Some(FlowError::new(
                        FlowStep::Tunnel,
                        ErrorKind::TunnelFailed,
                        "The tunnel stopped while the profile was on",
                    ));
                }
            }
            // Only a profile that is actually on (verified, opened) counts as protected;
            // one that is still starting has proven nothing yet.
            if state == RunState::On {
                active_count += 1;
                // No ISP measurement, or a provider we cannot open (so nothing proved the browser
                // uses the tunnel): never present this as fully protected.
                if exit.as_ref().is_some_and(|e| !e.isp_known) || !can_open {
                    unverified = true;
                }
            }
            if state == RunState::Error && unsafe_reason.is_none() {
                if let Some(e) = &error {
                    if matches!(
                        e.kind,
                        ErrorKind::IpLeak | ErrorKind::TunnelFailed | ErrorKind::CloseFailed | ErrorKind::ProxyNotUsed
                    ) {
                        unsafe_reason = Some(format!("{}: {}", p.name, e.detail));
                    }
                }
            }

            let traffic = if state == RunState::On && !can_open {
                run.zip(slot).and_then(|(r, s)| {
                    let on_since = r.on_since?;
                    let m = &core.runtimes.get(&s.id)?.proxy_handle.as_ref()?.metrics;
                    // A restarted tunnel has new counters from zero: the old baseline does not apply.
                    let baseline = if m.id == r.traffic_source { r.traffic_baseline } else { 0 };
                    Some(traffic_view(on_since, baseline, m.external_connections(), now))
                })
            } else {
                None
            };

            let (step_index, step_total) = step.map(|s| step_position(s, can_open)).unwrap_or((0, 0));
            ProfileCardView {
                provider,
                id: p.id.clone(),
                name: p.name.clone(),
                country_code: slot.map(|s| s.country_code.to_ascii_uppercase()).unwrap_or_default(),
                server_label: slot.map(|s| s.location_label.clone()).unwrap_or_default(),
                proxy_uri: slot.map(|s| format!("socks5://127.0.0.1:{}", s.port)).unwrap_or_default(),
                port: slot.map(|s| s.port).unwrap_or(0),
                state,
                step,
                step_index,
                step_total,
                exit,
                error,
                can_open_auto: can_open,
                opened: run.is_some_and(|r| r.opened) && state == RunState::On,
                traffic,
            }
        })
        .collect();

    let countries = build_country_options(&surfshark_candidates(&core.provider_locations(VpnProvider::Surfshark)));

    let wg_key = !core.credentials_for_provider(VpnProvider::Surfshark).0.trim().is_empty();
    let wireproxy = resolve_wireproxy_binary(&settings.wireproxy_path).is_some();
    // Manual mode talks to nothing: there is no link that could be down.
    let manual = provider == BrowserProvider::Manual;
    let browser = BrowserLinkView {
        provider,
        state: if manual { LinkState::Ok } else { core.browser_link.state },
        message: if manual { String::new() } else { core.browser_link.message.clone() },
    };
    let ready = browser.state == LinkState::Ok && wg_key && wireproxy;

    let protection = match unsafe_reason {
        Some(reason) => ProtectionView { level: ProtectionLevel::Unsafe, reason, active_count },
        None if active_count > 0 && unverified => ProtectionView {
            level: ProtectionLevel::Unverified,
            reason: if can_open { "isp_ip_unknown" } else { "profile_not_proven" }.to_string(),
            active_count,
        },
        None if active_count > 0 => {
            ProtectionView { level: ProtectionLevel::Protected, reason: String::new(), active_count }
        }
        None => ProtectionView { level: ProtectionLevel::Idle, reason: String::new(), active_count: 0 },
    };

    ProfileViews {
        profiles,
        countries,
        setup: SetupStatus { browser, wg_key, wireproxy, ready },
        protection,
    }
}

// ---------------------------------------------------------------------------
// Slot binding (profile <-> country/server)
// ---------------------------------------------------------------------------

#[derive(Debug)]
pub struct SlotTarget {
    pub slot_id: String,
    pub location: SurfsharkLocation,
}

fn apply_location(slot: &mut ProxySlotConfig, loc: &SurfsharkLocation) {
    slot.provider = loc.provider;
    slot.location_id = loc.id.clone();
    slot.country_code = loc.country_code.clone();
    slot.location_label = format!("{} - {}", loc.country, loc.location);
    slot.connection_name = loc.connection_name.clone();
    slot.pub_key = loc.pub_key.clone();
}

fn is_valid_profile_id(id: &str) -> bool {
    !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// Find, adopt or create the profile's slot and point it at a server of `country`.
/// Persists the result. Never touches a slot linked to someone else, a running unlinked
/// slot, or a bridge slot (see `profile_flow::choose_slot`).
pub fn ensure_slot_for_profile(
    core: &mut HubCore,
    provider: BrowserProvider,
    profile_id: &str,
    country: &str,
    exclude: &[String],
) -> Result<SlotTarget, String> {
    let locations = core.provider_locations(VpnProvider::Surfshark);
    let candidates = surfshark_candidates(&locations);

    let infos: Vec<SlotInfo> = core
        .persisted
        .slots
        .iter()
        .map(|s| SlotInfo {
            id: s.id.clone(),
            mode: s.mode,
            country_code: s.country_code.clone(),
            linked_profile_id: s.linked_profile_id.clone(),
            linked_provider: s.linked_profile_provider,
            running: core
                .runtimes
                .get(&s.id)
                .is_some_and(|rt| rt.status == SlotRuntimeStatus::Running),
        })
        .collect();
    let choice = choose_slot(&infos, provider, profile_id, country);

    let current_loc_id = match &choice {
        SlotChoice::Reuse(id) | SlotChoice::Adopt(id) => core
            .persisted
            .slots
            .iter()
            .find(|s| &s.id == id)
            .map(|s| s.location_id.clone())
            .unwrap_or_default(),
        SlotChoice::Create => String::new(),
    };
    let chosen = resolve_server(&current_loc_id, &candidates, country, exclude)
        .ok_or_else(|| format!("No server available for country {}", country.to_ascii_uppercase()))?;
    let location = locations
        .into_iter()
        .find(|l| l.id == chosen.id)
        .ok_or_else(|| "Chosen server vanished from the catalog".to_string())?;

    let profile_name = core
        .browser_profiles
        .iter()
        .find(|p| p.id == profile_id)
        .map(|p| p.name.clone())
        .unwrap_or_else(|| profile_id.to_string());
    let slot_name = format!("{profile_name} • {}", location.country_code.to_ascii_uppercase());

    let slot_id = match choice {
        SlotChoice::Reuse(id) | SlotChoice::Adopt(id) => {
            let slot = core
                .persisted
                .slots
                .iter_mut()
                .find(|s| s.id == id)
                .ok_or_else(|| "Slot vanished".to_string())?;
            let reused = slot.linked_profile_id == profile_id && slot.linked_profile_provider == provider;
            // Rename only slots this flow named itself ("<profile> • <CC>"); an adopted slot keeps
            // the name the owner gave it (e.g. "MY • Malaysia - Kuala Lumpur").
            let old_auto = format!("{} • {}", profile_name, slot.country_code.to_ascii_uppercase());
            if reused && slot.name == old_auto {
                slot.name = slot_name;
            }
            slot.linked_profile_id = profile_id.to_string();
            slot.linked_profile_name = profile_name;
            slot.linked_profile_provider = provider;
            apply_location(slot, &location);
            id
        }
        SlotChoice::Create => {
            let port = core.next_available_port();
            let cap = DEFAULT_MAX_PORT.max(core.persisted.settings.base_port.saturating_add(99));
            if port > cap {
                return Err(format!("No free local port left (range ends at {cap})"));
            }
            let mut slot = ProxySlotConfig {
                id: format!("slot-{port}"),
                name: slot_name,
                port,
                mode: SlotMode::UserspaceWg,
                linked_profile_id: profile_id.to_string(),
                linked_profile_name: profile_name,
                linked_profile_provider: provider,
                auto_start: false,
                ..ProxySlotConfig::default()
            };
            apply_location(&mut slot, &location);
            let mut candidate = core.persisted.slots.clone();
            candidate.push(slot.clone());
            validate_slots(&candidate)?;
            core.persisted.slots = candidate;
            slot.id
        }
    };
    save_state_to_path(&state_file_path(), &core.persisted)?;
    Ok(SlotTarget { slot_id, location })
}

// ---------------------------------------------------------------------------
// Real environment for the orchestrator
// ---------------------------------------------------------------------------

/// Map the raw egress probe to a verdict. `isp_known` is true only for a FRESH host-ISP
/// measurement; a cached one is comparison-only and must not make the check look conclusive.
pub fn verdict_from(egress: EgressCheckResult, isp_known: bool) -> Verify {
    let info = EgressInfo {
        exit_ip: egress.exit_ip.clone(),
        country: egress.country.clone(),
        city: egress.city.clone(),
        latency_ms: egress.latency_ms,
        isp_known,
    };
    match egress.leak_status {
        LeakStatus::Safe => Verify::Safe(info),
        LeakStatus::LeakBlocked => Verify::Leak(info),
        LeakStatus::Error | LeakStatus::Unchecked => Verify::Failed(if egress.error_message.is_empty() {
            "Could not read the exit IP through the tunnel".to_string()
        } else {
            egress.error_message
        }),
    }
}

/// Connections accepted so far on the running slot listening on `port`, not counting s-proxy's
/// own checks (so pressing "Check IP" cannot pass for the browser); None if not running.
fn slot_connections(core: &HubCore, port: u16) -> Option<u64> {
    Some(slot_metrics(core, port)?.external_connections())
}

pub struct RealEnv {
    hub: SharedHub,
    creds: BrowserCredentials,
    provider: BrowserProvider,
    key: String,
    cancel: Arc<AtomicBool>,
}

impl RealEnv {
    /// A poisoned lock only means another task panicked: recover it so cleanup still runs.
    fn lock(&self) -> Result<std::sync::MutexGuard<'_, HubCore>, String> {
        Ok(lock_recovering(&self.hub))
    }
}

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tokio::task::spawn_blocking(f)
        .await
        .map_err(|e| format!("Background task failed: {e}"))?
}

impl FlowEnv for RealEnv {
    fn can_open_auto(&self) -> bool {
        self.provider.can_open_auto()
    }

    fn report(&self, step: FlowStep) {
        let mut g = lock_recovering(&self.hub);
        if let Some(run) = g.profile_runs.get_mut(&self.key) {
            run.step = Some(step);
        }
    }

    fn cancelled(&self) -> bool {
        self.cancel.load(Ordering::SeqCst)
    }

    async fn preflight(&self) -> Result<(), String> {
        let creds = self.creds.clone();
        blocking(move || provider_preflight_blocking(&creds)).await
    }

    async fn is_profile_open(&self, profile_id: &str) -> Result<bool, String> {
        let (creds, id) = (self.creds.clone(), profile_id.to_string());
        blocking(move || profile_is_open_blocking(&creds, &id)).await
    }

    async fn ensure_tunnel(
        &self,
        profile_id: &str,
        country: &str,
        exclude: &[String],
    ) -> Result<Tunnel, String> {
        let target = {
            let mut g = self.lock()?;
            ensure_slot_for_profile(&mut g, self.provider, profile_id, country, exclude)?
        };
        start_slot_internal(&self.hub, &target.slot_id).await?;
        let port = {
            let g = self.lock()?;
            g.persisted
                .slots
                .iter()
                .find(|s| s.id == target.slot_id)
                .map(|s| s.port)
                .ok_or_else(|| "Slot vanished".to_string())?
        };
        Ok(Tunnel {
            port,
            server_id: target.location.id.clone(),
            server_label: format!("{} - {}", target.location.country, target.location.location),
        })
    }

    async fn verify_egress(&self, port: u16) -> Verify {
        let (host_isp_ip, isp_ipv4, metrics) = match self.lock() {
            Ok(g) => (g.host_isp_ip.clone(), g.primary_isp_ipv4().map(|i| i.to_string()), slot_metrics(&g, port)),
            Err(e) => return Verify::Failed(e),
        };
        let joined = tokio::task::spawn_blocking(move || {
            // Measure the host ISP IP fresh every time: a cached value may be stale (ISP IPs change),
            // and a stale value would hide a leak. The cache is only a fallback for comparison.
            let fresh = detect_host_isp_ip_with_interface_blocking(isp_ipv4.as_deref());
            let isp = fresh.clone().or(host_isp_ip);
            // s-proxy's own check goes through the slot's port: record it as internal.
            let egress = counting_internal(metrics, || check_slot_egress_blocking(port, isp.as_deref()));
            (fresh, isp, egress)
        })
        .await;
        let (fresh, _isp, egress) = match joined {
            Ok(v) => v,
            Err(e) => return Verify::Failed(format!("Egress check task failed: {e}")),
        };

        if let Ok(mut g) = self.hub.lock() {
            if fresh.is_some() {
                g.host_isp_ip = fresh.clone();
            }
            let slot_id = g.persisted.slots.iter().find(|s| s.port == port).map(|s| s.id.clone());
            if let Some(rt) = slot_id.and_then(|id| g.runtimes.get_mut(&id)) {
                rt.egress = Some(egress.clone());
            }
        }

        verdict_from(egress, fresh.is_some())
    }

    fn traffic_baseline(&self, port: u16) -> u64 {
        self.hub
            .lock()
            .map(|g| slot_connections(&g, port).unwrap_or(0))
            .unwrap_or(0)
    }

    async fn wait_for_proxy_traffic(&self, port: u16, baseline: u64) -> bool {
        // AdsPower opens its IP-check page through the profile's proxy within seconds of launch.
        const POLL: std::time::Duration = std::time::Duration::from_millis(500);
        const LIMIT: std::time::Duration = std::time::Duration::from_secs(25);
        let started = std::time::Instant::now();
        while started.elapsed() < LIMIT {
            if self.cancel.load(Ordering::SeqCst) {
                return false;
            }
            match self.hub.lock().map(|g| slot_connections(&g, port)) {
                Ok(Some(n)) if n > baseline => return true,
                Ok(Some(_)) => {}
                // Slot or runtime gone: the tunnel died, nothing can flow.
                Ok(None) | Err(_) => return false,
            }
            tokio::time::sleep(POLL).await;
        }
        false
    }

    async fn stop_tunnel(&self, profile_id: &str) {
        let mut g = lock_recovering(&self.hub);
        let slot_id = linked_slot(&g, self.provider, profile_id).map(|s| s.id.clone());
        if let Some(rt) = slot_id.and_then(|id| g.runtimes.get_mut(&id)) {
            rt.stop_handles();
            rt.status = SlotRuntimeStatus::Stopped;
            rt.status_detail = "Stopped".to_string();
        }
    }

    async fn assign_proxy(&self, profile_id: &str, port: u16) -> Result<(), String> {
        let (creds, id) = (self.creds.clone(), profile_id.to_string());
        blocking(move || update_profile_proxy_blocking(&creds, &id, "socks5", "127.0.0.1", port)).await
    }

    async fn open_profile(&self, profile_id: &str) -> Result<(), String> {
        let (creds, id) = (self.creds.clone(), profile_id.to_string());
        blocking(move || open_profile_blocking(&creds, &id)).await
    }

    async fn close_profile(&self, profile_id: &str) -> Result<(), String> {
        let (creds, id) = (self.creds.clone(), profile_id.to_string());
        blocking(move || {
            // Closing an already-closed profile is a success, not an error.
            if !profile_is_open_blocking(&creds, &id)? {
                return Ok(());
            }
            close_profile_blocking(&creds, &id)
        })
        .await
    }
}

// ---------------------------------------------------------------------------
// Manual profiles (no antidetect-browser API): derived from slots
// ---------------------------------------------------------------------------

/// True when the profile linked to this slot is starting or on (the slot is in use).
pub fn slot_has_active_run(core: &HubCore, slot: &ProxySlotConfig) -> bool {
    !slot.linked_profile_id.is_empty()
        && core
            .profile_runs
            .get(&run_key(slot.linked_profile_provider, &slot.linked_profile_id))
            .is_some_and(|r| matches!(r.state, RunState::Preparing | RunState::On))
}

/// Manual profiles are the slots linked under the Manual provider.
pub fn manual_profiles(core: &HubCore) -> Vec<BrowserProfileSummary> {
    core.persisted
        .slots
        .iter()
        .filter(|s| {
            s.mode == SlotMode::UserspaceWg
                && s.linked_profile_provider == BrowserProvider::Manual
                && !s.linked_profile_id.is_empty()
        })
        .map(|s| BrowserProfileSummary {
            id: s.linked_profile_id.clone(),
            name: if s.linked_profile_name.is_empty() {
                s.linked_profile_id.clone()
            } else {
                s.linked_profile_name.clone()
            },
            os: String::new(),
            proxy_mode: "socks5".to_string(),
            proxy_host: "127.0.0.1".to_string(),
            proxy_port: s.port,
        })
        .collect()
}

fn clean_profile_name(raw: &str) -> Result<String, String> {
    let name = raw.trim();
    if name.is_empty() {
        return Err("Enter a profile name".to_string());
    }
    if name.chars().count() > 60 || name.chars().any(|c| c.is_control()) {
        return Err("Profile name must be 1-60 characters without control characters".to_string());
    }
    Ok(name.to_string())
}

fn normalize_country(raw: &str) -> Result<String, String> {
    let c = raw.trim().to_ascii_uppercase();
    if c.len() == 2 && c.chars().all(|ch| ch.is_ascii_alphabetic()) {
        Ok(c)
    } else {
        Err("Invalid country code".to_string())
    }
}

fn next_manual_id(core: &HubCore) -> String {
    let max = core
        .persisted
        .slots
        .iter()
        .filter(|s| s.linked_profile_provider == BrowserProvider::Manual)
        .filter_map(|s| s.linked_profile_id.strip_prefix('m').and_then(|n| n.parse::<u32>().ok()))
        .max()
        .unwrap_or(0);
    format!("m{}", max + 1)
}

/// Add a manual profile: name + country. Reuses an idle unlinked slot of that country
/// (your MY/CA/ID slots) or creates one. Returns the new profile id.
pub fn add_manual_profile_core(core: &mut HubCore, name: &str, country: &str) -> Result<String, String> {
    if core.persisted.settings.browser_provider != BrowserProvider::Manual {
        return Err("Switch to manual mode first".to_string());
    }
    let name = clean_profile_name(name)?;
    let country = normalize_country(country)?;
    let id = next_manual_id(core);
    // The profile must be in the list first so the slot is named after it.
    core.browser_profiles.push(BrowserProfileSummary {
        id: id.clone(),
        name,
        os: String::new(),
        proxy_mode: "socks5".to_string(),
        proxy_host: "127.0.0.1".to_string(),
        proxy_port: 0,
    });
    if let Err(e) = ensure_slot_for_profile(core, BrowserProvider::Manual, &id, &country, &[]) {
        core.browser_profiles.retain(|p| p.id != id);
        return Err(e);
    }
    core.browser_profiles = manual_profiles(core);
    Ok(id)
}

/// Remove a manual profile: stop nothing that is running (refuse instead), unlink its slot.
/// The slot itself stays (Advanced still lists it).
pub fn remove_manual_profile_core(core: &mut HubCore, profile_id: &str) -> Result<(), String> {
    if core.persisted.settings.browser_provider != BrowserProvider::Manual {
        return Err("Switch to manual mode first".to_string());
    }
    let key = run_key(BrowserProvider::Manual, profile_id);
    if core
        .profile_runs
        .get(&key)
        .is_some_and(|r| matches!(r.state, RunState::Preparing | RunState::On))
    {
        return Err("Turn the profile off before removing it".to_string());
    }
    let slot_id = core
        .persisted
        .slots
        .iter()
        .find(|s| s.linked_profile_provider == BrowserProvider::Manual && s.linked_profile_id == profile_id)
        .map(|s| s.id.clone())
        .ok_or_else(|| "Unknown profile".to_string())?;
    if let Some(rt) = core.runtimes.get_mut(&slot_id) {
        rt.stop_handles();
        rt.status = SlotRuntimeStatus::Stopped;
        rt.status_detail = "Stopped".to_string();
    }
    if let Some(slot) = core.persisted.slots.iter_mut().find(|s| s.id == slot_id) {
        slot.linked_profile_id.clear();
        slot.linked_profile_name.clear();
    }
    core.profile_runs.remove(&key);
    core.browser_profiles = manual_profiles(core);
    save_state_to_path(&state_file_path(), &core.persisted)?;
    Ok(())
}

// ---------------------------------------------------------------------------
// IPC commands
// ---------------------------------------------------------------------------

fn browser_creds_of(core: &HubCore) -> BrowserCredentials {
    crate::browser_credentials(&core.persisted.settings)
}

fn check_ids(profile_id: &str) -> Result<(), String> {
    if is_valid_profile_id(profile_id) {
        Ok(())
    } else {
        Err("Invalid profile ID".to_string())
    }
}

#[tauri::command]
pub async fn set_profile_country(
    profile_id: String,
    country_code: String,
    state: State<'_, SharedHub>,
) -> Result<HubSnapshot, String> {
    check_ids(&profile_id)?;
    let country = country_code.trim().to_ascii_uppercase();
    if country.len() != 2 || !country.chars().all(|c| c.is_ascii_alphabetic()) {
        return Err("Invalid country code".to_string());
    }
    let mut guard = state.lock().map_err(|_| "State lock poisoned".to_string())?;
    let provider = guard.persisted.settings.browser_provider;
    if !guard.browser_profiles.iter().any(|p| p.id == profile_id) {
        return Err("Unknown profile: refresh the profile list first".to_string());
    }
    let key = run_key(provider, &profile_id);
    if guard
        .profile_runs
        .get(&key)
        .is_some_and(|r| matches!(r.state, RunState::Preparing | RunState::On))
    {
        return Err("Turn the profile off before changing its country".to_string());
    }
    ensure_slot_for_profile(&mut guard, provider, &profile_id, &country, &[])?;
    guard.profile_runs.remove(&key);
    Ok(guard.build_snapshot())
}

/// Run `fut` on its own task so a panic inside it surfaces as a `JoinError` and becomes an
/// Error result, instead of leaving the profile stuck in `Preparing` forever.
async fn guarded<T: Send + 'static>(
    fut: impl std::future::Future<Output = Result<T, FlowError>> + Send + 'static,
    step: FlowStep,
) -> Result<T, FlowError> {
    match tauri::async_runtime::spawn(fut).await {
        Ok(res) => res,
        Err(e) => Err(FlowError::new(step, ErrorKind::Internal, format!("Background task failed: {e}"))),
    }
}

/// A poisoned lock only means another task panicked; the run registry is still usable and
/// must stay writable so a stuck `Preparing` can be cleared.
fn lock_recovering(hub: &SharedHub) -> std::sync::MutexGuard<'_, HubCore> {
    hub.lock().unwrap_or_else(|e| e.into_inner())
}

#[tauri::command]
pub async fn start_profile(
    profile_id: String,
    state: State<'_, SharedHub>,
) -> Result<HubSnapshot, String> {
    check_ids(&profile_id)?;
    let hub: SharedHub = Arc::clone(&state);

    let (env, country) = {
        let mut guard = hub.lock().map_err(|_| "State lock poisoned".to_string())?;
        let provider = guard.persisted.settings.browser_provider;
        if !guard.browser_profiles.iter().any(|p| p.id == profile_id) {
            return Err("Unknown profile: refresh the profile list first".to_string());
        }
        let (country, slot_running) = {
            let slot = linked_slot(&guard, provider, &profile_id);
            let running = slot
                .and_then(|s| guard.runtimes.get(&s.id))
                .is_some_and(|rt| rt.status == SlotRuntimeStatus::Running);
            let country = slot
                .map(|s| s.country_code.clone())
                .filter(|c| !c.trim().is_empty())
                .ok_or_else(|| "Choose a country for this profile first".to_string())?;
            (country, running)
        };
        let key = run_key(provider, &profile_id);
        // A run that still says On while its tunnel is gone is really an error: let the user retry.
        if let Some(run) = guard.profile_runs.get_mut(&key) {
            reconcile_dead_tunnel(run, slot_running);
        }
        let cancel = begin_run(&mut guard.profile_runs, &key).map_err(|e| e.detail)?;
        let env = RealEnv {
            hub: Arc::clone(&hub),
            creds: browser_creds_of(&guard),
            provider,
            key,
            cancel,
        };
        (Arc::new(env), country)
    };

    let hub_task = Arc::clone(&hub);
    tauri::async_runtime::spawn(async move {
        let (run_env, pid) = (Arc::clone(&env), profile_id);
        let res = guarded(async move { run_start(&*run_env, &pid, &country).await }, FlowStep::Preflight).await;
        let mut g = lock_recovering(&hub_task);
        finish_start(&mut g, &env.key, res, std::time::Instant::now());
    });

    let guard = hub.lock().map_err(|_| "State lock poisoned".to_string())?;
    Ok(guard.build_snapshot())
}

#[tauri::command]
pub async fn stop_profile(
    profile_id: String,
    state: State<'_, SharedHub>,
) -> Result<HubSnapshot, String> {
    check_ids(&profile_id)?;
    let hub: SharedHub = Arc::clone(&state);

    let (env, close_browser) = {
        let mut guard = hub.lock().map_err(|_| "State lock poisoned".to_string())?;
        let provider = guard.persisted.settings.browser_provider;
        let key = run_key(provider, &profile_id);

        // Still starting: ask the run to stop at its next checkpoint; it cleans up after itself.
        if request_cancel(&guard.profile_runs, &key) {
            return Ok(guard.build_snapshot());
        }
        let creds = browser_creds_of(&guard);
        let Some(run) = guard.profile_runs.get_mut(&key) else {
            return Ok(guard.build_snapshot());
        };
        if run.state == RunState::Off {
            return Ok(guard.build_snapshot());
        }
        // A run that never involved the browser must not close one the user opened by hand.
        let close_browser = should_close_browser(run.state, run.error.as_ref());
        // On or Error: shutting down. Marked Preparing so a concurrent start is refused as Busy.
        run.state = RunState::Preparing;
        run.step = Some(FlowStep::CloseProfile);
        run.error = None;
        let cancel = Arc::clone(&run.cancel);
        (Arc::new(RealEnv { hub: Arc::clone(&hub), creds, provider, key, cancel }), close_browser)
    };

    let hub_task = Arc::clone(&hub);
    tauri::async_runtime::spawn(async move {
        let (run_env, pid) = (Arc::clone(&env), profile_id);
        let res = guarded(async move { run_stop(&*run_env, &pid, close_browser).await }, FlowStep::CloseProfile).await;
        let mut g = lock_recovering(&hub_task);
        if let Some(run) = g.profile_runs.get_mut(&env.key) {
            apply_stop_result(run, res);
        }
    });

    let guard = hub.lock().map_err(|_| "State lock poisoned".to_string())?;
    Ok(guard.build_snapshot())
}

#[tauri::command]
pub async fn add_manual_profile(
    name: String,
    country_code: String,
    state: State<'_, SharedHub>,
) -> Result<HubSnapshot, String> {
    let mut guard = state.lock().map_err(|_| "State lock poisoned".to_string())?;
    add_manual_profile_core(&mut guard, &name, &country_code)?;
    Ok(guard.build_snapshot())
}

#[tauri::command]
pub async fn remove_manual_profile(
    profile_id: String,
    state: State<'_, SharedHub>,
) -> Result<HubSnapshot, String> {
    check_ids(&profile_id)?;
    let mut guard = state.lock().map_err(|_| "State lock poisoned".to_string())?;
    remove_manual_profile_core(&mut guard, &profile_id)?;
    Ok(guard.build_snapshot())
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profile_flow::ProfileRun;
    use crate::settings::PersistedState;
    use crate::surfshark::LocationType;
    use crate::ActiveSlotRuntime;
    use std::collections::HashMap;

    const KEY44: &str = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

    fn loc(id: &str, cc: &str, country: &str, load: u32) -> SurfsharkLocation {
        SurfsharkLocation {
            id: id.into(),
            provider: VpnProvider::Surfshark,
            country: country.into(),
            country_code: cc.into(),
            location: format!("City {id}"),
            region: String::new(),
            load,
            connection_name: format!("{id}.example.com"),
            pub_key: KEY44.into(),
            location_type: LocationType::Generic,
            tz_group: String::new(),
            utc_offset: String::new(),
            iana_timezone: String::new(),
        }
    }

    fn core_with(locations: Vec<SurfsharkLocation>, slots: Vec<ProxySlotConfig>) -> HubCore {
        let persisted = PersistedState { slots, ..PersistedState::default() };
        HubCore {
            persisted,
            adapters: Vec::new(),
            locations,
            provider_catalogs: HashMap::new(),
            browser_profiles: vec![BrowserProfileSummary {
                id: "p1".into(),
                name: "Shop US".into(),
                os: String::new(),
                proxy_mode: "unknown".into(),
                proxy_host: String::new(),
                proxy_port: 0,
            }],
            host_isp_ip: None,
            runtimes: HashMap::new(),
            profile_runs: HashMap::new(),
            browser_link: BrowserLink::default(),
        }
    }

    fn wg_slot(id: &str, port: u16, cc: &str, loc_id: &str, linked: &str, prov: BrowserProvider) -> ProxySlotConfig {
        ProxySlotConfig {
            id: id.into(),
            name: id.into(),
            port,
            mode: SlotMode::UserspaceWg,
            country_code: cc.into(),
            location_id: loc_id.into(),
            connection_name: format!("{loc_id}.example.com"),
            pub_key: KEY44.into(),
            linked_profile_id: linked.into(),
            linked_profile_provider: prov,
            ..ProxySlotConfig::default()
        }
    }

    /// `ensure_slot_for_profile` persists to the real state file: point HOME at a temp dir.
    fn isolated_home() -> std::sync::MutexGuard<'static, ()> {
        // These tests share one process-wide HOME and one state file: run them one at a time.
        static HOME_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
        let guard = HOME_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let dir = std::env::temp_dir().join(format!("sproxy-test-{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        std::env::set_var("HOME", &dir);
        std::env::set_var("APPDATA", &dir);
        // Never let a test write the real state.json (it holds the owner's keys).
        assert!(state_file_path().starts_with(&dir), "state file is not isolated: {:?}", state_file_path());
        let _ = std::fs::create_dir_all(crate::settings::app_data_dir());
        guard
    }

    #[test]
    fn creates_slot_with_lowest_load_server_and_links_profile() {
        let _home = isolated_home();
        let mut core = core_with(vec![loc("us-a", "US", "United States", 50), loc("us-b", "US", "United States", 8)], vec![]);
        let t = ensure_slot_for_profile(&mut core, BrowserProvider::Adspower, "p1", "US", &[]).expect("slot");
        assert_eq!(t.location.id, "us-b");
        let slot = core.persisted.slots.iter().find(|s| s.id == t.slot_id).unwrap();
        assert_eq!(slot.linked_profile_id, "p1");
        assert_eq!(slot.linked_profile_provider, BrowserProvider::Adspower);
        assert_eq!(slot.mode, SlotMode::UserspaceWg);
        assert!(slot.port >= 1024);
    }

    #[test]
    fn adopts_idle_unlinked_slot_of_same_country_and_keeps_its_port() {
        let _home = isolated_home();
        let my = wg_slot("slot-10801", 10801, "MY", "my-a", "", BrowserProvider::Gologin);
        let mut core = core_with(vec![loc("my-a", "MY", "Malaysia", 30), loc("my-b", "MY", "Malaysia", 1)], vec![my]);
        let t = ensure_slot_for_profile(&mut core, BrowserProvider::Adspower, "p1", "MY", &[]).expect("slot");
        assert_eq!(t.slot_id, "slot-10801");
        assert_eq!(t.location.id, "my-a", "the slot's existing server is kept: fixed IP beats lower load");
        assert_eq!(core.persisted.slots.len(), 1, "no new slot created");
        assert_eq!(core.persisted.slots[0].linked_profile_id, "p1");
        assert_eq!(core.persisted.slots[0].name, "slot-10801", "an adopted slot keeps the owner's name");
    }

    #[test]
    fn never_steals_a_slot_linked_to_another_profile() {
        let _home = isolated_home();
        let other = wg_slot("slot-10801", 10801, "MY", "my-a", "someone-else", BrowserProvider::Adspower);
        let mut core = core_with(vec![loc("my-a", "MY", "Malaysia", 30)], vec![other]);
        let t = ensure_slot_for_profile(&mut core, BrowserProvider::Adspower, "p1", "MY", &[]).expect("slot");
        assert_ne!(t.slot_id, "slot-10801");
        assert_eq!(core.persisted.slots.len(), 2);
        assert_eq!(core.persisted.slots[0].linked_profile_id, "someone-else");
    }

    #[test]
    fn changing_country_repoints_the_profiles_own_slot() {
        let _home = isolated_home();
        let own = wg_slot("slot-10801", 10801, "MY", "my-a", "p1", BrowserProvider::Adspower);
        let mut core = core_with(vec![loc("my-a", "MY", "Malaysia", 3), loc("ca-a", "CA", "Canada", 9)], vec![own]);
        let t = ensure_slot_for_profile(&mut core, BrowserProvider::Adspower, "p1", "CA", &[]).expect("slot");
        assert_eq!(t.slot_id, "slot-10801", "same slot, new server");
        assert_eq!(core.persisted.slots[0].country_code, "CA");
        assert_eq!(core.persisted.slots[0].location_id, "ca-a");
    }

    #[test]
    fn exclude_list_forces_another_server_and_errors_when_exhausted() {
        let _home = isolated_home();
        let mut core = core_with(vec![loc("us-a", "US", "United States", 5), loc("us-b", "US", "United States", 9)], vec![]);
        let first = ensure_slot_for_profile(&mut core, BrowserProvider::Adspower, "p1", "US", &[]).unwrap();
        assert_eq!(first.location.id, "us-a");
        let second = ensure_slot_for_profile(&mut core, BrowserProvider::Adspower, "p1", "US", &["us-a".into()]).unwrap();
        assert_eq!(second.location.id, "us-b");
        assert_eq!(core.persisted.slots.len(), 1, "same slot is re-pointed, not duplicated");
        let none = ensure_slot_for_profile(&mut core, BrowserProvider::Adspower, "p1", "US", &["us-a".into(), "us-b".into()]);
        assert!(none.is_err());
        assert!(ensure_slot_for_profile(&mut core, BrowserProvider::Adspower, "p1", "ZZ", &[]).is_err());
    }

    #[test]
    fn refuses_to_allocate_a_port_outside_the_documented_range() {
        let _home = isolated_home();
        let mut slots = Vec::new();
        for i in 0..100u16 {
            slots.push(wg_slot(&format!("slot-{}", 10800 + i), 10800 + i, "DE", "de-a", "x", BrowserProvider::Adspower));
        }
        let mut core = core_with(vec![loc("us-a", "US", "United States", 5)], slots);
        let err = ensure_slot_for_profile(&mut core, BrowserProvider::Adspower, "p1", "US", &[]).unwrap_err();
        assert!(err.contains("No free local port"), "{err}");
    }

    #[test]
    fn card_says_error_when_tunnel_died_under_an_on_profile() {
        let own = wg_slot("slot-10801", 10801, "MY", "my-a", "p1", BrowserProvider::Adspower);
        let mut core = core_with(vec![loc("my-a", "MY", "Malaysia", 3)], vec![own]);
        core.persisted.settings.browser_provider = BrowserProvider::Adspower;
        core.profile_runs.insert(
            run_key(BrowserProvider::Adspower, "p1"),
            ProfileRun { state: RunState::On, ..ProfileRun::default() },
        );
        // no runtime for the slot => tunnel is not running
        let v = build_profile_views(&core);
        assert_eq!(v.profiles[0].state, RunState::Error);
        assert!(matches!(v.protection.level, ProtectionLevel::Unsafe));
        assert_eq!(v.profiles[0].country_code, "MY");
    }

    #[test]
    fn views_report_idle_ready_and_countries() {
        let mut core = core_with(vec![loc("us-a", "US", "United States", 5), loc("my-a", "MY", "Malaysia", 3)], vec![]);
        core.persisted.settings.browser_provider = BrowserProvider::Adspower;
        core.browser_link = BrowserLink { state: LinkState::Ok, message: String::new() };
        let v = build_profile_views(&core);
        assert_eq!(v.profiles[0].state, RunState::Off);
        assert!(matches!(v.protection.level, ProtectionLevel::Idle));
        assert_eq!(v.countries.len(), 2);
        assert_eq!(v.countries[0].code, "MY");
        assert_eq!(v.setup.browser.state, LinkState::Ok);
    }

    fn running_runtime() -> ActiveSlotRuntime {
        ActiveSlotRuntime {
            proxy_handle: None,
            wg_handle: None,
            bound_adapter_name: String::new(),
            bound_adapter_ip: String::new(),
            status: SlotRuntimeStatus::Running,
            status_detail: String::new(),
            egress: None,
        }
    }

    fn core_with_one_run(state: RunState, exit: Option<EgressInfo>) -> HubCore {
        let own = wg_slot("slot-10801", 10801, "MY", "my-a", "p1", BrowserProvider::Adspower);
        let mut core = core_with(vec![loc("my-a", "MY", "Malaysia", 3)], vec![own]);
        core.persisted.settings.browser_provider = BrowserProvider::Adspower;
        core.runtimes.insert("slot-10801".into(), running_runtime());
        core.profile_runs.insert(
            run_key(BrowserProvider::Adspower, "p1"),
            ProfileRun { state, exit, ..ProfileRun::default() },
        );
        core
    }

    #[test]
    fn a_profile_that_is_only_starting_is_not_protected() {
        let core = core_with_one_run(RunState::Preparing, None);
        let v = build_profile_views(&core);
        assert!(matches!(v.protection.level, ProtectionLevel::Idle));
        assert_eq!(v.protection.active_count, 0);
    }

    #[test]
    fn on_with_measured_isp_is_protected_and_unknown_isp_is_unverified() {
        let known = EgressInfo { exit_ip: "84.17.46.12".into(), isp_known: true, ..Default::default() };
        let v = build_profile_views(&core_with_one_run(RunState::On, Some(known)));
        assert!(matches!(v.protection.level, ProtectionLevel::Protected));
        assert_eq!(v.profiles[0].state, RunState::On);

        let unknown = EgressInfo { exit_ip: "84.17.46.12".into(), isp_known: false, ..Default::default() };
        let v = build_profile_views(&core_with_one_run(RunState::On, Some(unknown)));
        assert!(matches!(v.protection.level, ProtectionLevel::Unverified), "never silently 'protected'");
    }

    #[test]
    fn slot_connections_is_none_unless_the_slot_runs_a_listener() {
        let core = core_with_one_run(RunState::On, None);
        assert_eq!(slot_connections(&core, 10801), None, "no proxy handle in this fake runtime");
        assert_eq!(slot_connections(&core, 9999), None);
    }

    // ----- traffic seen (profiles the app cannot open) -----

    use std::time::{Duration, Instant};

    #[test]
    fn traffic_is_waiting_then_silent_when_nothing_arrives() {
        let t0 = Instant::now();
        let v = traffic_view(t0, 4, 4, t0 + Duration::from_secs(5));
        assert_eq!((v.level, v.connections, v.on_for_secs), (TrafficLevel::Waiting, 0, 5));
        let v = traffic_view(t0, 4, 4, t0 + TRAFFIC_GRACE - Duration::from_millis(1));
        assert_eq!(v.level, TrafficLevel::Waiting, "still inside the grace period");
        let v = traffic_view(t0, 4, 4, t0 + TRAFFIC_GRACE);
        assert_eq!((v.level, v.connections), (TrafficLevel::Silent, 0), "grace over, still nothing");
    }

    #[test]
    fn traffic_seen_counts_connections_since_turn_on_and_stays_seen() {
        let t0 = Instant::now();
        let v = traffic_view(t0, 3, 8, t0 + Duration::from_secs(52));
        assert_eq!((v.level, v.connections, v.on_for_secs), (TrafficLevel::Seen, 5, 52));
        let v = traffic_view(t0, 3, 8, t0 + Duration::from_secs(9_000));
        assert_eq!(v.level, TrafficLevel::Seen, "a quiet browser is not an alarm");
    }

    #[test]
    fn traffic_survives_a_counter_reset_and_a_clock_before_turn_on() {
        let t0 = Instant::now();
        // Counter below the baseline: zero, never a wrapped huge number.
        let v = traffic_view(t0, 10, 2, t0 + Duration::from_secs(5));
        assert_eq!((v.level, v.connections), (TrafficLevel::Waiting, 0));
        // `now` before `on_since`: zero elapsed, no panic.
        let v = traffic_view(t0 + Duration::from_secs(10), 0, 1, t0);
        assert_eq!((v.level, v.on_for_secs), (TrafficLevel::Seen, 0));
    }

    fn metrics_with(total: u64, internal: u64) -> Arc<crate::proxy_engine::ProxyMetrics> {
        let m = Arc::new(crate::proxy_engine::ProxyMetrics::default());
        m.total_connections.store(total, Ordering::Relaxed);
        m.internal_connections.store(internal, Ordering::Relaxed);
        m
    }

    fn manual_traffic_core(state: RunState, m: Option<Arc<crate::proxy_engine::ProxyMetrics>>, run: ProfileRun) -> HubCore {
        let own = wg_slot("slot-10801", 10801, "MY", "my-a", "p1", BrowserProvider::Manual);
        let mut core = core_with(vec![loc("my-a", "MY", "Malaysia", 3)], vec![own]);
        core.persisted.settings.browser_provider = BrowserProvider::Manual;
        let mut rt = running_runtime();
        rt.proxy_handle = m.map(crate::proxy_engine::RunningProxyHandle::for_test);
        core.runtimes.insert("slot-10801".into(), rt);
        let known = EgressInfo { exit_ip: "84.17.46.12".into(), isp_known: true, ..Default::default() };
        core.profile_runs.insert(
            run_key(BrowserProvider::Manual, "p1"),
            ProfileRun { state, exit: Some(known), port: 10801, ..run },
        );
        core
    }

    #[test]
    fn baseline_is_taken_after_s_proxy_own_verification_and_excludes_it() {
        // Verification made 3 connections (all internal): total 3, internal 3 -> external 0.
        let m = metrics_with(3, 3);
        let mut core = manual_traffic_core(RunState::On, Some(Arc::clone(&m)), ProfileRun::default());
        let t0 = Instant::now();
        mark_traffic_if_on(&mut core, &run_key(BrowserProvider::Manual, "p1"), t0);

        let card = |core: &HubCore, now| build_profile_views_at(core, now).profiles[0].traffic.clone().unwrap();
        assert_eq!(card(&core, t0 + Duration::from_secs(1)).level, TrafficLevel::Waiting);

        // The user presses "Check IP" (2 connections, recorded as internal): still nothing from the browser.
        let _ = counting_internal(Some(Arc::clone(&m)), || m.total_connections.fetch_add(2, Ordering::Relaxed));
        let v = card(&core, t0 + TRAFFIC_GRACE + Duration::from_secs(1));
        assert_eq!((v.level, v.connections), (TrafficLevel::Silent, 0), "s-proxy's own check must not look like the browser");

        // The browser connects twice.
        m.total_connections.fetch_add(2, Ordering::Relaxed);
        let v = card(&core, t0 + TRAFFIC_GRACE + Duration::from_secs(2));
        assert_eq!((v.level, v.connections), (TrafficLevel::Seen, 2));
    }

    #[test]
    fn finish_start_marks_the_baseline_only_when_the_start_ended_on() {
        let key = run_key(BrowserProvider::Manual, "p1");
        let ok = || StartOutcome {
            port: 10801,
            server_id: "my-a".into(),
            server_label: "Malaysia".into(),
            egress: EgressInfo { exit_ip: "84.17.46.12".into(), isp_known: true, ..Default::default() },
            opened: false,
        };
        // Preparing run whose verification made 3 internal connections, then the start succeeds.
        let m = metrics_with(3, 3);
        let mut core = manual_traffic_core(RunState::Preparing, Some(Arc::clone(&m)), ProfileRun::default());
        let t0 = Instant::now();
        finish_start(&mut core, &key, Ok(ok()), t0);
        let run = &core.profile_runs[&key];
        assert_eq!(run.state, RunState::On);
        assert_eq!((run.traffic_baseline, run.on_since), (0, Some(t0)), "external count at turn-on is 0: verification is internal");
        m.total_connections.fetch_add(1, Ordering::Relaxed); // the browser
        let v = build_profile_views_at(&core, t0 + Duration::from_secs(2)).profiles[0].traffic.clone().unwrap();
        assert_eq!((v.level, v.connections), (TrafficLevel::Seen, 1));

        // A failed start leaves no traffic window.
        let mut failed = manual_traffic_core(RunState::Preparing, Some(metrics_with(3, 3)), ProfileRun::default());
        finish_start(&mut failed, &key, Err(FlowError::new(FlowStep::VerifyIp, ErrorKind::IpLeak, "x")), t0);
        assert_eq!(failed.profile_runs[&key].state, RunState::Error);
        assert!(failed.profile_runs[&key].on_since.is_none());
    }

    #[test]
    fn a_restarted_tunnel_does_not_hide_the_browsers_first_connections() {
        let t0 = Instant::now();
        let old = metrics_with(9, 0);
        let mut core = manual_traffic_core(RunState::On, Some(old), ProfileRun::default());
        mark_traffic_if_on(&mut core, &run_key(BrowserProvider::Manual, "p1"), t0); // baseline 9 on the old counters
        // Watchdog restart: a new proxy handle with fresh counters; the browser reconnects 3 times.
        let fresh = metrics_with(3, 0);
        core.runtimes.get_mut("slot-10801").unwrap().proxy_handle = Some(crate::proxy_engine::RunningProxyHandle::for_test(fresh));
        let v = build_profile_views_at(&core, t0 + Duration::from_secs(60)).profiles[0].traffic.clone().unwrap();
        assert_eq!((v.level, v.connections), (TrafficLevel::Seen, 3), "baseline 9 must not apply to the new counters");
    }

    #[test]
    fn mark_traffic_does_nothing_unless_the_run_is_on() {
        let m = metrics_with(5, 0);
        for st in [RunState::Off, RunState::Preparing, RunState::Error] {
            let mut core = manual_traffic_core(st, Some(Arc::clone(&m)), ProfileRun::default());
            mark_traffic_if_on(&mut core, &run_key(BrowserProvider::Manual, "p1"), Instant::now());
            assert!(core.profile_runs[&run_key(BrowserProvider::Manual, "p1")].on_since.is_none(), "{st:?}");
        }
    }

    #[test]
    fn manual_card_shows_traffic_but_the_profile_is_never_called_protected() {
        let t0 = Instant::now();
        let m = metrics_with(7, 0);
        let run = ProfileRun { on_since: Some(t0), traffic_baseline: 2, traffic_source: m.id, ..ProfileRun::default() };
        let core = manual_traffic_core(RunState::On, Some(m), run);
        let v = build_profile_views_at(&core, t0 + Duration::from_secs(10));
        let t = v.profiles[0].traffic.as_ref().expect("an On manual profile reports traffic");
        assert_eq!((t.level, t.connections), (TrafficLevel::Seen, 5));
        assert!(matches!(v.protection.level, ProtectionLevel::Unverified), "traffic seen must not upgrade Manual to protected");

        let m = metrics_with(2, 0);
        let run = ProfileRun { on_since: Some(t0), traffic_baseline: 2, traffic_source: m.id, ..ProfileRun::default() };
        let silent = manual_traffic_core(RunState::On, Some(m), run);
        let v = build_profile_views_at(&silent, t0 + TRAFFIC_GRACE);
        assert_eq!(v.profiles[0].traffic.as_ref().unwrap().level, TrafficLevel::Silent);
        assert!(matches!(v.protection.level, ProtectionLevel::Unverified), "silent is a warning only: protection level unchanged");
    }

    #[test]
    fn traffic_only_for_an_on_profile_the_app_cannot_open() {
        let t0 = Instant::now();
        for st in [RunState::Off, RunState::Preparing, RunState::Error] {
            let run = ProfileRun { on_since: Some(t0), ..ProfileRun::default() };
            let v = build_profile_views_at(&manual_traffic_core(st, Some(metrics_with(9, 0)), run), t0);
            assert!(v.profiles[0].traffic.is_none(), "{st:?} must not report traffic");
        }
        // AdsPower (can open, already proven at start): none even when On.
        let v = build_profile_views_at(&core_with_one_run(RunState::On, None), t0);
        assert!(v.profiles[0].traffic.is_none());
        // Manual On but no listener to read counters from: none rather than a guess.
        let run = ProfileRun { on_since: Some(t0), ..ProfileRun::default() };
        assert!(build_profile_views_at(&manual_traffic_core(RunState::On, None, run), t0).profiles[0].traffic.is_none());
    }

    #[test]
    fn a_check_in_progress_can_neither_make_the_card_seen_nor_pass_the_proof_of_use() {
        let t0 = Instant::now();
        let m = metrics_with(0, 0);
        let mut core = manual_traffic_core(RunState::On, Some(Arc::clone(&m)), ProfileRun::default());
        mark_traffic_if_on(&mut core, &run_key(BrowserProvider::Manual, "p1"), t0);
        let during = counting_internal(Some(Arc::clone(&m)), || {
            // curl's connections while the check runs (a "Check IP" press during the 25 s wait):
            m.total_connections.fetch_add(3, Ordering::Relaxed);
            (slot_connections(&core, 10801), build_profile_views_at(&core, t0 + Duration::from_secs(1)).profiles[0].traffic.clone().unwrap())
        });
        assert_eq!(during.0, Some(0), "AdsPower's wait must not see the check's connections");
        assert_eq!((during.1.level, during.1.connections), (TrafficLevel::Waiting, 0), "card must not turn Seen during a check");
        // ...and not afterwards either: they were booked as internal.
        assert_eq!(slot_connections(&core, 10801), Some(0));
        m.total_connections.fetch_add(1, Ordering::Relaxed); // now the browser
        assert_eq!(slot_connections(&core, 10801), Some(1));
    }

    #[test]
    fn counting_internal_ends_its_window_even_if_the_check_panics() {
        let m = metrics_with(0, 0);
        let m2 = Arc::clone(&m);
        let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            counting_internal(Some(m2), || -> () { panic!("check blew up") })
        }));
        assert!(r.is_err());
        m.total_connections.fetch_add(2, Ordering::Relaxed);
        assert_eq!(m.external_connections(), 2, "the window must not stay open (frozen) after a panic");
    }

    #[test]
    fn slot_connections_ignores_s_proxy_own_checks() {
        let mut core = manual_traffic_core(RunState::On, Some(metrics_with(10, 4)), ProfileRun::default());
        assert_eq!(slot_connections(&core, 10801), Some(6), "AdsPower's proof-of-use must not count Check IP either");
        core.runtimes.get_mut("slot-10801").unwrap().proxy_handle = None;
        assert_eq!(slot_connections(&core, 10801), None);
    }

    fn egress(status: LeakStatus, msg: &str) -> EgressCheckResult {
        EgressCheckResult {
            exit_ip: "84.17.46.12".into(),
            country: "US".into(),
            leak_status: status,
            error_message: msg.into(),
            ..Default::default()
        }
    }

    #[test]
    fn verdict_maps_leak_status_and_keeps_isp_known_honest() {
        assert!(matches!(verdict_from(egress(LeakStatus::Safe, ""), true), Verify::Safe(i) if i.isp_known));
        assert!(matches!(verdict_from(egress(LeakStatus::Safe, ""), false), Verify::Safe(i) if !i.isp_known));
        assert!(matches!(verdict_from(egress(LeakStatus::LeakBlocked, "x"), true), Verify::Leak(_)));
        assert!(matches!(verdict_from(egress(LeakStatus::Error, "timeout"), true), Verify::Failed(m) if m == "timeout"));
        assert!(matches!(verdict_from(egress(LeakStatus::Unchecked, ""), true), Verify::Failed(m) if !m.is_empty()));
    }

    #[test]
    fn a_panicking_run_becomes_an_internal_error_instead_of_hanging() {
        let res: Result<(), FlowError> = tauri::async_runtime::block_on(guarded(
            async { panic!("boom") },
            FlowStep::Tunnel,
        ));
        let err = res.unwrap_err();
        assert_eq!((err.kind, err.step), (ErrorKind::Internal, FlowStep::Tunnel));
    }

    #[test]
    fn provider_that_cannot_open_is_never_shown_as_fully_protected() {
        let known = EgressInfo { exit_ip: "84.17.46.12".into(), isp_known: true, ..Default::default() };
        let mut core = core_with_one_run(RunState::On, Some(known));
        core.persisted.settings.browser_provider = BrowserProvider::Gologin;
        // slot is linked under AdsPower in the fixture; relink to GoLogin so the card finds it
        core.persisted.slots[0].linked_profile_provider = BrowserProvider::Gologin;
        let key = run_key(BrowserProvider::Adspower, "p1");
        let run = core.profile_runs.remove(&key).unwrap();
        core.profile_runs.insert(run_key(BrowserProvider::Gologin, "p1"), run);
        let v = build_profile_views(&core);
        assert!(matches!(v.protection.level, ProtectionLevel::Unverified));
        assert_eq!(v.protection.reason, "profile_not_proven");
    }

    #[test]
    fn a_failed_close_after_an_unproven_open_is_unsafe() {
        let mut core = core_with_one_run(RunState::Error, None);
        core.profile_runs.get_mut(&run_key(BrowserProvider::Adspower, "p1")).unwrap().error = Some(FlowError::new(
            FlowStep::OpenProfile,
            ErrorKind::CloseFailed,
            "open but not using the tunnel",
        ));
        let v = build_profile_views(&core);
        assert!(matches!(v.protection.level, ProtectionLevel::Unsafe));
    }

    fn manual_core(slots: Vec<ProxySlotConfig>) -> HubCore {
        let mut core = core_with(
            vec![loc("my-a", "MY", "Malaysia", 3), loc("ca-a", "CA", "Canada", 9), loc("us-a", "US", "United States", 5)],
            slots,
        );
        core.persisted.settings.browser_provider = BrowserProvider::Manual;
        core.browser_profiles.clear();
        core
    }

    #[test]
    fn manual_profile_adopts_an_idle_slot_and_is_listed() {
        let _home = isolated_home();
        let my = wg_slot("slot-10801", 10801, "MY", "my-a", "", BrowserProvider::Gologin);
        let mut core = manual_core(vec![my]);
        let id = add_manual_profile_core(&mut core, "  Shop MY  ", "my").expect("added");
        assert_eq!(id, "m1");
        assert_eq!(core.persisted.slots.len(), 1, "the idle MY slot was reused, none created");
        assert_eq!(core.persisted.slots[0].linked_profile_provider, BrowserProvider::Manual);
        assert_eq!(core.browser_profiles.len(), 1);
        assert_eq!(core.browser_profiles[0].name, "Shop MY");
        assert_eq!(core.browser_profiles[0].proxy_port, 10801);
    }

    #[test]
    fn manual_profile_ids_are_distinct_and_cards_carry_the_proxy_uri() {
        let _home = isolated_home();
        let mut core = manual_core(vec![]);
        let a = add_manual_profile_core(&mut core, "A", "US").unwrap();
        let b = add_manual_profile_core(&mut core, "B", "CA").unwrap();
        assert_eq!((a.as_str(), b.as_str()), ("m1", "m2"));
        let v = build_profile_views(&core);
        assert_eq!(v.profiles.len(), 2);
        assert!(v.profiles[0].proxy_uri.starts_with("socks5://127.0.0.1:10"));
        assert_eq!(v.profiles[0].country_code, "US");
        assert_ne!(v.profiles[0].port, v.profiles[1].port);
        assert_eq!(v.setup.browser.state, LinkState::Ok, "manual mode has no link that can be down");
    }

    #[test]
    fn manual_profile_rejects_bad_input_and_needs_manual_mode() {
        let _home = isolated_home();
        let mut core = manual_core(vec![]);
        assert!(add_manual_profile_core(&mut core, "   ", "US").is_err());
        assert!(add_manual_profile_core(&mut core, "x\ny", "US").is_err());
        assert!(add_manual_profile_core(&mut core, &"a".repeat(61), "US").is_err());
        assert!(add_manual_profile_core(&mut core, "ok", "USA").is_err());
        assert!(add_manual_profile_core(&mut core, "ok", "ZZ").is_err(), "no server for that country");
        assert!(core.browser_profiles.is_empty(), "a failed add leaves no half-created profile");
        assert!(core.persisted.slots.is_empty());
        core.persisted.settings.browser_provider = BrowserProvider::Adspower;
        assert!(add_manual_profile_core(&mut core, "ok", "US").is_err());
    }

    #[test]
    fn removing_a_manual_profile_unlinks_the_slot_but_refuses_while_on() {
        let _home = isolated_home();
        let mut core = manual_core(vec![]);
        let id = add_manual_profile_core(&mut core, "A", "US").unwrap();
        let key = run_key(BrowserProvider::Manual, &id);
        core.profile_runs.insert(key.clone(), ProfileRun { state: RunState::On, ..ProfileRun::default() });
        assert!(remove_manual_profile_core(&mut core, &id).is_err(), "turn it off first");
        core.profile_runs.get_mut(&key).unwrap().state = RunState::Off;
        remove_manual_profile_core(&mut core, &id).expect("removed");
        assert!(core.browser_profiles.is_empty());
        assert_eq!(core.persisted.slots.len(), 1, "the slot stays for Advanced");
        assert!(core.persisted.slots[0].linked_profile_id.is_empty());
        assert!(remove_manual_profile_core(&mut core, &id).is_err(), "already gone");
    }

    #[test]
    fn manual_list_ignores_slots_linked_under_other_providers() {
        let ads = wg_slot("slot-10801", 10801, "MY", "my-a", "k1", BrowserProvider::Adspower);
        let manual = ProxySlotConfig {
            linked_profile_name: "Mine".into(),
            ..wg_slot("slot-10802", 10802, "CA", "ca-a", "m1", BrowserProvider::Manual)
        };
        let core = manual_core(vec![ads, manual]);
        let list = manual_profiles(&core);
        assert_eq!(list.len(), 1);
        assert_eq!((list[0].id.as_str(), list[0].name.as_str()), ("m1", "Mine"));
    }

    #[test]
    fn manual_mode_is_never_shown_as_fully_protected() {
        let _home = isolated_home();
        let mut core = manual_core(vec![]);
        let id = add_manual_profile_core(&mut core, "A", "US").unwrap();
        let slot_id = core.persisted.slots[0].id.clone();
        core.runtimes.insert(slot_id, running_runtime());
        let known = EgressInfo { exit_ip: "84.17.46.12".into(), isp_known: true, ..Default::default() };
        core.profile_runs.insert(
            run_key(BrowserProvider::Manual, &id),
            ProfileRun { state: RunState::On, exit: Some(known), ..ProfileRun::default() },
        );
        let v = build_profile_views(&core);
        assert_eq!(v.profiles[0].state, RunState::On);
        assert!(matches!(v.protection.level, ProtectionLevel::Unverified));
        assert_eq!(v.protection.reason, "profile_not_proven");
        assert!(!v.profiles[0].can_open_auto);
    }

    #[test]
    fn a_slot_is_in_use_only_while_its_linked_profile_is_starting_or_on() {
        let _home = isolated_home();
        let mut core = manual_core(vec![]);
        let id = add_manual_profile_core(&mut core, "A", "US").unwrap();
        let slot = core.persisted.slots[0].clone();
        assert!(!slot_has_active_run(&core, &slot));
        let key = run_key(BrowserProvider::Manual, &id);
        for (state, expect) in [(RunState::Preparing, true), (RunState::On, true), (RunState::Error, false), (RunState::Off, false)] {
            core.profile_runs.insert(key.clone(), ProfileRun { state, ..ProfileRun::default() });
            assert_eq!(slot_has_active_run(&core, &slot), expect, "{state:?}");
        }
        let unlinked = ProxySlotConfig { linked_profile_id: String::new(), ..slot };
        assert!(!slot_has_active_run(&core, &unlinked));
    }

    #[test]
    fn profile_id_validation() {
        assert!(is_valid_profile_id("k12abc-_9"));
        assert!(!is_valid_profile_id(""));
        assert!(!is_valid_profile_id("a b"));
        assert!(!is_valid_profile_id("a\"b"));
        assert!(!is_valid_profile_id("../x"));
    }
}
