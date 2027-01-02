/* ===== التسميع: مطابقة ما يسمعه المتصفح من القارئ بكلمات المقطع، كلمةً كلمة ===== */
// The reader recites a stretch from memory. The browser's speech recogniser (the Web Speech API) writes what it hears in
// everyday spelling, without vowels; the stretch is in the Mushaf's spelling. Both are turned into keys that spell a word
// the same way (key), and the heard words are aligned with the stretch's words (matcher): a word is read (ok), read as a
// word one letter away (close), read as another word (bad) or skipped (miss). What the recogniser cannot hear is not
// judged: the vowels, the rules of tajweed, the long alif inside a word (قال / قل have one key).
// The first half has no DOM and runs in Node (scripts/check-tasmee.mjs checks the keys over the whole Quran); the second
// half is the recogniser and the alert sounds.
import { AYA_NUM, align, loose } from "./qdiff.js?v=1.53.0";

const cp = String.fromCodePoint, rng = (a, b) => cp(a) + "-" + cp(b), re = (s, f = "g") => new RegExp(s, f);
const ALIF = cp(0x627), HAMZA = cp(0x621), WAW = cp(0x648), YEH = cp(0x64A), MAQSURA = cp(0x649), HEH = cp(0x647), NOON = cp(0x646);
const DAGGER = cp(0x670);
const MARKS = `${rng(0x610, 0x61A)}${rng(0x64B, 0x65F)}${DAGGER}${rng(0x6D6, 0x6ED)}${rng(0x8D3, 0x8FF)}`;
const LETTERS = `${rng(0x621, 0x63A)}${rng(0x641, 0x64A)}${cp(0x671)}${cp(0x66E)}${cp(0x6D2)}`;
const MID = `(?=[^${LETTERS}]*[${LETTERS}])`; // not the word's last letter
// A hamza written over or under a yāʾ or a wāw (تِلۡقَآيِٕ, ٱللُّؤۡلُوِٕ): the letter is only its seat.
const SEAT = re(`[${YEH}${MAQSURA}${WAW}][${MARKS}]*?[${cp(0x654)}${cp(0x655)}]`);
// A wāw or a yāʾ that carries the dagger alif is read as an alif (ٱلصَّلَوٰةَ, ٱلتَّوۡرَىٰةَ, هَدَىٰهُمۡ); a last yāʾ stays (مُوسَىٰ).
const WAW_ALIF = re(WAW + DAGGER), MAQSURA_ALIF = re(MAQSURA + DAGGER + MID);
// In the texts that write the sukūn as U+06E1, U+0652 marks a letter that is not read: the yāʾ of أَفَإِيْن, نَّبَإِيْ, بِأَيۡيْدٖ.
const SILENT_YEH = re(`[${YEH}${MAQSURA}]${cp(0x652)}`);
// Small letters inside a word stand for full ones (دَاوُۥدَ, إِبۡرَٰهِـۧمَ, نُـۨجِي); at its end they are the ṣila, which is not written.
const SMALL = { [cp(0x6E5)]: WAW, [cp(0x6E6)]: YEH, [cp(0x6E7)]: YEH, [cp(0x6E8)]: NOON };
const SMALL_MID = re(`[${Object.keys(SMALL).join("")}]${MID}`);
const ANY_HAMZA = re(`[${rng(0x621, 0x626)}${cp(0x654)}${cp(0x655)}]`);
const NOT_LETTER = re(`[^${LETTERS}]`);
const WASL = re(cp(0x671)), YEHS = re(`[${MAQSURA}${cp(0x66E)}${cp(0x6D2)}]`), TA_MARBUTA = re(cp(0x629));
const PREFIX = WAW + cp(0x641) + cp(0x628) + cp(0x644) + cp(0x643); // و ف ب ل ك
const HAS_LETTER = re(`[${LETTERS}]`, "");

