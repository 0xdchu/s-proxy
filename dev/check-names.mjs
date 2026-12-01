// Checks the name-suggestion data. Run: node dev/check-names.mjs   (Node >= 22.6 strips the types)
// Independent of the generator: it enumerates every name a culture's rules allow and asserts that
// whatever suggestNames() returns is in that set, so a wrong order / wrong surname form fails.
import {
  suggestNames,
  hasNameSuggestions,
  NAME_COUNTRY_CODES,
  __CULTURES_FOR_CHECK as CULTURES,
  __COUNTRY_CULTURES_FOR_CHECK as COUNTRIES,
} from "../src/lib/personNames.ts";

// Surfshark's own country list: Surfshark.app/Contents/Resources/clusters.json (read 2026-12-01).
const SURFSHARK = (
  "AD AE AL AM AR AT AU AZ BA BD BE BG BN BO BR BS BT BZ CA CH CL CO CR CY CZ DE DK DZ EC EE EG ES FI FR GB GE GH GL GR HK HR HU ID IE IL IM IN IS IT JP KH KR KZ LA LI LK LT LU LV MA MC MD ME MK MM MN MO MT MX MY NG NL NO NP NZ PA PE PH PK PL PR PT PY RO RS SA SE SG SI SK TH TR TW UA US UY UZ VE VN ZA"
).split(" ");

let failures = 0;
const fail = (msg) => {
  failures++;
  console.error("FAIL", msg);
};
const ok = (cond, msg) => {
  if (!cond) fail(msg);
};

const sur = (s, g) => (typeof s === "string" ? s : g === "m" ? s[0] : s[1]);

/** Every name the culture's rules allow. */
function allowed(c) {
  const set = new Set();
  for (const g of ["m", "f"]) {
    for (const given of g === "m" ? c.m : c.f) {
      switch (c.kind) {
        case "gf":
          for (const s of c.s) set.add(`${given} ${sur(s, g)}`);
          break;
        case "fg":
          for (const s of c.s) set.add(`${sur(s, g)} ${given}`);
          break;
        case "g2":
          for (const a of c.s) for (const b of c.s) if (a !== b) set.add(`${given} ${sur(a, g)} ${sur(b, g)}`);
          break;
        case "vi":
          for (const s of c.s) for (const mid of c.mid[g]) set.add(`${sur(s, g)} ${mid} ${given}`);
          break;
        case "ua":
          for (const p of c.pat) for (const s of c.s) set.add(`${given} ${sur(p, g)} ${sur(s, g)}`);
          break;
        case "gff":
          for (const father of c.m) for (const s of c.s) set.add(`${given} ${father} ${sur(s, g)}`);
          break;
        case "bin":
          for (const father of c.fa) set.add(`${given} ${g === "m" ? "bin" : "binti"} ${father}`);
          break;
        case "al":
          for (const father of c.fa) set.add(`${given} ${g === "m" ? "a/l" : "a/p"} ${father}`);
          break;
        default:
          fail(`unknown kind ${c.kind}`);
      }
    }
  }
  return set;
}

// Seeded RNG so a failure is reproducible.
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1. Coverage: exactly the Surfshark list.
const missing = SURFSHARK.filter((c) => !hasNameSuggestions(c));
const extra = NAME_COUNTRY_CODES.filter((c) => !SURFSHARK.includes(c));
ok(SURFSHARK.length === 100, `expected 100 Surfshark codes, got ${SURFSHARK.length}`);
ok(missing.length === 0, `Surfshark countries without naming data: ${missing.join(",")}`);
ok(extra.length === 0, `naming data for countries NOT in the Surfshark list: ${extra.join(",")}`);

// 2. Culture tables are well formed.
const ids = new Set();
for (const [code, mix] of Object.entries(COUNTRIES)) for (const [id, w] of mix) {
  ids.add(id);
  ok(CULTURES[id], `${code}: unknown culture ${id}`);
  ok(w > 0, `${code}: bad weight for ${id}`);
}
for (const id of Object.keys(CULTURES)) ok(ids.has(id), `culture ${id} is not used by any country`);
const allowedByCulture = {};
for (const [id, c] of Object.entries(CULTURES)) {
  ok(c.m.length >= 6 && c.f.length >= 6, `${id}: needs >= 6 male and >= 6 female given names`);
  if (c.kind === "bin" || c.kind === "al") ok(c.fa?.length >= 6, `${id}: needs father names`);
  else ok(c.s.length >= 6, `${id}: needs >= 6 surnames`);
  if (c.kind === "vi") ok(c.mid?.m.length && c.mid?.f.length, `${id}: needs middle names`);
  if (c.kind === "ua") ok(c.pat?.length >= 6, `${id}: needs patronymics`);
  for (const s of c.s) {
    if (typeof s === "string") ok(s.trim() === s && s.length > 0, `${id}: bad surname "${s}"`);
    else ok(s.length === 2 && s[0] && s[1], `${id}: bad surname pair ${JSON.stringify(s)}`);
  }
  for (const n of [...c.m, ...c.f]) ok(n.trim() === n && n.length > 0, `${id}: bad given name "${n}"`);
  allowedByCulture[id] = allowed(c);
  ok(allowedByCulture[id].size >= 30, `${id}: only ${allowedByCulture[id].size} possible names`);
}

