import { GearIcon, PersonIcon } from "@radix-ui/react-icons";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { ConfirmProvider, TipProvider, ToastProvider, Tabs, TabsContent, TabsList, TabsTrigger } from "../ui";
import { HubProvider } from "./store";
import { NavProvider, useNav, type AdvancedTab } from "./nav";
import { SharedUiProvider } from "./shared-ui";
import { useT } from "../i18n";
import { ProfileScreen } from "../screens/ProfileScreen";
import { HubScreen } from "../screens/HubScreen";
import { StatusScreen } from "../screens/StatusScreen";
import { CatalogScreen } from "../screens/CatalogScreen";
import { ProvidersScreen } from "../screens/ProvidersScreen";
import { LinkerScreen } from "../screens/LinkerScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import "./shell.css";

function Logo() {
  return (
    <svg viewBox="0 0 256 256" width="36" height="36" fill="none" aria-hidden="true">
      <path
        d="M191 36 C174 9 140 0 98 2 C62 4 40 14 35 42 C30 74 27 124 32 156 C36 182 59 205 102 226 C144 246 184 256 208 254 C226 252 229 230 225 196 C219 148 206 64 191 36 Z"
        fill="#2563EB"
      />
      <path
        d="M94 168 A22 22 0 0 0 116 146 L116 76 A18 18 0 0 1 134 58 L141 58 A27 32 0 0 1 141 122 L116 122"
        stroke="#FFFFFF"
        strokeWidth="23"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Rail() {
  const t = useT();
  const { tab, setTab } = useNav();
  const item = (id: "profiles" | "advanced", label: string, icon: ReactElement) => (
    <button
      type="button"
      className="rail-btn"
      aria-current={tab === id ? "page" : undefined}
      onClick={() => setTab(id)}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
  return (
    <aside className="rail">
      <div className="rail-logo" title="s-proxy">
        <Logo />
      </div>
      <nav className="rail-nav" aria-label="s-proxy">
        {item("profiles", t.tabs.profiles, <PersonIcon width={22} height={22} />)}
        {item("advanced", t.tabs.advanced, <GearIcon width={22} height={22} />)}
      </nav>
    </aside>
  );
}

function AdvancedArea() {
  const t = useT();
  const { advanced, setAdvanced } = useNav();
  // A screen mounts on its first visit and then STAYS mounted (hidden), so filters, half-typed
  // forms and one-time effects (e.g. the Linker's first fetch) survive tab switches.
  const [visited, setVisited] = useState<ReadonlySet<AdvancedTab>>(() => new Set([advanced]));
  useEffect(() => {
    setVisited((v) => (v.has(advanced) ? v : new Set(v).add(advanced)));
  }, [advanced]);
  const tabs: Array<[AdvancedTab, string, ReactElement]> = [
    ["hub", t.tabs.proxyHub, <HubScreen key="hub" />],
    ["status", t.tabs.statusTab, <StatusScreen key="status" />],
    ["catalog", t.tabs.surfsharkCatalog, <CatalogScreen key="catalog" />],
    ["providers", t.tabs.providersTab, <ProvidersScreen key="providers" />],
    ["linker", t.tabs.gologinSync, <LinkerScreen key="linker" />],
    ["settings", t.tabs.settings, <SettingsScreen key="settings" />],
  ];
  return (
    <Tabs value={advanced} onValueChange={(v) => setAdvanced(v as AdvancedTab)} className="adv">
      <TabsList aria-label={t.tabs.advanced}>
        {tabs.map(([id, label]) => (
          <TabsTrigger key={id} value={id}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map(([id, , screen]) => (
        <TabsContent key={id} value={id} className="adv-content" forceMount hidden={advanced !== id}>
          {visited.has(id) || advanced === id ? screen : null}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function Shell() {
  const { tab } = useNav();
  const mainRef = useRef<HTMLElement>(null);
  const [advancedMounted, setAdvancedMounted] = useState(tab === "advanced");
  useEffect(() => {
    if (tab === "advanced") setAdvancedMounted(true);
    mainRef.current?.scrollTo({ top: 0 }); // panes share one scroller: start each at the top
  }, [tab]);
  return (
    <div className="shell">
      <Rail />
      <main className="shell-main" ref={mainRef}>
        <div hidden={tab !== "profiles"}>
          <ProfileScreen />
        </div>
        {advancedMounted ? (
          <div hidden={tab !== "advanced"}>
            <AdvancedArea />
          </div>
        ) : null}
      </main>
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <TipProvider delayDuration={300}>
        <HubProvider>
          <ConfirmProvider>
            <NavProvider>
              <SharedUiProvider>
                <Shell />
              </SharedUiProvider>
            </NavProvider>
          </ConfirmProvider>
        </HubProvider>
      </TipProvider>
    </ToastProvider>
  );
}
