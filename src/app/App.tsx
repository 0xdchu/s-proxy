import { CubeIcon, GearIcon, GlobeIcon, Link2Icon, LockClosedIcon, PersonIcon, StackIcon } from "@radix-ui/react-icons";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { ConfirmProvider, TipProvider, ToastProvider } from "../ui";
import { HubProvider, useHub } from "./store";
import { NavProvider, useNav, type Screen } from "./nav";
import { SharedUiProvider } from "./shared-ui";
import { FirewallGuardProvider } from "./firewallGuard";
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

const ICON = { width: 22, height: 22 } as const;

function Rail() {
  const t = useT();
  const { snapshot } = useHub();
  const { screen, go } = useNav();
  // "Sync" is the GoLogin-only manual assign page: shown when GoLogin is the provider (or you are on it).
  const showSync = snapshot.setup.browser.provider === "gologin" || screen === "linker";
  const item = (id: Screen, label: string, icon: ReactElement) => (
    <button key={id} type="button" className="rail-btn" aria-current={screen === id ? "page" : undefined} onClick={() => go(id)}>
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
        <div className="rail-group" role="group" aria-label={t.rail.mainGroup}>
          {item("profiles", t.rail.profiles, <PersonIcon {...ICON} />)}
          {item("hub", t.rail.proxies, <StackIcon {...ICON} />)}
          {item("status", t.rail.security, <LockClosedIcon {...ICON} />)}
        </div>
        <div className="rail-sep" role="separator" />
        <div className="rail-group" role="group" aria-label={t.rail.setupGroup}>
          {item("catalog", t.rail.locations, <GlobeIcon {...ICON} />)}
          {item("providers", t.rail.providers, <CubeIcon {...ICON} />)}
          {showSync ? item("linker", t.rail.sync, <Link2Icon {...ICON} />) : null}
          {item("settings", t.rail.settings, <GearIcon {...ICON} />)}
        </div>
      </nav>
    </aside>
  );
}

const SCREENS: Record<Screen, () => ReactElement> = {
  profiles: () => <ProfileScreen />,
  hub: () => <HubScreen />,
  status: () => <StatusScreen />,
  catalog: () => <CatalogScreen />,
  providers: () => <ProvidersScreen />,
  linker: () => <LinkerScreen />,
  settings: () => <SettingsScreen />,
};
const ORDER = Object.keys(SCREENS) as Screen[];

function Shell() {
  const { screen } = useNav();
  const mainRef = useRef<HTMLElement>(null);
  // A screen mounts on its first visit and then STAYS mounted (hidden), so filters, half-typed
  // forms and one-time effects (e.g. the Linker's first fetch) survive moving between screens.
  const [visited, setVisited] = useState<ReadonlySet<Screen>>(() => new Set<Screen>([screen]));
  useEffect(() => {
    setVisited((v) => (v.has(screen) ? v : new Set(v).add(screen)));
    mainRef.current?.scrollTo({ top: 0 }); // screens share one scroller: start each at the top
  }, [screen]);
  return (
    <div className="shell">
      <Rail />
      <main className="shell-main" ref={mainRef}>
        {ORDER.map((id) =>
          visited.has(id) || screen === id ? (
            <div key={id} className="screen" hidden={screen !== id}>
              {SCREENS[id]()}
            </div>
          ) : null
        )}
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
                <FirewallGuardProvider>
                  <Shell />
                </FirewallGuardProvider>
              </SharedUiProvider>
            </NavProvider>
          </ConfirmProvider>
        </HubProvider>
      </TipProvider>
    </ToastProvider>
  );
}
