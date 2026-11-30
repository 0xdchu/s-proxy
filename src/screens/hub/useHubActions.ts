// Handlers of the Proxy Hub (ported from main.ts). Every backend call goes through run().
import { api } from "../../api";
import { useHub } from "../../app/store";
import { fmt, useLocal, useT } from "../../i18n";
import { evaluateSlotFailoverCandidate } from "../../lib/geo";
import type { CreateSlotPayload } from "../../types";
import { useConfirm, useToast } from "../../ui";
import { HUB_L } from "../HubScreen.strings";
import { findCurrentLocation } from "./hubLib";

export type HubActions = ReturnType<typeof useHubActions>;

export function useHubActions() {
  const { snapshot, lang, run } = useHub();
  const t = useT();
  const L = useLocal(HUB_L);
  const toast = useToast();
  const confirm = useConfirm();

  async function checkIp(slotId: string): Promise<void> {
    toast(L.checkingIp, "info");
    const res = await run(`slot:check:${slotId}`, () => api.checkSlotIp(slotId));
    const egress = res?.slots.find((s) => s.id === slotId)?.egress;
    if (!egress) return;
    if (egress.leakStatus === "safe") {
      toast(fmt(L.safeToast, { ip: egress.exitIp, country: egress.country, ms: egress.latencyMs }), "success");
    } else if (egress.leakStatus === "leak_blocked") {
      toast(fmt(L.leakToast, { msg: egress.errorMessage }), "error");
    }
  }

  async function toggleSlot(slotId: string, start: boolean): Promise<void> {
    const res = await run(`slot:toggle:${slotId}`, () => api.toggleSlot(slotId, start));
    if (!res || !start || !res.settings.autoVerifyIp) return;
    if (res.slots.find((s) => s.id === slotId)?.status === "running") await checkIp(slotId);
  }

  async function startAll(): Promise<void> {
    toast(L.startingAll, "info");
    await run("hub:start-all", () => api.startAllSlots(), { success: L.startedAll });
  }

  async function stopAll(): Promise<void> {
    await run("hub:stop-all", () => api.stopAllSlots(), { success: L.stoppedAll });
  }

  async function checkAll(): Promise<void> {
    const running = snapshot.slots.filter((s) => s.status === "running");
    if (running.length === 0) {
      toast(L.noRunning, "info");
      return;
    }
    toast(fmt(L.checkingN, { n: running.length }), "info");
    for (const s of running) await checkIp(s.id);
  }

  async function copyText(text: string, okMessage: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMessage, "success");
    } catch {
      toast(L.copyFailed, "error");
    }
  }

  async function copyAllSocks5(): Promise<void> {
    if (snapshot.slots.length === 0) return;
    await copyText(snapshot.slots.map((s) => s.socks5Uri).join("\n"), t.hub.copiedAll);
  }

  async function refreshSystem(): Promise<void> {
    toast(L.refreshing, "info");
    await run("hub:refresh", () => api.refreshSystemState(), { success: L.refreshed });
  }

  async function deleteSlot(slotId: string): Promise<void> {
    const name = snapshot.slots.find((s) => s.id === slotId)?.name ?? "";
    const ok = await confirm({
      title: name ? fmt(L.deleteTitleNamed, { name }) : L.deleteTitle,
      body: L.deleteBody,
      confirmLabel: t.hub.delete,
      cancelLabel: t.hub.cancel,
      danger: true,
    });
    if (!ok) return;
    await run(`slot:delete:${slotId}`, () => api.deleteSlot(slotId), {
      success: fmt(L.deleted, { name: name || slotId }),
    });
  }

  /** Switch a WireGuard slot to another server; asks first when the jump is an Impossible Travel. */
  async function switchLocation(slotId: string, locationId: string): Promise<void> {
    if (!slotId || !locationId) return;
    const slot = snapshot.slots.find((s) => s.id === slotId);
    const target = snapshot.locations.find((l) => l.id === locationId);
    if (slot && target) {
      const currentLoc = findCurrentLocation(slot, snapshot.locations);
      const evaluation = evaluateSlotFailoverCandidate(currentLoc, slot, target, lang);
      if (evaluation.riskLevel === "impossible_travel") {
        const safest = snapshot.locations
          .filter(
            (l) =>
              l.tzGroup === slot.tzGroup &&
              l.provider === slot.provider &&
              l.id !== slot.locationId &&
              l.connectionName !== slot.connectionName
          )
          .map((l) => evaluateSlotFailoverCandidate(currentLoc, slot, l, lang))
          .filter((e) => e.riskLevel === "same_city" || e.riskLevel === "nearby_safe")
          .sort((a, b) => a.distanceKm - b.distanceKm || a.loc.load - b.loc.load)[0];
        const suggest = safest
          ? `[${safest.loc.countryCode}] ${safest.loc.location} (${safest.distanceKm === 0 ? "0 km" : `~${safest.distanceKm} km`})`
          : L.itSuggestFallback;
        const cur = currentLoc
          ? `[${currentLoc.countryCode}] ${currentLoc.location}`
          : `[${slot.countryCode}] ${slot.locationLabel || slot.connectionName}`;
        const targetLabel = `[${target.countryCode}] ${target.location}`;
        const ok = await confirm({
          title: L.itTitle,
          body: fmt(L.itBody, {
            cur,
            target: targetLabel,
            km: evaluation.distanceKm.toLocaleString(),
            utc: slot.utcOffset || "",
            suggest,
          }),
          confirmLabel: t.hub.forceSwitch,
          cancelLabel: t.hub.cancel,
          danger: true,
        });
        if (!ok) return;
      }
    }
    toast(L.switching, "info");
    const res = await run(`slot:switch:${slotId}`, () => api.switchSlotLocation(slotId, locationId), {
      success: L.switched,
      errorPrefix: L.switchError,
    });
    if (res?.settings.autoVerifyIp && res.slots.find((s) => s.id === slotId)?.status === "running") {
      await checkIp(slotId);
    }
  }

  /** Link a slot to an antidetect-browser profile (proxy-update only, never the fingerprint). */
  async function assignProfile(slotId: string, profileId: string): Promise<void> {
    if (!profileId) {
      toast(L.pickProfileFirst, "info");
      return;
    }
    toast(L.assigning, "info");
    await run(`slot:assign:${slotId}`, () => api.assignSlotToBrowserProfile(slotId, profileId, "socks5"), {
      success: L.assigned,
    });
  }

  /** Resolves true when the slot was created (the dialog closes only then). */
  async function createSlot(payload: CreateSlotPayload): Promise<boolean> {
    const prevIds = new Set(snapshot.slots.map((s) => s.id));
    const res = await run("slot:create", () => api.createSlot(payload), { success: L.created });
    if (!res) return false;
    if (payload.autoStart && res.settings.autoVerifyIp) {
      const created = res.slots.find((s) => !prevIds.has(s.id) && s.status === "running");
      if (created) void checkIp(created.id); // do not hold the dialog open for the check
    }
    return true;
  }

  return {
    checkIp,
    toggleSlot,
    startAll,
    stopAll,
    checkAll,
    copyText,
    copyAllSocks5,
    refreshSystem,
    deleteSlot,
    switchLocation,
    assignProfile,
    createSlot,
  };
}
