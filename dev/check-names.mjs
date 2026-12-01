// Checks the name-suggestion data. Run: node dev/check-names.mjs   (Node >= 22.6 strips the types)
// Two layers, and only the second one can catch a wrong RULE:
//  1. Structure: re-enumerate every name a culture's table allows and assert suggestNames() only
//     returns those (catches generator bugs; it shares the table, so it cannot catch a bad table).
//  2. Independent expectations (section 6): hand-typed given-name genders, surname endings and word
//     order per country, written here and not derived from the data. A female name paired with a
//     masculine surname form, or family name in the wrong position, fails here.
// Neither layer proves the names are culturally right: that needs a native-speaker review.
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
          for (const father of c.fa) set.add(`${given} ${sur(c.lab ?? ["bin", "binti"], g)} ${father}`);
          break;
        case "al":
          for (const father of c.fa) set.add(`${given} ${sur(c.lab ?? ["a/l", "a/p"], g)} ${father}`);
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
// (Also: no component repeated, e.g. "Thomas Thomas", in any country.)
for (const code of SURFSHARK) {
  const r = mulberry32(5);
  for (let i = 0; i < 400; i++) for (const n of suggestNames(code, 3, { rng: r })) {
    // The only legitimate repeat is a reduplicated Burmese given name ("Moe Moe"); drop it, then no word may repeat.
    const rest = n.replace(/^(Su Su|Moe Moe|Aye Aye|Phyu Phyu) /, "");
    const w = rest.toLowerCase().split(" ");
    if (new Set(w).size !== w.length) fail(`${code}: repeated word in "${n}"`);
  }
}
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

