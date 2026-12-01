# Intent: country first, then a suggested local name (Profile screen, manual mode)

Owner request (2026-12-01): in "Add profile", choose the country first and the name second. When a country is chosen, offer 3 random names that follow that country's real naming rules. Only countries that exist in Surfshark's list matter (not every country in the world).

## Why
Each profile is one fake-but-plausible account that sits on one country IP. A name that looks local (right order, right surname shape) is quicker to type than inventing one, and keeps the profile list readable.

## Scope
- Form order: Country, then Name (+ 3 suggestion chips + a shuffle button), then Add / Cancel.
- Suggestions: 3 distinct names, regenerated when the country changes or Shuffle is pressed. Clicking one fills the field. The user can still type any name. Never overwrite what the user typed.
- Names already used by another profile are not suggested.
- A country with no naming data shows no chips (the field still works). No fake generic fallback.
- Data = the 100 countries in Surfshark's own catalog (`Surfshark.app/Contents/Resources/clusters.json`, read on 2026-12-01), grouped into naming cultures. Pure frontend, no Rust or IPC change, no new dependency.

## Naming rules encoded (per culture, not per person)
Order (given-family or family-given), two-surname systems (Spain/LatAm, Portugal/Brazil, Philippines), patronymics (Iceland, Mongolia, Ukraine), "bin/binti" and "a/l, a/p" (Malay, Malaysian Indian), gender-inflected surnames (Polish, Czech/Slovak, Bulgarian, Greek, Baltic, Azeri, Macedonian, Icelandic), Vietnamese family-middle-given, Arabic given+father+family. Multi-ethnic countries (CH, BE, LU, SG, MY, ZA, NG, IN, BA...) mix their cultures. Cyprus has Greek Cypriot names only (no verified Turkish-Cypriot data).

## Out of scope
Real people's names, email/phone generation, a name for an AdsPower profile (AdsPower names stay as AdsPower has them), localisation of the UI.

## Proof
`node dev/check-names.mjs`: all 100 Surfshark codes covered; 3 distinct names each; structural rules (gender-matched surnames, two surnames distinct, order) hold over many random draws. `npm run build`. Browser check of the form flow. Independent review of the naming data.
