// Checks the recitation test (www/js/tasmee.js) without a microphone.
//   node scripts/check-tasmee.mjs [riwayah] [--list]
// 1. The keys: the whole Quran in everyday spelling (Tanzil's simple-clean text, fetched from api.alquran.cloud and kept
//    in the temp folder; it is what a speech recogniser writes when it hears every word right) is given to the matcher
//    as the words heard, against the Mushaf's text of the riwayah (www/quran/<id>.json). For Hafs every word must come
//    out as read; --list prints the words that do not, which is how ALT_SRC in tasmee.js was filled.
// 2. The aligner: a stretch read with a wrong word, a skipped word, a skipped verse, a repeated phrase, a mistake put
//    right, noise and a word cut in two must be judged as a teacher would.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expected, heardWords, matcher, hafsKeys, key, OK, CLOSE, BAD, MISS } from "../www/js/tasmee.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2), LIST = args.includes("--list"), rid = args.find(a => !a.startsWith("--")) || "hafs";
const SRC = "https://api.alquran.cloud/v1/quran/quran-simple-clean", TMP = path.join(os.tmpdir(), "quran-simple-clean.json");
if (!fs.existsSync(TMP)) { const r = await fetch(SRC); if (!r.ok) throw new Error(`${SRC}: HTTP ${r.status}`); fs.writeFileSync(TMP, await r.text()); }
const plain = JSON.parse(fs.readFileSync(TMP, "utf8")).data.surahs.map(s => s.ayahs.map(a => a.text));
const quran = JSON.parse(fs.readFileSync(path.join(ROOT, "www/quran", rid + ".json"), "utf8"));
const silent = JSON.stringify(quran.s[0]).includes(String.fromCodePoint(0x6E1));
const hafs = rid === "hafs" ? null : JSON.parse(fs.readFileSync(path.join(ROOT, "www/quran/hafs.json"), "utf8"));
let bad = 0; const fail = m => { bad++; console.log("✗ " + m); };

// ---------- 1. the keys over the whole Quran ----------
const count = [0, 0, 0, 0, 0], odd = new Map(); let total = 0;
for (let s = 1; s <= 114; s++) {
  const ayat = quran.s[s - 1], E = expected(ayat, s, 1, ayat.length, { silent, others: hafs && hafsKeys(ayat, hafs.s[s - 1]) });
  const r = matcher(E).update(heardWords(plain[s - 1].join(" ")));
  if (rid === "hafs" && r.pos !== E.length) fail(`surah ${s}: stopped at word ${r.pos} of ${E.length}`);
  E.forEach((e, j) => {
    if (e.show < 0) return; total++; count[r.st[j]]++;
    if (r.st[j] !== OK) { const w = `${e.k} ${r.st[j] === MISS ? "—" : key(r.heard[j] || "")}`; if (!odd.has(w)) odd.set(w, { n: 0, at: `${s}:${e.a}`, st: r.st[j] }); odd.get(w).n++; }
  });
}
console.log(`${rid}: ${total} words; read ${count[OK]}, near ${count[CLOSE]}, wrong ${count[BAD]}, skipped ${count[MISS]}; ${odd.size} different spellings`);
if (LIST) for (const [w, o] of [...odd].sort((a, b) => b[1].n - a[1].n)) console.log(`  ${["", "", "near", "wrong", "skip"][o.st]}\t${o.n}\t${o.at}\t${w}`);
// Hafs's own words must all be read. In another riwayah a few words have no word of Hafs against them (a word more or less).
if (total - count[OK] > (rid === "hafs" ? 0 : 3)) fail(`${rid}: ${total - count[OK]} words of the plain text are not taken as read (run with --list)`);

