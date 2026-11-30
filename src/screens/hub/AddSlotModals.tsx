import { useState, type FormEvent } from "react";
import { useHub } from "../../app/store";
import { useSharedUi } from "../../app/shared-ui";
import { fmt, useLocal, useT } from "../../i18n";
import { groupLocationsForSelect } from "../../lib/locations";
import { ORDERED_TZ_GROUPS, detectSystemTimezoneInfo, getTimezoneGroupInfo } from "../../lib/tz";
import type { CreateSlotPayload } from "../../types";
import { Button, Field, Modal, SelectField, SwitchRow, TextInput } from "../../ui";
import type { SelectGroup } from "../../ui/SelectField";
import { HUB_L } from "../HubScreen.strings";
import { parsePort, stripEmoji } from "./hubLib";

interface AddProps {
  onClose: () => void;
  /** Resolves true when the slot was created. */
  onCreate: (payload: CreateSlotPayload) => Promise<boolean>;
}

/** Adapter Bridge slot (binds the proxy to the active Surfshark adapter). Mounted only while open. */
export function AddBridgeModal({ onClose, onCreate }: AddProps) {
  const { snapshot, busy } = useHub();
  const t = useT();
  const L = useLocal(HUB_L);
  const [name, setName] = useState("");
  const [port, setPort] = useState("");
  const [adapter, setAdapter] = useState("");
  const [autoStart, setAutoStart] = useState(true);
  const formId = "hub-bridge-form";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await onCreate({
      name,
      port: parsePort(port),
      mode: "adapter_bridge",
      locationId: null,
      adapterHint: adapter || null,
      autoStart,
    });
    if (ok) onClose();
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t.hub.modalCreateTitle}
      footer={
        <>
          <Button onClick={onClose}>{t.hub.cancelBtn}</Button>
          <Button type="submit" form={formId} variant="primary" loading={busy.has("slot:create")}>
            {t.hub.createBtn}
          </Button>
        </>
      }
    >
      <form id={formId} className="hub-form" onSubmit={(e) => void submit(e)}>
        <Field label={t.hub.slotNameLabel}>
          {(id) => <TextInput id={id} value={name} placeholder={L.bridgeNamePlaceholder} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label={t.hub.slotPortLabel} hint={t.hub.slotPortHint}>
          {(id, describedBy) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="number"
              mono
              min={1024}
              max={65535}
              value={port}
              placeholder={String(snapshot.settings.basePort)}
              onChange={(e) => setPort(e.target.value)}
            />
          )}
        </Field>
        <Field label={t.hub.adapterHintLabel}>
          {(id) => (
            <TextInput id={id} value={adapter} placeholder={t.hub.adapterHintPlaceholder} onChange={(e) => setAdapter(e.target.value)} />
          )}
        </Field>
        <SwitchRow checked={autoStart} onCheckedChange={setAutoStart} label={t.hub.autoStartLabel} />
      </form>
    </Modal>
  );
}

/** Multi-VPN (userspace WireGuard) slot: timezone filter, then a grouped server picker. */
export function AddMultiModal({ onClose, onCreate }: AddProps) {
  const { snapshot, lang, busy } = useHub();
  const { catalogTz } = useSharedUi();
  const t = useT();
  const L = useLocal(HUB_L);
  const sysTz = detectSystemTimezoneInfo().tzGroup;
  const [tzFilter, setTzFilter] = useState(catalogTz && catalogTz !== "all" ? catalogTz : sysTz);
  const [pickedLoc, setPickedLoc] = useState("");
  const [name, setName] = useState("");
  const [port, setPort] = useState("");
  const [autoStart, setAutoStart] = useState(true);
  const formId = "hub-multi-form";

  const tzCounts = new Map<string, number>();
  for (const loc of snapshot.locations) {
    const g = loc.tzGroup || "custom";
    tzCounts.set(g, (tzCounts.get(g) || 0) + 1);
  }
  const availableTz = ORDERED_TZ_GROUPS.filter((g) => (tzCounts.get(g) || 0) > 0 || g === sysTz);
  const effectiveTz =
    tzFilter === "all" || tzCounts.has(tzFilter) ? tzFilter : tzCounts.has(sysTz) ? sysTz : (availableTz[0] ?? "all");
  const filtered =
    effectiveTz === "all" ? snapshot.locations : snapshot.locations.filter((l) => (l.tzGroup || "custom") === effectiveTz);

  const tzOptions = [
    ...availableTz.map((g) => {
      const label = stripEmoji(getTimezoneGroupInfo(g, "", "", lang).groupLabel);
      return {
        value: g,
        label: fmt(L.tzOption, { label, n: tzCounts.get(g) || 0 }) + (g === sysTz ? ` — ${L.sysTzTag}` : ""),
      };
    }),
    { value: "all", label: fmt(L.allTz, { n: snapshot.locations.length }) },
  ];

  const locGroups: SelectGroup[] = groupLocationsForSelect(filtered, lang).map((g) => ({
    label: stripEmoji(g.label),
    options: g.options.map((o) => ({ value: o.value, label: stripEmoji(o.label) })),
  }));
  const effectiveLoc = filtered.some((l) => l.id === pickedLoc) ? pickedLoc : (filtered[0]?.id ?? "");
  const chosen = filtered.find((l) => l.id === effectiveLoc);
  const defaultName = chosen ? `${chosen.countryCode} • ${chosen.country} - ${chosen.location}` : L.defaultWgName;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!effectiveLoc) return;
    const ok = await onCreate({
      name: name.trim() || defaultName,
      port: parsePort(port),
      mode: "userspace_wg",
      locationId: effectiveLoc,
      adapterHint: null,
      autoStart,
    });
    if (ok) onClose();
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={t.hub.modalCreateMultiTitle}
      footer={
        <>
          <Button onClick={onClose}>{t.hub.cancelBtn}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={!effectiveLoc} loading={busy.has("slot:create")}>
            {t.hub.createBtn}
          </Button>
        </>
      }
    >
      <form id={formId} className="hub-form" onSubmit={(e) => void submit(e)}>
        <Field label={L.tzStep}>
          {(id) => <SelectField id={id} value={effectiveTz} options={tzOptions} onValueChange={setTzFilter} />}
        </Field>
        <Field label={fmt(L.locStep, { n: filtered.length })}>
          {(id) => (
            <SelectField
              id={id}
              value={effectiveLoc}
              groups={locGroups}
              placeholder={L.noLocations}
              disabled={filtered.length === 0}
              onValueChange={setPickedLoc}
            />
          )}
        </Field>
        <Field label={t.hub.slotNameLabel}>
          {(id) => <TextInput id={id} value={name} placeholder={L.autoNamePlaceholder} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label={t.hub.slotPortLabel} hint={t.hub.slotPortHint}>
          {(id, describedBy) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="number"
              mono
              min={1024}
              max={65535}
              value={port}
              placeholder={String(snapshot.settings.basePort + 1)}
              onChange={(e) => setPort(e.target.value)}
            />
          )}
        </Field>
        <SwitchRow checked={autoStart} onCheckedChange={setAutoStart} label={t.hub.autoStartLabel} />
      </form>
    </Modal>
  );
}