// 6. Independent, hand-typed expectations (NOT derived from personNames.ts).
const names = (code, n = 600) => {
  const out = new Set();
  const r = mulberry32(4242);
  for (let i = 0; i < n; i++) for (const x of suggestNames(code, 3, { rng: r })) out.add(x);
  return [...out];
};
/** For countries whose surname changes with the sex: female given names must carry the feminine form. */
const GENDERED = [
  // code, female given names (hand-typed), female surname test, male given names, male surname test
  ["PL", "Anna Katarzyna Agnieszka Magdalena Joanna Monika Ewa Zofia Karolina Aleksandra", /(ska|cka|Nowak|Wójcik|Woźniak|Mazur|Krawczyk)$/, "Jakub Piotr Tomasz Michał Marcin Paweł Krzysztof Łukasz Kamil Wojciech", /(ski|cki|Nowak|Wójcik|Woźniak|Mazur|Krawczyk)$/],
  ["CZ", "Jana Eva Lucie Petra Tereza Kateřina Veronika Markéta Barbora Lenka", /á$/, "Jan Petr Tomáš Martin Jakub Lukáš Ondřej David Michal Pavel", /[^á]$/],
  ["SK", "Jana Mária Lucia Katarína Zuzana Eva Monika Veronika", /á$/, "Peter Martin Ján Marek Juraj Michal Róbert Matej", /[^á]$/],
  ["BG", "Maria Elena Ivanka Petya Desislava Radostina Nadezhda Yordanka", /a$/, "Georgi Ivan Dimitar Nikolay Stoyan Petar Hristo Krasimir", /v$/],
  ["MK", "Ana Marija Elena Snezhana Biljana Violeta Katerina Mira", /ska$/, "Aleksandar Stefan Marko Dimitar Nikola Goran Filip Vladimir", /ski$/],
  ["LT", "Rūta Giedrė Gabija Ieva Eglė Aistė Jurgita Laura", /ė$/, "Jonas Tomas Andrius Mantas Darius Rokas Paulius Gintaras", /s$/],
  ["LV", "Anna Līga Ieva Laura Inese Zane Dace Baiba", /[ae]$/, "Jānis Andris Māris Kristaps Edgars Aigars Raimonds Artūrs", /[sš]$/],
  ["AZ", "Aysel Gunel Leyla Nigar Sevinj Aynur Narmin Lala", /(ova|eva)$/, "Elvin Rashad Farid Orkhan Tural Kamran Vugar Elchin", /(ov|ev)$/],
  ["KZ", "Aigerim Dana Madina Aliya Zhanar Gulnara Saule Assel", /(ova|eva)$/, "Aidos Nurlan Bauyrzhan Yerlan Daulet Askar Timur Marat", /(ov|ev)$/],
  ["UZ", "Dilnoza Malika Nilufar Zilola Madina Gulnora Shahnoza Nodira", /(ova|eva)$/, "Jasur Rustam Dilshod Sardor Bekzod Otabek Azizbek Timur", /(ov|ev)$/],
  ["IS", "Guðrún Sigríður Anna Kristín Helga Margrét Ragnheiður Þórunn", /dóttir$/, "Jón Guðmundur Gunnar Sigurður Einar Ólafur Kristján Magnús", /son$/],
  ["MM", "Thida Khin Su Hnin Aye Moe Thandar Phyu", /(Hlaing|Nwe|Mon|Swe|Yi|Thu|Aye|San)$/, "Aung Zaw Htet Kyaw Min Than Soe Nay", /(Win|Htay|Naing|Oo|Thant|Lwin|Myint|Aung)$/],
  ["BT", "Dechen Choden Tashi Yeshey Kezang Lhamo Sangay", /(Zangmo|Wangmo|Pelden|Dema|Yangzom|Pelzom|Dorji|Namgay)$/, "Tshering Karma Sonam Kinga Jigme Ugyen Tenzin", /(Zangpo|Wangchuk|Penjor|Gyeltshen|Lhendup|Tobgay|Dorji|Namgay)$/],
  ["GR", "Maria Eleni Katerina Sofia Georgia Dimitra Ioanna Anastasia", /(Papadopoulou|Georgiou|Nikolaidou|Dimitriou|Konstantinidou|Ioannou|Antoniou|Karagianni|Vasileiou|Alexiou|Makri|Pappa)$/, "Giorgos Dimitris Nikos Konstantinos Ioannis Panagiotis Christos Vasilis", /(Papadopoulos|Georgiou|Nikolaidis|Dimitriou|Konstantinidis|Ioannou|Antoniou|Karagiannis|Vasileiou|Alexiou|Makris|Pappas)$/],
  ["ID", "Siti Dewi Sri Putri Ayu Rina Wulan Indah", /(Saputri|Pratiwi|Kurniawati|Setiawati|Hidayati|Susanti|Hartini|Wijayanti|Siregar|Nasution|Simanjuntak|Lubis|Harahap|Hasibuan)$/, "Budi Agus Eko Andi Rizky Dimas Bayu Hendra", /(Saputra|Pratama|Kurniawan|Setiawan|Hidayat|Susanto|Hartono|Wijaya|Siregar|Nasution|Simanjuntak|Lubis|Harahap|Hasibuan)$/],
];
for (const [code, fGiven, fSur, mGiven, mSur] of GENDERED) {
  const F = new Set(fGiven.split(" ")), M = new Set(mGiven.split(" "));
  let seenF = 0, seenM = 0;
  for (const n of names(code)) {
    const first = n.split(" ")[0];
    const isF = F.has(first) && !M.has(first), isM = M.has(first) && !F.has(first);
    if (isF) { seenF++; ok(fSur.test(n), `${code}: woman "${n}" has a masculine surname form`); }
    if (isM) { seenM++; ok(mSur.test(n), `${code}: man "${n}" has a feminine surname form`); }
  }
  ok(seenF > 5 && seenM > 5, `${code}: gender check saw too few names (F${seenF}/M${seenM}); the check is vacuous`);
}
// Greek: -os / -ou pairs
for (const n of names("GR")) {
  const fem = /^(Maria|Eleni|Katerina|Sofia|Georgia|Dimitra|Ioanna|Anastasia) /.test(n);
  if (/Papadopoulos$/.test(n)) ok(!fem, `GR: woman "${n}" with -os`);
  if (/Papadopoulou$/.test(n)) ok(fem, `GR: man "${n}" with -ou`);
}
// Ukrainian patronymic follows the sex of the person
for (const n of names("UA")) {
  const fem = /^(Olena|Iryna|Oksana|Nataliia|Tetiana|Kateryna|Svitlana|Maryna) /.test(n);
  ok(fem ? /ivna /.test(n) : /ovych /.test(n), `UA: patronymic does not match the sex in "${n}"`);
}
// Word order and particles, by country (hand-typed family-name lists).
const firstWord = (code, list) => {
  const re = new RegExp(`^(${list}) `);
  for (const n of names(code)) ok(re.test(n), `${code}: family name must come first in "${n}"`);
};
firstWord("KR", "Kim|Lee|Park|Choi|Jung|Kang|Cho|Yoon|Jang|Lim|Han|Oh");
firstWord("TW", "Chen|Lin|Huang|Chang|Lee|Wang|Wu|Liu|Tsai|Yang|Hsu|Cheng");
firstWord("HK", "Chan|Wong|Lee|Cheung|Lau|Leung|Ho|Ng|Yip|Tam|Lam|Chow");
firstWord("MO", "Chan|Lei|Ho|Leong|Lao|Ng|Sou|Wong|Chu|Iong|Lam|Cheong");
firstWord("KH", "Sok|Chea|Kim|Chhun|Heng|Keo|Ly|Meas|Mao|Ouk|Pich|Sao");
firstWord("MN", "Ochirbatyn|Sükhbaataryn|Ganbaataryn|Batbayaryn|Erdeniin|Tsakhiagiin|Dorjiin|Boldyn");
// Two surnames: Spain, Mexico... have given + 2 surnames; Argentina has given + 1; Philippines given + 2.
for (const code of ["ES", "MX", "CO", "PE", "CL", "PA", "PR", "UY", "BR", "PT", "PH", "AD"])
  for (const n of names(code, 200)) ok(n.split(" ").length >= 3, `${code}: needs given + two surnames, got "${n}"`);