// The key of a word: its letters as speech is written. Every hamza is one sign whatever its seat, the alif is left out
// (the Mushaf writes many as a dagger alif, and everyday spelling drops some: هذا, ذلك, الرحمن), ة is ه, ى is ي, a doubled
// letter is one (ٱلَّيۡلِ / الليل). headAlif: what an alif at the head of a word becomes (after و ف ب ل ك at most twice):
// nothing in the key itself; a hamza in the second key of a heard word, for a recogniser that writes ان for إن.
// In the Mushaf's text a madda sign only lengthens (دَآبَّةٖ, لَآ: joined to its alif by NFC it would read as the hamza of آ),
// and a small sīn over a ṣād says the letter is read as a sīn (وَيَبۡصُۜطُ, بَصۜۡطَةٗ).
const MADDA = re(cp(0x653)), ALIF_MADDA = re(cp(0x622)), SEEN_OVER_SAD = re(`${cp(0x635)}([${rng(0x64B, 0x652)}${cp(0x6E1)}]*)${cp(0x6DC)}`), SEEN = cp(0x633);
const DAGGERS = re(DAGGER);
function norm(w, mushaf, silent, headAlif, allAlif = false) {
  let s = (mushaf ? w.replace(ALIF_MADDA, ALIF).replace(MADDA, "").replace(SEEN_OVER_SAD, SEEN + "$1") : w).normalize("NFC").replace(SEAT, HAMZA).replace(WAW_ALIF, ALIF).replace(MAQSURA_ALIF, ALIF);
  if (silent) s = s.replace(SILENT_YEH, "");
  if (allAlif) s = s.replace(DAGGERS, ALIF);
  s = s.replace(SMALL_MID, c => SMALL[c]).replace(ANY_HAMZA, HAMZA).replace(NOT_LETTER, "").replace(WASL, ALIF).replace(YEHS, YEH).replace(TA_MARBUTA, HEH);
  let out = "", head = true, n = 0;
  for (const ch of s) {
    let c = ch;
    if (c === ALIF && !allAlif) { if (!head || !headAlif) { head = false; continue; } c = headAlif; head = false; }
    else if (head && !(PREFIX.includes(c) && n < 2)) head = false;
    n++;
    if (c !== out[out.length - 1]) out += c;
  }
  return out;
}
// key: of a word in everyday spelling (what is heard). mushafKey: of a word of the Mushaf; silent: the text marks the
// letters that are not read with U+0652 (the texts whose sukūn is U+06E1).
export const key = w => norm(w, false, false, "");
export const mushafKey = (w, silent = false) => norm(w, true, silent, "");

// Words the Mushaf spells in a way the rules above do not reach, with the key of their everyday spelling. The first
// line was found by scripts/check-tasmee.mjs, which reads the whole Quran in both spellings: an alif for a last yāʾ
// (رَءَا / رأى, لَدَا / لدى), letters that are not read (سَأُوْرِيكُمۡ), words joined (وَأَلَّوِ / وأن لو). The second line is the words whose
// last yāʾ or wāw the Mushaf leaves out (ٱلدَّاعِ / الداعي, وَيَدۡعُ / ويدعو), which a recogniser may write in full.
const ALT_SRC = "رء:رءي ورء:ورءي ونء:ونءي ترء:ترءي ءقص:ءقصي لءقص:لءقصي لد:لدي طغ:طغي تر:تري ءتن:ءتني لزني:لزن يويلتي:يويلت يحسرتي:يحسرت سءوريكم:سءريكم ليسءو:ليسوءو لمسيطرون:لمصيطرون وءلو:وءنلو "
  + "لدع:لدعي دعن:دعني لمهتد:لمهتدي لمتعل:لمتعلي لتلق:لتلقي لتند:لتندي لجور:لجوري بلود:بلودي ود:ودي يءت:يءتي نبغ:نبغي يسر:يسري ءكرمن:ءكرمني ءهن:ءهني صل:صلي بهد:بهدي لهد:لهدي يند:يندي لمند:لمندي تغن:تغني نج:نجي يردن:يردني ويدع:ويدعو يدع:يدعو ويمح:ويمحو سندع:سندعو";