// ---------- 2. the aligner on a stretch (Hafs, al-Baqarah 255) ----------
if (rid === "hafs") {
  const ayat = quran.s[1], E = expected(ayat, 2, 255, 255, { silent: true }), pre = E.findIndex(e => e.show === 0);
  const said = plain[1][254].split(" ").filter(w => /\p{L}/u.test(w));
  const run = (words, final = true) => { const r = matcher(E).update(heardWords(words.join(" ")), final); return { ...r, shown: [...r.st.slice(pre)] }; };
  const all = st => st.every(x => x === OK);
  const t = (name, ok) => ok ? console.log("✓ " + name) : fail(name);
  let r = run(said); t("the verse read right, with nothing before it", r.pos === E.length && all(r.shown));
  r = run(["أعوذ", "بالله", "من", "الشيطان", "الرجيم", "بسم", "الله", "الرحمن", "الرحيم", ...said]); t("the taʿawwudh and the basmala before it", r.pos === E.length && all(r.shown));
  { const w = [...said]; w[3] = "الرحمن"; r = run(w); t("a wrong word is marked, and only it", r.shown[3] === BAD && r.shown.filter(x => x !== OK).length === 1 && r.heard[pre + 3] === "الرحمن"); }
  { const w = [...said]; w.splice(5, 1); r = run(w); t("a skipped word is marked, and only it", r.shown[5] === MISS && r.shown.filter(x => x !== OK).length === 1); }
  { const w = [...said]; w.splice(10, 8); r = run(w); t("eight skipped words", r.shown.slice(10, 18).every(x => x === MISS) && r.shown.filter(x => x !== OK).length === 8); }
  { const w = [...said.slice(0, 12), ...said.slice(8, 12), ...said.slice(12)]; r = run(w); t("a phrase said twice is no mistake", r.pos === E.length && all(r.shown)); }
  { const w = [...said.slice(0, 6), "الرحيم", ...said.slice(7, 9), ...said.slice(5, 9), ...said.slice(9)]; r = run(w); t("a mistake put right by reading the phrase again", r.pos === E.length && all(r.shown) && r.fixed[pre + 6] === 1 && r.fixed.reduce((x, y) => x + y, 0) === 1 && r.heard[pre + 6] === "الرحيم"); }
  { const w = [...said.slice(0, 4), "اه", ...said.slice(4, 20), "طيب", ...said.slice(20)]; r = run(w); t("noise between the words", r.pos === E.length && all(r.shown)); }
  { const w = [...said.slice(0, 7), "الرحيم"]; r = run(w, false); t("a last word that does not fit waits for what follows", r.reach === pre + 7 && r.shown.slice(0, 7).every(x => x === OK) && r.shown[7] === 0); }
  { const w = [...said.slice(0, 7), "الرحيم", ...said.slice(8, 10)]; r = run(w, false); t("and is a mistake once the reading goes on", r.shown[7] === BAD && r.pos === pre + 10 && r.reach === pre + 10); }
  { const w = [...said.slice(0, -1), "الحكيم"]; r = run(w); const last = E.length - 1; t("a wrong last word waits", r.st[last] === 0 && r.reach === last); r = matcher(E).update(heardWords(w.join(" ")), true, true); t("and is a mistake when the reading is over", r.st[last] === BAD && r.reach === E.length); }
  { const E2 = expected(quran.s[1], 2, 21, 21, { silent: true }), p2 = E2.findIndex(e => e.show === 0); const r2 = matcher(E2).update(heardWords("يا أيها الناس اعبدوا ربكم الذي خلقكم")); t("«يا أيها» for يَٰٓأَيُّهَا", r2.pos === p2 + 6 && [...r2.st.slice(p2, p2 + 6)].every(x => x === OK)); }
  { const E3 = expected(quran.s[1], 2, 1, 2, { silent: true }), p3 = E3.findIndex(e => e.show === 0); const r3 = matcher(E3).update(heardWords("ألف لام ميم ذلك الكتاب لا ريب فيه هدى للمتقين")); t("the opening letters said by their names", r3.pos === E3.length && [...r3.st.slice(p3)].every(x => x === OK)); }
  { const m = matcher(E); let r4 = m.update(heardWords(said.slice(0, 5).join(" "))); m.hint(r4.pos); r4 = m.update(heardWords([...said.slice(0, 5), ...said.slice(6)].join(" "))); t("a word given as a hint may be left unsaid", r4.pos === E.length && r4.st[pre + 5] === OK); }
  // al-Fatiha with «الظالمين» for its last word: a letter away from «العالمين» earlier in it, yet a mistake in the last word.
  { const EF = expected(quran.s[0], 1, 1, 7, { silent: true }), pf = EF.findIndex(e => e.show === 0), F = plain[0].join(" ").split(" ").filter(w => /\p{L}/u.test(w)), last = EF.length - 1;
    const w = [...F.slice(0, -1), "الظالمين"]; let rf = matcher(EF).update(heardWords(w.join(" ")), true);
    t("a wrong last word like an earlier word is no return to it", rf.st[last] === 0 && rf.reach === last && rf.pos === last && [...rf.st.slice(pf, last)].every(x => x === OK));
    rf = matcher(EF).update(heardWords(w.join(" ")), true, true); t("and is a mistake in the last word when the reading is over", rf.st[last] === BAD && rf.heard[last] === "الظالمين" && [...rf.st.slice(pf, last)].every(x => x === OK));
    rf = matcher(EF).update(heardWords([...F.slice(0, -1), "الض"].join(" ")), true, true); t("half of the last word is a word to check, not a mistake", rf.st[last] === CLOSE && rf.reach === EF.length && [...rf.st.slice(pf, last)].every(x => x === OK));
    rf = matcher(EF).update(heardWords([...w, ...F.slice(-2)].join(" ")), true); t("put right by the last two words read again", rf.pos === EF.length && rf.st[last] === OK && rf.fixed[last] === 1 && rf.fixed.reduce((x, y) => x + y, 0) === 1); }
  { const m = matcher(E); let ok = true, n = 0; for (let i = 1; i <= said.length; i++) { const r5 = m.update(heardWords(said.slice(0, i).join(" ")), false); ok &&= r5.pos === pre + i; n++; } t(`word by word, as it is heard (${n} steps)`, ok); }
}
if (bad) { console.log(`\n${bad} problem(s)`); process.exit(1); }
console.log("\nالتسميع: المطابقة سليمة.");
