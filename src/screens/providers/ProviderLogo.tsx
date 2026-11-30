import type { VpnProvider } from "../../types";

/** Small flat provider marks (decorative: the provider name is always rendered next to them). */
export function ProviderLogo({ provider, size = 32 }: { provider: VpnProvider; size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" aria-hidden="true" className="pv-logo">
      {provider === "surfshark" ? (
        <>
          <rect width="32" height="32" rx="8" fill="#1EBFBF" />
          <path d="M9 22 C10 14 15 8 23 8 C21 12 20 16 21 22 C17 19 13 19 9 22 Z" fill="#FFFFFF" />
        </>
      ) : provider === "nordvpn" ? (
        <>
          <rect width="32" height="32" rx="8" fill="#4687FF" />
          <path d="M6 23 L14 9 L18 16 L21 12 L26 23 Z" fill="#FFFFFF" />
        </>
      ) : provider === "mullvad" ? (
        <>
          <rect width="32" height="32" rx="8" fill="#294D73" />
          <circle cx="16" cy="16" r="8" fill="#FFCD00" />
          <circle cx="16" cy="16" r="3.2" fill="#294D73" />
        </>
      ) : provider === "protonvpn" ? (
        <>
          <rect width="32" height="32" rx="8" fill="#6D4AFF" />
          <path d="M11 23 V9 H17 A5 5 0 0 1 17 19 H11" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <rect width="32" height="32" rx="8" fill="#88171A" />
          <path d="M7 11 L11 22 L16 13 L21 22 L25 11" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}