const ALTS = new Map();
for (const pair of ALT_SRC.split(" ").filter(Boolean)) { const [a, b] = pair.split(":"); if (!ALTS.has(a)) ALTS.set(a, []); ALTS.get(a).push(b); }
// Words the Mushaf writes with an open tāʾ and everyday spelling with ة (رَحۡمَتَ ٱللَّهِ / رحمة الله), by their letters with every
// alif kept, so that the plurals (كَلِمَٰتٖ, جَنَّٰتٖ) are not among them. They may come after و ف ب ل ك.
const OPEN_TA = new Set(["رحمت", "نعمت", "امرءت", "سنت", "لعنت", "معصيت", "كلمت", "بقيت", "قرت", "فطرت", "شجرت", "جنت", "ابنت", "مرضات", "غيابت", "بينت", "جمالت"]);
const openTa = (w, silent) => { const k = norm(w, true, silent, "", true); return [0, 1, 2].some(n => OPEN_TA.has(k.slice(n)) && [...k.slice(0, n)].every(c => PREFIX.includes(c))); };

// The opening letters of the surahs are said by their names (الٓمٓ: «ألف لام ميم»), which a recogniser writes in many ways:
// whatever is heard for them is accepted.
const OPENING = new Set(["لم", "لمص", "لر", "لمر", "كهيعص", "طه", "طسم", "طس", "يس", "ص", "حم", "عسق", "ق", "ن"]);
const OPENING_SURAHS = new Set([2, 3, 7, 10, 11, 12, 13, 14, 15, 19, 20, 26, 27, 28, 29, 30, 31, 32, 36, 38, 40, 41, 42, 43, 44, 45, 46, 50, 68]);
const ISTIADHA = ["أعوذ", "بالله", "من", "الشيطان", "الرجيم"], BASMALA = ["بسم", "الله", "الرحمن", "الرحيم"];

// The words of the verses from..to of surah s as the page shows them (split at spaces, the verse's number taken off).
export function verseWords(text) { const full = text.normalize("NFC"); const tail = AYA_NUM.exec(full); return { words: (tail ? full.slice(0, tail.index) : full).split(" ").filter(Boolean), tail: tail ? tail[0] : "" }; }

// What is expected: the taʿawwudh and the basmala, which may be said or not (opt), then the words of the stretch.
// others: hafsKeys() of the surah, for a riwayah other than Hafs.
// k: the word's key; x: other keys taken as the same word; show: its index among the words shown, or -1;
// free: anything, or nothing, is accepted for it.
export function expected(ayat, s, from, to, { silent = false, basmala = true, others = null } = {}) {
  const E = [];
  for (let a = from; a <= to; a++) verseWords(ayat[a - 1][0]).words.forEach((w, i) => {
    const k = mushafKey(w, silent), x = [...(ALTS.get(k) || [])]; if (openTa(w, silent)) x.push(k.slice(0, -1) + HEH);
    const o = others?.[a - 1]?.[i]; if (o && o !== k && !x.includes(o)) x.push(o, ...(ALTS.get(o) || []));
    E.push({ k, x, a, show: E.length, free: !k || (OPENING_SURAHS.has(s) && a <= 2 && i < 2 && OPENING.has(k)), opt: false });
  });
  const pre = [...ISTIADHA, ...(basmala && s !== 9 && E.slice(0, 4).map(e => e.k).join(" ") !== BASMALA.map(key).join(" ") ? BASMALA : [])];
  return [...pre.map(w => ({ k: key(w), x: [], a: 0, show: -1, free: false, opt: true })), ...E];
}