for (const n of names("AR", 200)) ok(n.split(" ").length === 2, `AR: given + one surname, got "${n}"`);
// Malay / Indian-Malaysian markers: Malaysia vs Singapore spell them differently.
const my = names("MY"), sg = names("SG");
ok(my.some((n) => / binti /.test(n)) && !my.some((n) => / binte /.test(n)), "MY: binti, never binte");
ok(my.some((n) => / a\/[lp] /.test(n)) && !my.some((n) => / [sd]\/o /.test(n)), "MY: a/l, a/p, never s/o, d/o");
ok(sg.some((n) => / binte /.test(n)) && !sg.some((n) => / (binti|a\/[lp]) /.test(n)), "SG: binte and s/o, d/o only");
ok(sg.some((n) => / [sd]\/o /.test(n)), "SG: s/o, d/o appear");
ok(names("BN").every((n) => / bin(ti)? /.test(n)), "BN: bin/binti");
// Belgium is Flemish/Walloon, not Dutch: capitalised particle, no Dutch-only surnames.
ok(!names("BE").some((n) => /\b(de Jong|van Dijk|van den Berg|de Vries)\b/.test(n)), "BE: Netherlands-only surnames leaked in");
ok(names("BE").some((n) => /Peeters|Janssens|Maes/.test(n)), "BE: Flemish surnames missing");
// Cyprus: Greek Cypriot spelling only (no verified Turkish-Cypriot data).
ok(names("CY").some((n) => /Panayiotis/.test(n)) && !names("CY").some((n) => /Papadopoulos|Nikolaidis/.test(n)), "CY: Cypriot Greek spelling / no mainland-only surnames");

// Vietnam: the middle name follows the sex (Thị / Văn ...), judged by hand-typed given-name sets.
{
  const MALE = new Set("Hùng Dũng Nam Khoa Long Tuấn Phúc Hải Bảo Thịnh".split(" "));
  const FEMALE = new Set("Lan Hương Linh Trang Thảo Mai Anh Hà Ngân Phương".split(" "));
  let nm = 0, nf = 0;
  for (const n of names("VN")) {
    const [, mid, given] = n.split(" ");
    if (MALE.has(given) && !FEMALE.has(given)) { nm++; ok(/^(Văn|Hữu|Quang|Minh|Đức|Thanh)$/.test(mid), `VN: man "${n}" has a female middle name`); }
    if (FEMALE.has(given) && !MALE.has(given)) { nf++; ok(/^(Thị|Ngọc|Thu|Kim|Hồng|Thanh)$/.test(mid), `VN: woman "${n}" has a male middle name`); }
  }
  ok(nm > 5 && nf > 5, "VN: gender check is vacuous");
}
// Malay / Malaysian-Indian / Singapore: man = bin, a/l, s/o ; woman = binti, binte, a/p, d/o.
{
  const MALAY_M = ["Ahmad", "Muhammad Hafiz", "Faiz", "Aiman", "Amir", "Farid", "Zulkifli", "Hakim", "Syafiq"];
  const MALAY_F = ["Nurul Aisyah", "Siti Aminah", "Nur Syafiqah", "Aina", "Farah", "Nadia", "Aisyah", "Siti Hajar"];
  const TAMIL_M = ["Kumar", "Rajesh", "Suresh", "Vijay", "Ganesh", "Murugan", "Siva", "Prakash"];
  const TAMIL_F = ["Priya", "Kavitha", "Devi", "Anjali", "Malini", "Sangeetha", "Revathi", "Lakshmi"];
  for (const code of ["MY", "SG", "BN"]) for (const n of names(code)) {
    const m = n.match(/^(.+?) (bin|binti|binte|a\/l|a\/p|s\/o|d\/o) /);
    if (!m) continue;
    const male = ["bin", "a/l", "s/o"].includes(m[2]);
    const pool = /^(bin|binti|binte)$/.test(m[2]) ? (male ? MALAY_M : MALAY_F) : male ? TAMIL_M : TAMIL_F;
    ok(pool.includes(m[1]), `${code}: "${n}" pairs a ${male ? "man" : "woman"} marker with the wrong given name`);
  }
}
// Two surnames must differ (single-word surnames repeat as "X X" at the end).
for (const code of ["ES", "MX", "CO", "PE", "CL", "PA", "PR", "UY", "BR", "PT"])
  for (const n of names(code, 300)) ok(!/(\S+) \1$/.test(n), `${code}: same surname twice in "${n}"`);

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log(`OK: ${SURFSHARK.length} Surfshark countries, ${Object.keys(CULTURES).length} cultures, all checks passed`);