// 3. Every Surfshark country: 3 distinct, rule-conforming names over many draws; never repeats exclude.
const rng = mulberry32(20261201);
for (const code of SURFSHARK) {
  const valid = new Set();
  for (const [id] of COUNTRIES[code]) for (const n of allowedByCulture[id]) valid.add(n);
  const seenAny = new Set();
  for (let i = 0; i < 300; i++) {
    const names = suggestNames(code, 3, { rng });
    ok(names.length === 3, `${code}: expected 3 names, got ${names.length}`);
    ok(new Set(names.map((n) => n.toLowerCase())).size === names.length, `${code}: duplicate in ${JSON.stringify(names)}`);
    for (const n of names) {
      seenAny.add(n);
      ok(valid.has(n), `${code}: "${n}" breaks the naming rules of its culture(s)`);
      ok(!/\s{2,}/.test(n) && n === n.trim(), `${code}: bad spacing in "${n}"`);
    }
  }
  ok(seenAny.size >= 20, `${code}: only ${seenAny.size} different names over 900 draws (too repetitive)`);
}

// 4. Exclusion, case-insensitivity of the code, unmapped codes, determinism.
const first = suggestNames("pl", 3, { rng: mulberry32(1) });
ok(JSON.stringify(first) === JSON.stringify(suggestNames("PL", 3, { rng: mulberry32(1) })), "same seed must give the same names");
const blocked = suggestNames("DE", 3, { rng: mulberry32(7) });
const again = suggestNames("DE", 3, { rng: mulberry32(7), exclude: blocked.map((n) => n.toUpperCase()) });
ok(again.every((n) => !blocked.includes(n)), "excluded names must not come back");
ok(suggestNames("XX").length === 0 && !hasNameSuggestions("XX"), "unmapped code must give no suggestions");
ok(suggestNames("").length === 0, "empty code must give no suggestions");

// 5. Spot checks of the rules the owner cares about (hand-written expectations).
const sample = (code, n = 400) => {
  const out = new Set();
  const r = mulberry32(99);
  for (let i = 0; i < n; i++) for (const x of suggestNames(code, 3, { rng: r })) out.add(x);
  return [...out];
};
ok(sample("JP").every((n) => /^(Sato|Suzuki|Takahashi|Tanaka|Watanabe|Ito|Yamamoto|Nakamura|Kobayashi|Kato|Yoshida|Yamada) /.test(n)), "JP: family name must come first");
ok(sample("HU").every((n) => /^(Nagy|Kovács|Tóth|Szabó|Horváth|Varga|Kiss|Molnár|Németh|Farkas|Balogh|Papp) /.test(n)), "HU: family name must come first");
ok(sample("ES").every((n) => n.split(" ").length >= 3), "ES: given name + two surnames");
ok(sample("VN").every((n) => /^(Nguyễn|Trần|Lê|Phạm|Hoàng|Huỳnh|Phan|Vũ|Võ|Đặng|Bùi|Đỗ) /.test(n)), "VN: family name first");
ok(sample("MY").some((n) => / bin | binti /.test(n)) && sample("MY").some((n) => / a\/l | a\/p /.test(n)), "MY: bin/binti and a/l, a/p appear");
ok(sample("PL").some((n) => /ska$/.test(n)) && sample("PL").some((n) => /ski$/.test(n)), "PL: both -ska and -ski appear");
ok(sample("PL").filter((n) => /^(Anna|Katarzyna|Agnieszka|Magdalena|Joanna|Monika|Ewa|Zofia|Karolina|Aleksandra) .*ski$/.test(n)).length === 0, "PL: a woman must not get -ski");
ok(sample("IS").every((n) => /(son|dóttir)$/.test(n)), "IS: patronymic surname");
ok(sample("UA").every((n) => n.split(" ").length === 3), "UA: given + patronymic + surname");

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log(`OK: ${SURFSHARK.length} Surfshark countries, ${Object.keys(CULTURES).length} cultures, all checks passed`);