// For a riwayah other than Hafs. A recogniser writes the common spelling, which is Hafs's, whatever it hears: for Warsh's
// يُومِنُونَ it writes يؤمنون, for اَ۬لَاخِرَةِ it writes الآخرة. So every word of the riwayah also takes the key of the word of Hafs that
// stands against it (the surah's words aligned as on the riwayat page, js/qdiff.js). The words that truly differ
// (مَلِكِ / مَٰلِكِ, فَتَثَبَّتُواْ / فَتَبَيَّنُوٓاْ) are then taken as read in either reading: the test is of the memorised words, not of
// the riwayah. Returns, for every verse of the riwayah's surah, the other key of each of its words ("" when none).
export function hafsKeys(rAyat, hafsAyat) {
  const R = [], H = [], out = rAyat.map(() => []);
  rAyat.forEach((v, a) => verseWords(v[0]).words.forEach((w, i) => { out[a][i] = ""; R.push({ w, a, i }); }));
  hafsAyat.forEach(v => verseWords(v[0]).words.forEach(w => H.push(w)));
  const ops = align(R.map(x => loose(x.w)), H.map(loose)), hk = y => mushafKey(H[y], true), set = (x, k) => { out[R[x].a][R[x].i] = k; };
  for (let p = 0; p < ops.length;) {
    if (ops[p][0] === 0) { set(ops[p][1], hk(ops[p][2])); p++; continue; }
    const del = [], ins = []; for (; p < ops.length && ops[p][0] !== 0; p++) (ops[p][0] === 1 ? del : ins).push(ops[p][ops[p][0]]);
    if (del.length === ins.length) del.forEach((x, q) => set(x, hk(ins[q])));
    else if (del.length === 1) set(del[0], ins.map(hk).join(""));
  }
  return out;
}

// The words heard: [{ raw, k, alt }], alt being the key with a hamza for an alif at the head.
export function heardWords(text) {
  const out = [];
  for (const raw of String(text || "").split(/[^\p{L}\p{M}]+/u)) {
    if (!raw || !HAS_LETTER.test(raw)) continue;
    const k = key(raw); if (!k) continue;
    const alt = norm(raw, false, false, HAMZA); out.push({ raw, k, alt: alt === k ? "" : alt });
  }
  return out;
}

// One edit apart (a letter changed, added or left out).
function near(a, b) {
  const n = a.length, m = b.length; if (Math.abs(n - m) > 1) return false;
  let i = 0; while (i < n && i < m && a[i] === b[i]) i++;
  if (n === m) return a.slice(i + 1) === b.slice(i + 1);
  return n > m ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
// A heard word against an expected one: 0 the same word; 1 a letter away, or the beginning of it (in words of four
// letters or more); 2 another word. The beginning: a recogniser may write half of a word that is held long (it wrote
// «الض» for al-Husary's ٱلضَّآلِّينَ), which is a word to check and not a mistake.
const begins = (k, e) => k.length >= 2 && k.length < e.length && e.startsWith(k);
export function cmp(tok, e) {
  if (tok.k === e.k || tok.alt === e.k || e.x.includes(tok.k) || (tok.alt && e.x.includes(tok.alt))) return 0;
  return Math.max(tok.k.length, e.k.length) >= 4 && (near(tok.k, e.k) || begins(tok.k, e.k) || begins(tok.alt, e.k)) ? 1 : 2;
}

export const OK = 1, CLOSE = 2, BAD = 3, MISS = 4;
// The costs of an alignment: a heard word against an expected one by cmp; a heard word that stands for nothing (INS); an
// expected word that was not said (DEL); going back to read again from an earlier word (JUMP, whatever the distance).
// A reading goes back only on two words in a row that are the very words there: one word alone that is like an earlier
// one (الظالمين for ٱلضَّآلِّينَ is a letter away from ٱلۡعَٰلَمِينَ) is a mistake where the reading stands, not a return.
// SAID: a taʿawwudh or basmala word that was said, so that a first «الله» is taken as the stretch's own word when it
// has one. NAMES: how many heard words opening letters may stand for (كٓهيعٓصٓ is said as five names).
const COST = [0, 0.35, 1], INS = 1, DEL = 1, JUMP = 0.5, SAID = 0.02, NAMES = 6;
const BACK = 40, AHEAD = 80, WINDOW = 30, SLACK = 2.5; // the band of words tried for each heard word; how far back a reading may restart
// The joins tried besides one word for one: a heard words for b expected ones, when their letters are the same
// (يَٰٓأَيُّهَا / «يا أيها», مَالِ هَٰذَا / «ما لهذا»).
const JOINS = [[2, 1], [3, 1], [1, 2], [1, 3], [2, 2]];

// The aligner for a list of expected words. update(tokens, tailFinal) aligns everything heard so far and returns
// { pos, reach, st, heard, fixed }: pos is where the reading stands now, reach the furthest it has been; st[j] the state of word
// j (0 not reached; of a word read more than once, its best reading); heard[j] what was heard for a word not read right;
// fixed[j] a word read right after a first reading that was not. The table is kept row by row (a row per heard word),
// so a call only works on the words that changed since the last one.
export function matcher(E) {
  const n = E.length; let toks = [], rows = [];
  const delCost = j => E[j].opt || E[j].free ? 0 : DEL;
  const first = () => { const c = new Float32Array(Math.min(n, AHEAD) + 1), b = new Uint8Array(c.length); for (let j = 1; j < c.length; j++) { c[j] = c[j - 1] + delCost(j - 1); b[j] = 2; } return { lo: 0, c, b, best: 0, far: far(c, 0, 0), ...ahead(c) }; };
  // For every word of a row, the cheapest cell up to WINDOW words further on (w) and how far it is (d): where a reading
  // that goes back to this word may have come from. The furthest among equals: a word that fits nothing, said before
  // going back, is then a mistake in the word the reading stood at, which the second reading puts right.
  const ahead = c => { const m = c.length, w = new Float32Array(m).fill(Infinity), d = new Uint8Array(m); for (let x = 0; x < m; x++) for (let q = x + 1; q < m && q <= x + WINDOW; q++) if (c[q] <= w[x]) { w[x] = c[q]; d[x] = q - x; } return { w, d }; };
  // The furthest word that is nearly as cheap as the cheapest: the band of the next row is set around it, so that a
  // reading that seems to have gone back does not carry the band away from where the reader is.
  const far = (c, lo, best) => { let f = best; for (let j = c.length - 1 + lo; j > best; j--) if (c[j - lo] <= c[best - lo] + SLACK) { f = j; break; } return f; };
  const at = (i, j) => { const r = rows[i]; return r && j >= r.lo && j < r.lo + r.c.length ? r.c[j - r.lo] : Infinity; };
  const joined = (i, a, j, w) => {
    let x = "", y = ""; for (let q = i - a; q < i; q++) x += toks[q].k;
    for (let q = j - w; q < j; q++) { if (E[q].free) return false; y += E[q].k; }
    return x === y || (w === 1 && E[j - 1].x.includes(x));
  };
  // Row i: the cheapest way to have heard i words and stand before expected word j. b: how the cell was reached
  // (1 a word for a word, 2 a word not said, 3 a word for nothing, 4… a join, 8+a a names for opening letters, 64+d the
  // last two heard words read right after going back from d words further on).
  function row(i) {
    const tok = toks[i - 1], prev = rows[i - 1];
    const lo = Math.max(0, prev.far - BACK), hi = Math.min(n, prev.far + AHEAD);
    const c = new Float32Array(hi - lo + 1), b = new Uint8Array(c.length);
    for (let j = lo; j <= hi; j++) {
      let v = Infinity, op = 0;
      if (j > 0) { const d = at(i - 1, j - 1); if (d < Infinity) { const e = E[j - 1], x = d + (e.free ? 0 : COST[cmp(tok, e)] + (e.opt ? SAID : 0)); if (x < v) { v = x; op = 1; } } }
      for (let q = 0; q < JOINS.length; q++) { const [a, w] = JOINS[q]; if (i < a || j < w) continue; const d = at(i - a, j - w); if (d < v && joined(i, a, j, w)) { v = d; op = 4 + q; } }
      if (j > 0 && E[j - 1].free) for (let a = 2; a <= NAMES && a <= i; a++) { const d = at(i - a, j - 1); if (d < v) { v = d; op = 8 + a; } }
      if (i >= 2 && j >= 2) { const r = rows[i - 2], x = j - 2 - r.lo; if (x >= 0 && x < r.w.length && r.w[x] + JUMP < v && !E[j - 2].free && !E[j - 1].free && cmp(toks[i - 2], E[j - 2]) === 0 && cmp(tok, E[j - 1]) === 0) { v = r.w[x] + JUMP; op = 64 + r.d[x]; } }
      { const x = at(i - 1, j) + INS; if (x < v) { v = x; op = 3; } }
      if (j > lo) { const x = c[j - 1 - lo] + delCost(j - 1); if (x < v) { v = x; op = 2; } }
      c[j - lo] = v; b[j - lo] = op;
    }
    // The earliest word among equals: a last word that does not fit is first taken as a word for nothing, and becomes
    // a mistake only when what follows confirms it.
    let best = lo; for (let j = lo + 1; j <= hi; j++) if (c[j - lo] < c[best - lo]) best = j;
    return { lo, c, b, best, far: far(c, lo, best), ...ahead(c) };
  }
  return {
    size: n,
    // closing: the reading is over, so a last heard word that fits nothing is a mistake in the word it stands at.
    update(tokens, tailFinal = true, closing = false) {
      let same = 0; while (same < toks.length && same < tokens.length && toks[same].raw === tokens[same].raw) same++;
      toks = tokens; rows.length = Math.min(rows.length, same + 1);
      if (!rows.length) rows.push(first());
      for (let i = rows.length; i <= toks.length; i++) rows.push(row(i));
      // Back from the end. A word read again is met more than once: its state is its best reading, and early[q] ends
      // as the state of its first one.
      const st = new Uint8Array(n), early = new Uint8Array(n), times = new Uint8Array(n), heard = new Array(n), fixed = new Uint8Array(n);
      const visit = (q, s, raw) => { if (!st[q] || s < st[q]) st[q] = s; early[q] = s; if (times[q] < 255) times[q]++; if (raw && heard[q] === undefined) heard[q] = raw; };
      let i = toks.length, j = rows[i].best, tail = -1;
      if (closing) { const r = rows[i]; for (let q = r.c.length - 1 + r.lo; q > j; q--) if (r.c[q - r.lo] <= r.c[j - r.lo]) { j = q; break; } }
      let pos = j;
      for (let guard = 0; (i > 0 || j > 0) && guard < 1e6; guard++) {
        const r = rows[i], op = r.b[j - r.lo];
        if (op === 1) { const e = E[j - 1], cls = e.free ? 0 : cmp(toks[i - 1], e); visit(j - 1, OK + cls, cls ? toks[i - 1].raw : ""); if (i === toks.length) tail = j - 1; i--; j--; }
        else if (op === 2) { visit(j - 1, E[j - 1].opt || E[j - 1].free ? OK : MISS, ""); j--; }
        else if (op === 3) i--;
        else if (op >= 64) { visit(j - 1, OK, ""); visit(j - 2, OK, ""); if (i === toks.length) tail = j - 1; i -= 2; j += op - 66; }
        else if (op >= 9) { visit(j - 1, OK, ""); i -= op - 8; j--; }
        else if (op >= 4) { const [a, w] = JOINS[op - 4]; for (let q = j - w; q < j; q++) visit(q, OK, ""); i -= a; j -= w; }
        else break;
      }
      for (let q = 0; q < n; q++) if (st[q] === OK && early[q] >= CLOSE) fixed[q] = 1;
      // A last word still being heard may be half a word: a near match waits for the recogniser to settle.
      if (!tailFinal && tail >= 0 && tail === pos - 1 && times[tail] === 1 && st[tail] === CLOSE) { st[tail] = 0; heard[tail] = undefined; pos = tail; }
      let reach = n; while (reach > 0 && !st[reach - 1]) reach--;
      return { pos, reach, st, heard, fixed };
    },
    // A word given as a hint may be said or not.
    hint(j) { if (j >= 0 && j < n && !E[j].opt) { E[j].opt = true; rows = []; toks = []; } },
  };
}

/* ---------- the browser: the recogniser and the sounds ---------- */
const SR = () => typeof window === "undefined" ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null;
export const canListen = () => !!SR();

// Listens until stop(). onText(all the text heard since the start, whether its last word is settled). The recogniser
// ends by itself after a silence, and on phones after every phrase: it is started again, and what it had heard is kept.
// onError(kind): "denied" (the microphone was refused), "nomic", "network", "lang", "failed"; the listening has ended.
export function listen({ lang = "ar-SA", onText, onState, onError }) {
  const Rec = SR(); let rec = null, on = true, base = "", cur = "", settled = true, began = 0, quick = 0, timer = 0;
  const repeats = /Android/i.test(navigator.userAgent); // there Chrome repeats the whole phrase in every result
  const all = () => (base + " " + cur).trim();
  const fail = kind => { if (!on) return; on = false; clearTimeout(timer); try { rec?.abort(); } catch {} onState?.(false); onError?.(kind); };
  function run() {
    if (!on) return;
    rec = new Rec(); rec.lang = lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1; began = Date.now();
    rec.onstart = () => onState?.(true);
    rec.onresult = e => {
      const segs = []; let fin = true;
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i], x = (r[0]?.transcript || "").trim(); if (!x) continue;
        const last = segs[segs.length - 1];
        // On Android a result that only lengthens the one before it takes its place. Elsewhere the results are the
        // phrases one after the other (« بسم الله», « الرحمن», …), and a phrase may rightly begin as the last one did.
        if (repeats && last !== undefined && (x.startsWith(last) || last.startsWith(x))) { if (x.length >= last.length) segs[segs.length - 1] = x; }
        else segs.push(x);
        fin = !!r.isFinal;
      }
      cur = segs.join(" "); settled = fin; quick = 0; onText(all(), settled);
    };
    rec.onerror = e => {
      const k = e.error;
      if (k === "not-allowed" || k === "service-not-allowed") fail("denied");
      else if (k === "audio-capture") fail("nomic");
      else if (k === "network") fail("network");
      else if (k === "language-not-supported") { if (lang !== "ar") { lang = "ar"; } else fail("lang"); }
    };
    rec.onend = () => {
      base = all(); cur = ""; settled = true; if (!on) return;
      onText(base, true);
      quick = Date.now() - began < 700 ? quick + 1 : 0; if (quick >= 5) return fail("failed");
      timer = setTimeout(run, quick ? 350 : 80);
    };
    try { rec.start(); } catch { fail("failed"); }
  }
  run();
  return { stop() { if (!on) return; on = false; clearTimeout(timer); try { rec?.stop(); } catch {} onState?.(false); }, text: all };
}

// The sounds: made here, so that no file is needed. unlockSound() is called inside the tap that starts the listening.
let AC = null;
export function unlockSound() { try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch {} }
function tone(f, at, dur, type, vol) {
  const o = AC.createOscillator(), g = AC.createGain(), t0 = AC.currentTime + at; o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.03);
}
// "error": two falling notes; "done": three rising ones.
export function sound(kind) {
  if (!AC || AC.state !== "running") return;
  try { if (kind === "error") { tone(659.25, 0, 0.14, "triangle", 0.5); tone(440, 0.15, 0.24, "triangle", 0.5); } else [523.25, 659.25, 783.99].forEach((f, i) => tone(f, i * 0.13, 0.26, "sine", 0.35)); } catch {}
}
