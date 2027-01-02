// Sanity checks: required files, adhkar data, Mushaf data, hadith index, radios list, JS syntax.
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const root = path.join(__dirname, "..", "www"); let ok = true;
const fail = m => { ok = false; console.error("✗", m); };
const readJson = f => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));

for (const f of ["index.html", "manifest.webmanifest", "sw.js", "css/fonts.css", "css/app.css", "js/app.js", "js/quran.js", "js/i18n.js", "js/offline.js", "js/mirror.js", "js/hadith.js", "js/tafsir.js", "js/asma.js", "js/dua.js", "js/kutub.js", "js/faqih.js", "js/fihris-words.js", "js/prayer.js", "js/prayer-calc.js", "js/videos.js", "js/install.js", "js/tajweed.js", "js/hijri.js", "js/mawasim.js", "js/jadwa.js", "js/shabab.js", "js/qibla.js", "js/clip.js", "js/glyphs.js", "js/qaida.js", "js/arabic.js", "js/guide.js", "js/mutun.js", "js/qiraat.js", "js/qdiff.js", "js/hifz.js", "js/tasmee.js", "audio/silence.mp3", "js/vendor/hls.light.min.js", "adhan/index.json", "tafsir/index.json", "asma/book.json", "kutub/index.json", "fihris/index.json", "data/audio-sizes.json", "data/hisn.json", "data/hisn.en.json", "data/extras.json", "data/fadl.json", "data/dua.json", "data/radios.json", "data/lessons.json", "data/videos.json", "data/tajweed.json", "data/qaida.json", "data/guide.json", "data/mawasim.json", "data/shabab.json", "guide/ar.json", "guide/en.json", "data/mutun.json", "data/qiraat.json", "quran/index.json", "mushaf/madinah.json", "mushaf/ayat.json", "mushaf/jalala.json", "mushaf/tajweed.json", "i18n/ar.json", "i18n/en.json",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/favicon.svg", "icons/og-image.jpg",
  "google1c71f2e57f82590c.html"]) // Google Search Console ownership: removing it loses the verification
  if (!fs.existsSync(path.join(root, f))) fail("missing " + f);

// Adhkar
const db = readJson("data/hisn.json");
const ids = new Set(db.categories.map(c => c.id));
if (ids.size !== db.categories.length) fail("duplicate category ids");
db.sections.flatMap(s => s.cats).forEach(id => { if (!ids.has(id)) fail("section references unknown cat " + id); });
const used = new Set(db.sections.flatMap(s => s.cats)); ids.forEach(id => { if (!used.has(id)) fail("cat not in any section " + id); });
db.categories.forEach(c => c.items.forEach(i => { if (!i.text || !(i.repeat >= 1)) fail(`bad item ${c.id}:${i.id}`); if (i.audio && !/\/[^/]+\.mp3$/.test(i.audio)) fail(`bad audio url ${c.id}:${i.id}`); }));

// The counter must match a count written in the dhikr text, e.g. "(سبع مرات)".
// Allowed exceptions: the count applies to only part of the dhikr, or to an action rather than words.
const PARTIAL_REPEAT = new Set([66, 67, 106, 114, 138]);
const COUNT_WORDS = [[/مرتين|مرتان/, 2], [/ثلاث\S* وثلاثين/, 33], [/أربع\S* وثلاثين/, 34], [/ثلاث/, 3], [/أربع/, 4], [/خمس/, 5], [/سبع/, 7], [/عشر/, 10], [/مائة|مئة/, 100]];
db.categories.forEach(c => c.items.forEach(i => {
  if (PARTIAL_REPEAT.has(i.id)) return;
  const plain = i.text.replace(/[ً-ْٰـ]/g, "");
  const hints = [...plain.matchAll(/\(([^()]{0,40}مر[^()]{0,40})\)/g)].map(m => m[1]);
  const counts = hints.map(h => (COUNT_WORDS.find(([re]) => re.test(h)) || [null, /مرة واحدة/.test(h) ? 1 : null])[1]).filter(Boolean);
  if (counts.length && !counts.includes(i.repeat)) fail(`repeat ${c.id}:${i.id} is ${i.repeat} but the text says ${counts.join("/")} — fix in scripts/hisn-corrections.js`);
}));

// The virtue, narrator and source of each morning and evening dhikr (scripts/build-fadl.js): every dhikr of chapter 27
// has its source, and a virtue pointing to another dhikr (see) points to one that exists.
const fadl = readJson("data/fadl.json"), c27 = db.categories.find(c => c.id === 27);
const itemIds = new Set(db.categories.flatMap(c => c.items.map(i => i.id)));
c27.items.forEach(i => { if (!fadl.items[i.id]?.src.length) fail(`data/fadl.json: no source for dhikr ${i.id} — run npm run fadl`); });
for (const [id, x] of Object.entries(fadl.items)) {
  if (!c27.items.some(i => i.id === Number(id))) fail(`data/fadl.json: ${id} is not a morning or evening dhikr`);
  x.fadl.forEach(f => { if (f.see ? !itemIds.has(f.see) : !f.t) fail(`data/fadl.json ${id}: empty virtue or unknown dhikr ${f.see}`); });
}
if (!fadl.intro?.t || !fadl.intro.src) fail("data/fadl.json: no virtue for the chapter");

// Mushaf: every riwayah file + font exists and verse counts match the index
const qi = readJson("quran/index.json"); let ayat = 0;
if (qi.riwayat.length !== 8) fail("expected 8 riwayat, got " + qi.riwayat.length);
for (const r of qi.riwayat) {
  for (const f of [r.data, r.font]) if (!fs.existsSync(path.join(root, f))) fail("missing " + f);
  const d = readJson(r.data);
  const n = d.s.reduce((a, s) => a + s.length, 0); ayat += n;
  if (d.s.length !== 114 || n !== r.ayat) fail(`${r.id}: ${d.s.length} surahs / ${n} ayat, index says ${r.ayat}`);
  if (r.surahs.some((s, i) => s[1] !== d.s[i].length)) fail(`${r.id}: surah lengths differ from index`);
  if (d.e && d.e.some((s, i) => s.length !== d.s[i].length)) fail(`${r.id}: emlaey length mismatch`);
  if (!r.basmala) fail(`${r.id}: missing basmala`);
}

// Printed pages (Hafs): the verse map mushaf/ayat.json must cover exactly the glyphs of mushaf/madinah.json,
// every verse once and in order, and give 240 quarters of a hizb in order. Both files are cached for good
// (QURAN_CACHE in sw.js), so a rebuild of either must also rename the files or bump QURAN_CACHE.
const pagesJson = readJson("mushaf/madinah.json"), ayatJson = readJson("mushaf/ayat.json"); const hafsIdx = qi.riwayat.find(r => r.id === "hafs");
{
  let prev = [1, 0], verses = 0;
  pagesJson.pages.forEach((page, i) => {
    const glyphs = page.filter(x => x.w1).reduce((n, x) => n + x.w1.split(" ").length, 0);
    const runs = ayatJson.pages[i] || [];
    if (runs.reduce((n, r) => n + r[2], 0) !== glyphs) fail(`mushaf/ayat.json page ${i + 1}: glyph count differs from madinah.json`);
    runs.forEach(([s, a]) => { const next = a === prev[1] + 1 && s === prev[0] || (a === 1 && s === prev[0] + 1); if (!next) fail(`mushaf/ayat.json page ${i + 1}: ${s}:${a} out of order`); prev = [s, a]; verses++; });
  });
  if (ayatJson.pages.length !== 604 || verses !== hafsIdx.ayat) fail(`mushaf/ayat.json: ${ayatJson.pages.length} pages / ${verses} verses`);
  if (ayatJson.rub.length !== 240 || ayatJson.rub.some(([s, a], i) => i && !(s > ayatJson.rub[i - 1][0] || (s === ayatJson.rub[i - 1][0] && a > ayatJson.rub[i - 1][1])))) fail("mushaf/ayat.json: quarters must be 240 in order");
  // Cross-check with the King Fahd Complex text: every quarter starts at a verse marked ۞, except at the start of a surah.
  const hafsText = readJson(hafsIdx.data); const rubMark = (s, a) => hafsText.s[s - 1][a - 1][0].includes("۞");
  const marked = hafsText.s.flatMap((ay, si) => ay.map((x, ai) => [si + 1, ai + 1]).filter(([s, a]) => rubMark(s, a)));
  if (ayatJson.rub.some(([s, a]) => a !== 1 && !rubMark(s, a)) || marked.some(([s, a]) => !ayatJson.rub.some(r => r[0] === s && r[1] === a))) fail("mushaf/ayat.json: quarters differ from the ۞ marks in quran/hafs.json");
}

// The name of Allah on the printed pages (mushaf/jalala.json): glyph indexes inside each page, 2699 + 5 (اللهم) words.
{
  const jl = readJson("mushaf/jalala.json"), tj = readJson("mushaf/tajweed.json");
  if (jl.count !== 2704 || jl.pages.length !== 604) fail(`mushaf/jalala.json: ${jl.count} words on ${jl.pages.length} pages`);
  jl.pages.forEach((idx, i) => { const glyphs = pagesJson.pages[i].filter(x => x.w1).reduce((n, x) => n + x.w1.split(" ").length, 0); if (idx.some((g, j) => !(g >= 0 && g < glyphs) || (j && g <= idx[j - 1]))) fail(`mushaf/jalala.json page ${i + 1}: glyph index outside the page or out of order`); });
  if (!/{n}/.test(tj.fonts?.v4?.url || "") || !(tj.fonts.v4.bytes > 0)) fail("mushaf/tajweed.json: v4 font url with {n} and size required");
}

// The Shamarly print (scripts/build-mushaf-shamarly.js): 521 pages, every verse once and in order with its boxes inside
// the picture, and the first verse that starts on each page as mushaf/shamarly.json gives it.
{
  const sh = readJson("mushaf/shamarly.json"), { pages } = readJson("mushaf/shamarlyayat.json"); let prev = [1, 0], verses = 0;
  if (sh.first !== 2 || sh.starts.length !== 521 || pages.length !== 521) fail(`mushaf/shamarly.json: ${sh.starts.length} pages, ${pages.length} with verses`);
  if (!/^https:\/\/cdn\.jsdelivr\.net\/gh\/hifdziapp\/mushaf@[0-9a-f]{40}\/.*{n}\.png$/.test(sh.fonts?.sh?.url || "") || !(sh.fonts.sh.bytes > 0)) fail("mushaf/shamarly.json: picture url with {n} and size required");
  pages.forEach((p, i) => {
    let first = null;
    p.v.forEach(([s, a, ...b], j) => {
      const same = s === prev[0] && a === prev[1];
      if (same ? j > 0 : !(s === prev[0] && a === prev[1] + 1) && !(s === prev[0] + 1 && a === 1)) fail(`mushaf/shamarlyayat.json page ${i + 2}: ${s}:${a} out of order`);
      if (!same) { verses++; first ||= [s, a]; prev = [s, a]; }
      if (!b.length || b.length % 4 || b.some((x, k) => x < 0 || x > (k % 4 < 2 ? p.w : p.h) || (k % 2 && x <= b[k - 1]))) fail(`mushaf/shamarlyayat.json page ${i + 2}: bad boxes for ${s}:${a}`);
    });
    if (String(first) !== String(sh.starts[i])) fail(`mushaf/shamarly.json page ${i + 2}: starts at ${sh.starts[i]}, its verses say ${first}`);
  });
  if (verses !== hafsIdx.ayat) fail(`mushaf/shamarlyayat.json: ${verses} verses`);
}

// The Tajweed rules page (data/tajweed.json, scripts/build-tajweed.js): every example's glyphs follow each other on its
// printed page, every colour in the text is one of the key, every poem quote has its verses, every text is [Arabic, English].
const tjr = readJson("data/tajweed.json");
{
  const pair = (x, where) => { if (!Array.isArray(x) || x.length !== 2 || x.some(v => typeof v !== "string" || !v.trim())) fail(`data/tajweed.json ${where}: text must be [Arabic, English]`); };
  const codes = new Set(tjr.colors.map(c => c.c));
  const checkEx = (x, where) => {
    const tokens = (pagesJson.pages[x.p - 1] || []).filter(l => l.w2).flatMap(l => l.w2.split(" ")), g = x.g.flatMap(c => c.split(" "));
    if (!/^\d+:\d+$/.test(x.k) || !x.t || !tokens.some((_, i) => g.every((c, j) => tokens[i + j] === c))) fail(`data/tajweed.json ${where} ${x.k}: glyphs not on page ${x.p}`);
    if (x.n) pair(x.n, `${where} ${x.k}`);
  };
  const checkMatn = (m, where) => { if (!tjr.books[m.b] || m.v.length !== m.to - m.from + 1 || m.v.some(v => v.length !== 2)) fail(`data/tajweed.json ${where}: verses ${m.b} ${m.from}–${m.to} incomplete`); };
  if (tjr.colors.length !== 8 || tjr.colors.some(c => !/^#[0-9a-f]{6}$/.test(c.light) || !/^#[0-9a-f]{6}$/.test(c.dark) || !tjr.chapters.some(ch => ch.id === c.rule))) fail("data/tajweed.json: the key needs 8 colours, each with its day and night colour and chapter");
  tjr.colors.forEach(c => { pair(c.t, "colour " + c.c); pair(c.sub, "colour " + c.c); checkEx(c.ex, "colour " + c.c); });
  [...tjr.intro, tjr.keyNote, tjr.source].forEach((x, i) => pair(x, "intro " + i));
  tjr.introMatn.forEach(m => checkMatn(m, "intro"));
  if (new Set(tjr.chapters.map(c => c.id)).size !== tjr.chapters.length) fail("data/tajweed.json: duplicate chapter ids");
  for (const ch of tjr.chapters) {
    pair(ch.t, ch.id); (ch.intro || []).forEach(x => pair(x, ch.id));
    ch.s.forEach((s, i) => {
      pair(s.h, `${ch.id} §${i + 1}`); [...(s.p || []), ...(s.list || [])].forEach(x => pair(x, `${ch.id} §${i + 1}`));
      if ([...(s.c || "")].some(c => !codes.has(c))) fail(`data/tajweed.json ${ch.id} §${i + 1}: unknown colour`);
      (s.ex || []).forEach(x => checkEx(x, `${ch.id} §${i + 1}`));
    });
    ch.matn.forEach(m => checkMatn(m, ch.id));
  }
}

// Learning to read (data/qaida.json, scripts/build-qaida.js): the 28 letters in order, each with a word for every written
// shape (two for the letters that do not join the next one, four for the others), every example's glyphs following each
// other on its printed page, every text [Arabic, English].
const qa = readJson("data/qaida.json");
{
  const pair = (x, where) => { if (!Array.isArray(x) || x.length !== 2 || x.some(v => typeof v !== "string" || !v.trim())) fail(`data/qaida.json ${where}: text must be [Arabic, English]`); };
  const checkEx = (x, where) => {
    const tokens = (pagesJson.pages[x.p - 1] || []).filter(l => l.w2).flatMap(l => l.w2.split(" ")), g = x.g.flatMap(c => c.split(" "));
    if (!/^\d+:\d+$/.test(x.k) || !x.t || !tokens.some((_, i) => g.every((c, j) => tokens[i + j] === c))) fail(`data/qaida.json ${where} ${x.k}: glyphs not on page ${x.p}`);
    if (x.n) pair(x.n, `${where} ${x.k}`);
  };
  [...qa.intro, qa.source, ...Object.values(qa.forms)].forEach((x, i) => pair(x, "intro " + i));
  if (Object.keys(qa.forms).join("") !== "simf") fail("data/qaida.json: forms s, i, m, f expected");
  if (new Set(qa.lessons.map(l => l.id)).size !== qa.lessons.length) fail("data/qaida.json: duplicate lesson ids");
  const letters = qa.lessons.flatMap(l => l.letters || []);
  if (letters.map(x => x.l).join("") !== "ابتثجحخدذرزسشصضطظعغفقكلمنهوي") fail("data/qaida.json: the 28 letters in order expected");
  letters.forEach(x => {
    pair(x.n, "letter " + x.l); pair(x.sound, "letter " + x.l); if (x.muq) checkEx(x.muq, "letter " + x.l);
    if (x.forms.map(f => f.f).join("") !== ("ادذرزو".includes(x.l) ? "sf" : "simf")) fail(`data/qaida.json: letter ${x.l} lacks a written shape`);
    x.forms.forEach(f => checkEx(f.ex, "letter " + x.l));
  });
  qa.lessons.forEach(l => {
    pair(l.t, l.id); pair(l.sub, l.id); (l.intro || []).forEach(x => pair(x, l.id));
    (l.s || []).forEach((s, i) => { pair(s.h, `${l.id} §${i + 1}`); [...(s.p || []), ...(s.list || [])].forEach(x => pair(x, `${l.id} §${i + 1}`)); (s.ex || []).forEach(x => checkEx(x, `${l.id} §${i + 1}`)); });
    if (!(l.letters || []).length && !(l.s || []).some(s => (s.ex || []).length)) fail(`data/qaida.json ${l.id}: no examples`);
  });
}

// Learning Arabic (data/arabic.json + arabic/<name>.<hash>.json, scripts/build-arabic.js): the words by frequency in
// lessons, each with its transliteration, count and two places in the Quran (its recitation and its example verse); the
// coverage after each lesson; the Arabic of the examples and surahs; and in each of the eight languages a meaning for
// every word and every word of the examples and surahs (English ones as [text]).
const ax = readJson("data/arabic.json");
{
  const W = ax.words, n = Math.ceil(W.length / ax.lesson), loc = /^(\d+):(\d+):(\d+)$/;
  if (W.length !== 500 || ax.lesson !== 20 || ax.cov.length !== n) fail("data/arabic.json: 500 words in lessons of 20, with the coverage of each lesson, expected");
  if (ax.total !== 77429) fail("data/arabic.json: the Quran's 77,429 words expected");
  if (new Set(W.map(w => w[0])).size !== W.length) fail("data/arabic.json: two words share a form");
  W.forEach((w, i) => {
    if (w.length !== 5 || !/^[ء-ٰ ]+$/u.test(w[0]) || !w[1] || !(w[2] > 0) || !loc.test(w[3]) || !loc.test(w[4])) fail(`data/arabic.json word ${i + 1}: [form, transliteration, count, s:a:p, s:a:p] expected`);
    if (i && w[2] > W[i - 1][2]) fail(`data/arabic.json word ${i + 1}: not in order of frequency`);
  });
  if (ax.cov.some((c, i) => !(c > (ax.cov[i - 1] || 0) && c < 100))) fail("data/arabic.json: coverage must grow lesson by lesson");
  const SUR = [1, ...Array.from({ length: 37 }, (_, i) => 78 + i)];
  if (ax.surahs.join() !== SUR.join()) fail("data/arabic.json: al-Fatiha and surahs 78–114 expected");
  const langs = ["en", "ur", "id", "bn", "tr", "fa", "hi", "ta"];
  if (ax.langs.join() !== langs.join()) fail("data/arabic.json: the eight word-by-word languages of Quran.com expected");
  const okFile = name => { const f = ax.files[name]; if (!/^[a-z]+\.[0-9a-f]{10}\.json$/.test(f || "") || !fs.existsSync(path.join(root, "arabic", f))) { fail(`arabic: ${name} file ${f} missing — run npm run arabic`); return null; } return readJson("arabic/" + f); };
  const core = okFile("core");
  if (core) {
    for (const w of W) { const [s, a, p] = w[4].split(":").map(Number); const v = core.v[`${s}:${a}`]; if (!v || !v[p - 1]) fail(`arabic core: no example verse ${w[4]} for ${w[0]}`); }
    for (const s of SUR) if (!Array.isArray(core.s[s]) || !core.s[s].length || core.s[s].some(v => !v.length || v.some(x => !x[0] || !x[1]))) fail(`arabic core: surah ${s} incomplete`);
  }
  const mean = m => typeof m === "string" ? !!m.trim() : Array.isArray(m) && m.length === 1 && typeof m[0] === "string" && !!m[0].trim();
  for (const l of langs) {
    const M = okFile(l); if (!M || !core) continue;
    if (M.w.length !== W.length || M.w.some(ms => !ms.length || !(ms.every(x => typeof x === "string" && x.trim()) || (ms.length === 1 && Array.isArray(ms[0]) && ms[0].length && ms[0].every(x => typeof x === "string" && x.trim()))))) fail(`arabic ${l}: a meaning for every word expected`);
    for (const k of Object.keys(core.v)) if (!M.v[k] || M.v[k].length !== core.v[k].length || !M.v[k].every(mean)) fail(`arabic ${l}: verse ${k} lacks meanings`);
    for (const s of SUR) if (!M.s[s] || M.s[s].length !== core.s[s].length || M.s[s].some((v, i) => v.length !== core.s[s][i].length || !v.every(mean))) fail(`arabic ${l}: surah ${s} lacks meanings`);
  }
  for (const f of fs.readdirSync(path.join(root, "arabic"))) if (!Object.values(ax.files).includes(f)) fail(`arabic: stray file ${f}`);
}

// The matn poems (data/mutun.json + mutun/<id>.<hash>.json, scripts/build-mutun.js): every book's file exists under its
// hash, holds its count of verses in two halves, its chapters cover the verses once in order, and the chapters of
// فرش الحروف cover surahs 2–114 once. Texts are [Arabic, English].
const mx = readJson("data/mutun.json");
{
  const pair = (x, where) => { if (!Array.isArray(x) || x.length !== 2 || x.some(v => typeof v !== "string" || !v.trim())) fail(`data/mutun.json ${where}: text must be [Arabic, English]`); };
  pair(mx.source, "source");
  if (new Set(mx.books.map(b => b.id)).size !== mx.books.length || mx.books.length !== 5) fail("data/mutun.json: 5 books with distinct ids expected");
  for (const b of mx.books) {
    pair(b.title, b.id); pair(b.author, b.id); pair(b.edition, b.id);
    if (!/^[a-z]+\.[0-9a-f]{10}\.json$/.test(b.file || "") || !fs.existsSync(path.join(root, "mutun", b.file))) { fail(`mutun: ${b.id} file ${b.file} missing — run npm run mutun`); continue; }
    const v = readJson("mutun/" + b.file).v;
    if (v.length !== b.count || v.some(x => !Array.isArray(x) || x.length !== 2 || !x[0] || !x[1])) fail(`mutun: ${b.id} must hold ${b.count} verses in two halves`);
    if (!b.chapters.length || b.chapters[0].from !== 1 || b.chapters.at(-1).to !== b.count || b.chapters.some((c, i) => !c.t || c.to < c.from || (i && c.from !== b.chapters[i - 1].to + 1))) fail(`mutun: ${b.id} chapters do not cover the verses once in order`);
    const farsh = b.chapters.flatMap(c => c.s || []);
    if (farsh.length && (farsh.length !== 113 || new Set(farsh).size !== 113 || farsh.some(n => n < 2 || n > 114))) fail(`mutun: ${b.id} فرش الحروف does not cover surahs 2–114 once`);
  }
  for (const f of fs.readdirSync(path.join(root, "mutun"))) if (!mx.books.some(b => b.file === f)) fail(`mutun: stray file ${f}`);
}

// The readings page (data/qiraat.json, scripts/build-qiraat.js): ten readers with two narrators each, matn references
// inside their books, chapters of the uṣūl pointing at chapters of mutun.json, examples inside the Hafs text.
const qx = readJson("data/qiraat.json");
{
  const pair = (x, where) => { if (!Array.isArray(x) || x.length !== 2 || x.some(v => typeof v !== "string" || !v.trim())) fail(`data/qiraat.json ${where}: text must be [Arabic, English]`); };
  const book = id => mx.books.find(b => b.id === id);
  [...qx.intro, qx.sourceNote].forEach((x, i) => pair(x, "intro " + i));
  if (qx.readers.length !== 10 || qx.readers.some(r => r.nar.length !== 2)) fail("data/qiraat.json: ten readers with two narrators each expected");
  for (const r of qx.readers) {
    pair(r.n, r.id); pair(r.full, r.id); pair(r.city, r.id);
    r.nar.forEach(x => { pair(x.n, x.id); if (x.riwayah && !qi.riwayat.some(q => q.id === x.riwayah)) fail(`qiraat: ${x.id} names an unknown riwayah ${x.riwayah}`); });
    if (!Object.keys(r.ref).length) fail(`qiraat: ${r.id} has no matn reference`);
    for (const [id, [a, z]] of Object.entries(r.ref)) { const b = book(id); if (!b || !(a >= 1 && a <= z && z <= b.count)) fail(`qiraat: ${r.id} reference ${id} ${a}–${z} is outside the poem`); }
  }
  if (new Set(qx.usul.map(u => u.id)).size !== qx.usul.length) fail("data/qiraat.json: duplicate chapter ids");
  for (const u of qx.usul) {
    pair(u.t, u.id); u.p.forEach(x => pair(x, u.id));
    for (const [id, ids] of Object.entries(u.ch)) { const b = book(id); if (!b || ids.some(i => !b.chapters[i])) fail(`qiraat: ${u.id} points at a missing chapter of ${id}`); }
    for (const x of u.ex) {
      const [s, a] = x.k.split(":").map(Number);
      if (!(s >= 1 && s <= 114 && a >= 1 && a <= hafsIdx.surahs[s - 1][1]) || !x.w.length || !x.t) fail(`qiraat: ${u.id} example ${x.k} is not a verse of the Hafs text`);
      pair(x.n, `${u.id} ${x.k}`); x.riwayat.forEach(rid => { if (!qi.riwayat.some(q => q.id === rid)) fail(`qiraat: ${u.id} ${x.k} names an unknown riwayah ${rid}`); });
    }
  }
}

// Interface fonts are shipped with the app: css/fonts.css, www/fonts/ and the FONTS precache list in sw.js must agree
const fontFiles = fs.readdirSync(path.join(root, "fonts")).filter(n => n.endsWith(".woff2")).map(n => "fonts/" + n).sort();
const cssFonts = [...fs.readFileSync(path.join(root, "css/fonts.css"), "utf8").matchAll(/url\(\.\.\/(fonts\/[^)]+)\)/g)].map(m => m[1]).sort();
const swFonts = [...(/const FONTS = \[([^\]]+)\]/.exec(fs.readFileSync(path.join(root, "sw.js"), "utf8")) || [, ""])[1].matchAll(/"\.\/(fonts\/[^"]+)"/g)].map(m => m[1]).sort();
if (!fontFiles.length || String(fontFiles) !== String(cssFonts) || String(fontFiles) !== String(swFonts)) fail("fonts: www/fonts, css/fonts.css and FONTS in sw.js differ — rerun scripts/fetch-fonts.js and update sw.js");
if (/fonts\.googleapis|fonts\.gstatic/.test(fs.readFileSync(path.join(root, "index.html"), "utf8"))) fail("index.html still loads Google Fonts");

// The service worker routes the backup copy by the same address as js/mirror.js
const mirrorBase = (/export const MIRROR = "([^"]+)"/.exec(fs.readFileSync(path.join(root, "js/mirror.js"), "utf8")) || [])[1];
if (!mirrorBase || !fs.readFileSync(path.join(root, "sw.js"), "utf8").includes(`new URL("${mirrorBase}/")`)) fail("sw.js MIRROR differs from js/mirror.js");

// Radios must be HTTPS (the app is served over HTTPS)
const radios = readJson("data/radios.json");
radios.live.forEach(r => { if (!r.url.startsWith("https://")) fail("radio must be https: " + r.id); });
// The radio page and the channels page share seven groups. Subject stations and audio series each sit in one, with Arabic and English names.
const GROUPS = ["quran", "tajweed", "sunnah", "seerah", "aqeedah", "fiqh", "misc"];
const unique = (list, what) => { if (new Set(list.map(x => x.id)).size !== list.length) fail(`${what}: duplicate ids`); };
unique(radios.topics || [], "radio topics");
(radios.topics || []).forEach(r => {
  if (!r.url.startsWith("https://")) fail("radio must be https: topic " + r.id);
  if (!GROUPS.includes(r.group) || r.group === "sunnah" || r.group === "aqeedah") fail(`radio topic ${r.id}: group ${r.group} (the sunnah list holds the hadith stations; creed has no station)`);
  if (!r.name || !r.en) fail(`radio topic ${r.id}: needs name and en`);
});
const lessons = readJson("data/lessons.json"); unique(lessons.series, "audio series");
lessons.series.forEach(s => {
  if (!GROUPS.includes(s.group) || !s.ar || !s.en || !s.by || !s.byEn || !s.source || !s.sourceEn || !(s.ih > 0)) fail("audio series: incomplete " + s.id);
  if (!s.tracks.length || s.tracks.some(([u]) => !/^https:\/\/[^/]+\/.+\.mp3$/.test(u))) fail(`audio series ${s.id}: every lesson needs an https MP3`);
});
// Video series: channels known, every episode a YouTube id (in a series of IslamHouse.com, an MP4 file of the site);
// the children's series (group kids) carry the topic the kids' corner lists them under, and a series in another
// language names an interface language, whose readers alone are offered it; live channels HTTPS HLS.
const videos = readJson("data/videos.json"); unique(videos.series, "video series"); let episodes = 0;
const VIDEO_GROUPS = [...GROUPS, "kids"], KIDS_TOPICS = ["stories", "iman", "salah", "dhikr", "seerah", "manhaj", "lang"];
const uiLangs = [...new Set([...fs.readFileSync(path.join(root, "js/i18n.js"), "utf8").matchAll(/\["([a-z]{2,3})", "[^"]+"\]/g)].map(m => m[1]))];
Object.entries(videos.channels).forEach(([k, c]) => { if (!c.ar || !c.en || !(c.yt ? /^UC[\w-]{22}$/.test(c.yt) : /^https:\/\//.test(c.url || ""))) fail("video channel: incomplete " + k); });
videos.series.forEach(s => {
  const ch = videos.channels[s.ch];
  if (!VIDEO_GROUPS.includes(s.group) || !s.ar || !s.en || !s.by || !s.byEn || !ch) fail("video series: incomplete " + s.id);
  if ((s.group === "kids") !== !!s.topic || (s.topic && !KIDS_TOPICS.includes(s.topic))) fail(`video series ${s.id}: a children's series, and only one, has a topic of the kids' corner`);
  if ((s.topic === "lang") !== !!s.lang || (s.lang && (s.lang === "ar" || !uiLangs.includes(s.lang)))) fail(`video series ${s.id}: the topic «lang» goes with an interface language other than Arabic`);
  if (s.mp4 ? !(s.ih > 0) || !ch?.url : !ch?.yt) fail(`video series ${s.id}: its channel does not fit (YouTube, or the files of IslamHouse)`);
  if (!s.parts.length) fail(`video series ${s.id}: no playlists`);
  s.parts.forEach(p => {
    if ((s.mp4 ? p.list != null : !/^PL[\w-]+$/.test(p.list)) || !p.eps.length) fail(`video series ${s.id}: bad playlist ${p.list}`);
    if (s.parts.length > 1 && (!p.ar || !p.en)) fail(`video series ${s.id}: a part needs ar/en names`);
    const id = s.mp4 ? /^https:\/\/d1\.islamhouse\.com\/[\w./-]+\.mp4$/ : /^[\w-]{11}$/;
    p.eps.forEach(e => { episodes++; if (!id.test(e[0]) || typeof e[1] !== "string" || !(e[2] >= 0)) fail(`video series ${s.id}: bad episode ${JSON.stringify(e)}`); });
    if (new Set(p.eps.map(e => e[0])).size !== p.eps.length && s.group === "kids") fail(`video series ${s.id}: an episode is listed twice`);
  });
});
VIDEO_GROUPS.forEach(g => { if (!videos.series.some(s => s.group === g)) fail("video series: nothing in group " + g); });
// A live channel is an HLS stream, or (yt) the YouTube channel of a mosque's lessons, broadcast while each is given.
videos.live.forEach(c => { if (!(c.yt ? videos.channels[c.yt] : /^https:\/\/.+\.m3u8$/.test(c.url)) || !c.ar || !c.en || !c.at || !c.atEn) fail("live channel: incomplete " + c.id); });

// Google Play listing texts (store/android/listing.md) must fit Play Console's limits.
const listing = fs.readFileSync(path.join(root, "..", "store", "android", "listing.md"), "utf8");
const LIMITS = { title: 30, short: 80, full: 4000 }; let texts = 0;
for (const m of listing.matchAll(/<!-- (title|short|full)-([a-z]+) -->\r?\n([\s\S]*?)\r?\n<!-- \/\1-\2 -->/g)) {
  texts++; const n = [...m[3]].length;
  if (n > LIMITS[m[1]]) fail(`store listing ${m[1]}-${m[2]} is ${n} characters, Google Play allows ${LIMITS[m[1]]}`);
}
if (texts < 6) fail("store/android/listing.md: expected title, short and full texts in Arabic and English");

// Hadith books: pinned source, contiguous hadith ranges per book, sizes known, translations only for UI languages.
const hx = readJson("hadith/index.json"); let hadithCount = 0;
if (!/@[0-9a-f]{40}\/editions$/.test(hx.source.cdn)) fail("hadith: source must be pinned to a commit");
for (const b of hx.books) {
  hadithCount += b.count;
  if (!b.ar || !b.en || !b.count || !(b.bytes > 0) || !b.sections.length) fail("hadith: incomplete book " + b.id);
  b.sections.forEach(x => { if (!x[1] || !x[2] || !(x[3] <= x[4]) || !(x[5] > 0)) fail(`hadith: bad section ${b.id}:${x[0]}`); });
  if (b.sections.reduce((a, x) => a + x[5], 0) !== b.count) fail(`hadith: section counts do not add up for ${b.id}`);
  for (const [l, ed] of Object.entries(b.langs)) {
    if (!fs.existsSync(path.join(root, "i18n", l + ".json"))) fail(`hadith: translation for unknown UI language ${l}`);
    if (!ed.endsWith("-" + b.id) || !(b.trBytes[l] > 0)) fail(`hadith: bad translation ${b.id}:${l}`);
  }
}
// Hadith radios: HTTPS, and named after a hadith book in the index or by their own interface string.
const enStrings = readJson("i18n/en.json");
(radios.sunnah || []).forEach(r => {
  if (!r.url.startsWith("https://")) fail("radio must be https: sunnah " + r.id);
  if (!hx.books.some(b => b.id === r.id) && !enStrings["hadith.radio." + r.id]) fail(`sunnah radio ${r.id}: not a hadith book and no hadith.radio.${r.id} string`);
});

// Tafsir books: pinned source, every book has a string for its length, verse groups and moves inside the Hafs (Kufan) count.
const tx = readJson("tafsir/index.json"); const kufi = qi.riwayat.find(r => r.id === "hafs").surahs.map(x => x[1]);
if (!/@[0-9a-f]{40}\/tafsir$/.test(tx.sources.spa5k.cdn)) fail("tafsir: spa5k source must be pinned to a commit");
if (new Set(tx.books.map(b => b.id)).size !== tx.books.length) fail("tafsir: duplicate book ids");
for (const b of tx.books) {
  if (!b.ar || !b.en || !b.by || !b.byEn || !b.key || !(b.bytes > 0) || !["qe", "spa5k"].includes(b.src)) fail("tafsir: incomplete book " + b.id);
  if (!enStrings["tafsir.len." + b.len]) fail(`tafsir: ${b.id} has length "${b.len}" with no tafsir.len string`);
  const inside = (s, a) => s >= 1 && s <= 114 && a >= 1 && a <= kufi[s - 1];
  Object.entries(b.groups || {}).forEach(([s, gs]) => gs.forEach(([x, y]) => { if (!(x < y) || !inside(Number(s), x) || !inside(Number(s), y)) fail(`tafsir: ${b.id} bad group ${s}:${x}-${y}`); }));
  Object.entries(b.missing || {}).forEach(([s, as]) => as.forEach(a => { if (!inside(Number(s), a)) fail(`tafsir: ${b.id} bad missing verse ${s}:${a}`); }));
  (b.moves || []).forEach(m => { if (m.length !== 6 || !inside(m[0], m[1]) || !inside(m[4], m[5]) || !(m[2] > 0) || !["head", "tail"].includes(m[3])) fail(`tafsir: ${b.id} bad move ${m}`); });
}
// «الدعاء من الكتاب والسنة» (scripts/build-dua.js): the supplications numbered in order, each with its text and its
// source, every footnote reference with its note, and the four chapters before them.
const dua = readJson("data/dua.json");
{
  const refs = s => [...String(s).matchAll(/⟦(\d+)⟧/g)].map(m => Number(m[1]));
  if (dua.items.length !== 149 || dua.items.some((x, i) => x.n !== i + 1)) fail("data/dua.json: the supplications must be numbered 1…149 — run npm run dua");
  for (const x of dua.items) {
    if (!x.t || !x.notes.length || x.notes.some(n => !n) || !(x.pg > 0)) fail(`data/dua.json: supplication ${x.n} has no text, source or page`);
    const r = refs(x.t); if (r.length !== x.notes.length || r.some((n, i) => n !== i + 1)) fail(`data/dua.json: supplication ${x.n}: footnote marks do not match its notes`);
  }
  if (dua.chapters.length !== 4 || !dua.front?.body.length || !dua.duas?.open || !dua.duas.close || !dua.source?.url) fail("data/dua.json: chapters, front page, opening and closing lines or source missing");
  for (const box of [dua.front, ...dua.chapters]) {
    if (box !== dua.front && (!box.title || !box.body.length)) fail("data/dua.json: empty chapter");
    if ([...box.body.flatMap(x => refs(x.p)), ...(box.head || [])].some(n => !box.notes[n - 1])) fail(`data/dua.json: footnote without a note in ${box.title || "the front page"}`);
  }
  if (new RegExp("<[a-z/]|@@|[" + String.fromCodePoint(0xFD40) + "-" + String.fromCodePoint(0xFD4F) + String.fromCodePoint(0xFDFA) + "-" + String.fromCodePoint(0xFDFF) + "]", "i").test(JSON.stringify(dua))) fail("data/dua.json: HTML, an unresolved mark or an honorific ligature left in the text");
}
// The Names of Allah: 99 names in order, each in one entry, every footnote reference has its note.
const asma = readJson("asma/book.json");
if (asma.names.length !== 99 || asma.names.some((x, i) => x.n !== i + 1 || !x.name || !x.plain || !asma.groups[x.g]?.names.includes(x.n))) fail("asma: names must be 1…99, each in its entry");
for (const box of [...asma.groups, ...asma.chapters]) {
  const refs = box.body.flatMap(x => [...String(x.p || "").matchAll(/⟦(\d+)⟧/g)].map(m => Number(m[1])));
  if (refs.some(n => !box.notes[n - 1]) || (box.head || []).some(n => !box.notes[n - 1])) fail(`asma: footnote without a note in ${box.title || "names " + box.names}`);
}

// Books of the library: each book file (contents and reading pages) and each part file (the text of reading pages)
// is named after the hash of its bytes; the contents point to places that exist, and every footnote mark has its
// note. No file is left that the index does not list.
const kt = readJson("kutub/index.json");
const ktHash = text => require("crypto").createHash("sha256").update(text.replace(/\r?\n$/, "")).digest("hex").slice(0, 10);
const ktFiles = new Set(kt.books.flatMap(b => [b.file, ...(b.chunks || []).map((h, k) => `${b.id}/${k}.${h}.json`)]));
const walk = d => fs.readdirSync(path.join(root, "kutub", d)).flatMap(f => fs.statSync(path.join(root, "kutub", d, f)).isDirectory() ? walk(d ? `${d}/${f}` : f) : [d ? `${d}/${f}` : f]);
for (const f of walk("")) if (f !== "index.json" && !ktFiles.has(f)) fail("kutub: file not in the index " + f);
if (new Set(kt.books.map(b => b.id)).size !== kt.books.length) fail("kutub: duplicate book ids");
for (const b of kt.books) {
  if (!b.ar || !b.en || !b.by || !b.byEn || !(b.died >= 0) || !b.about || !b.aboutEn || !b.edition || !/^https:\/\/app\.turath\.io\/book\/\d+$/.test(b.url)) fail("kutub: incomplete book " + b.id);
  if (!kt.groups.includes(b.group) || !enStrings["kutub." + b.group] || !kt.authors[b.author] || (b.madhhab && !enStrings["kutub." + b.madhhab])) fail(`kutub: ${b.id} has a bad shelf, author or school`);
  const file = path.join(root, "kutub", b.file || "");
  if (!fs.existsSync(file) || !b.chunks?.length) { fail("kutub: missing " + b.file); continue; }
  const text = fs.readFileSync(file, "utf8");
  if (b.file !== `${b.id}.${ktHash(text)}.json`) fail(`kutub: ${b.file} does not match its text (rebuild with npm run kutub)`);
  const book = JSON.parse(text);
  const parts = b.chunks.map((h, k) => {
    const f = path.join(root, "kutub", b.id, `${k}.${h}.json`);
    if (!fs.existsSync(f)) { fail(`kutub: missing ${b.id}/${k}.${h}.json`); return {}; }
    const t = fs.readFileSync(f, "utf8"); if (ktHash(t) !== h) fail(`kutub: ${b.id}/${k}.${h}.json does not match its text`);
    return JSON.parse(t);
  });
  const textOf = i => book.sections[i]?.c != null ? parts[book.sections[i].c]?.[i] : null;
  const anchors = i => new Set((textOf(i)?.body || []).map(x => x.a).filter(Boolean));
  for (const e of book.toc) {
    const s = book.sections[e.s];
    if (!s || !e.t) { fail(`kutub: ${b.id} contents entry «${e.t}» points nowhere`); continue; }
    if ((e.a && !anchors(e.s).has(e.a)) || (e.fn && !textOf(e.s)?.notes?.[e.fn - 1]) || ((e.a || e.fn) && s.c == null)) fail(`kutub: ${b.id} contents entry «${e.t}» points to a missing place`);
  }
  if (!book.sections.some(s => s.c != null)) fail(`kutub: ${b.id} has no text`);
  book.sections.forEach((s, i) => {
    if (s.c == null) return;
    const x = textOf(i); if (!x) { fail(`kutub: ${b.id} «${s.t}» has no text in part ${s.c}`); return; }
    const refs = [...JSON.stringify([s.th || "", x.body || []]).matchAll(/⟦(\d+)⟧/g)].map(m => Number(m[1]));
    if (refs.some(n => !x.notes?.[n - 1]) || (x.notes || []).some((y, k) => !refs.includes(k + 1))) fail(`kutub: ${b.id} «${s.t}» has a footnote mark without its note, or a note without its mark`);
  });
}

// The word index of those books (scripts/build-fihris.mjs, read by js/faqih.js): made from the books as they are now,
// each file named after the hash of its bytes, the word files in sorted order (the app finds a word's file by its
// first word), no file left that the index does not list; the build and the app cut words with the same module.
{
  const fx = readJson("fihris/index.json");
  if (JSON.stringify(fx.kutub) !== JSON.stringify(kt.books.map(b => b.file))) fail("fihris: made from other books than kutub/index.json lists (rebuild with npm run fihris)");
  const fxHash = buf => require("crypto").createHash("sha256").update(buf).digest("hex").slice(0, 10);
  const listed = new Map([[fx.docs, fx.docs.split(".")[1]], ...fx.words.map(([w, h], n) => [`w/${n}.${h}.bin`, h])]);
  const files = [...fs.readdirSync(path.join(root, "fihris")).filter(f => f !== "w" && f !== "index.json"), ...fs.readdirSync(path.join(root, "fihris", "w")).map(f => "w/" + f)];
  for (const f of files) if (!listed.has(f)) fail("fihris: file not in the index " + f);
  for (const [f, h] of listed) { const p = path.join(root, "fihris", f); if (!fs.existsSync(p)) fail("fihris: missing " + f); else if (fxHash(fs.readFileSync(p)) !== h) fail(`fihris: ${f} does not match its bytes`); }
  if (fx.words.some(([w], n) => n && !(fx.words[n - 1][0] < w))) fail("fihris: word files out of order");
  if (!fs.readFileSync(path.join(root, "..", "scripts", "build-fihris.mjs"), "utf8").includes('"www", "js", "fihris-words.js"')) fail("scripts/build-fihris.mjs must import www/js/fihris-words.js");
  if (!/from "\.\/fihris-words\.js\?v=/.test(fs.readFileSync(path.join(root, "js/faqih.js"), "utf8"))) fail("js/faqih.js must import js/fihris-words.js");
  const t = spawnSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", path.join(__dirname, "fihris-test.mjs")], { encoding: "utf8" });
  if (t.status !== 0) fail("scripts/fihris-test.mjs: " + (t.stderr + t.stdout).split("\n").filter(l => l.startsWith("✗") || /Error/.test(l)).join("; "));
}

// Adhan recordings: each file is named after its id and the hash of its bytes and is an AAC (ADTS) stream, each has its
// source (a Commons file with its free licence, or an archive.org item or islamweb.net, which have none), its group in
// the voice list and an interface name, there is one for Fajr and one for the other prayers (the defaults in
// js/prayer.js), and no file is left that the index does not list. The service worker and js/prayer.js keep them in the same cache.
{
  const ax = readJson("adhan/index.json"), files = new Set(ax.voices.map(v => v.file));
  for (const f of fs.readdirSync(path.join(root, "adhan"))) if (f !== "index.json" && !files.has("adhan/" + f)) fail("adhan: file not in the index " + f);
  for (const v of ax.voices) {
    const file = path.join(root, v.file || "");
    if (!fs.existsSync(file)) { fail("adhan: missing " + v.file); continue; }
    const buf = fs.readFileSync(file), hash = require("crypto").createHash("sha256").update(buf).digest("hex").slice(0, 10);
    if (v.file !== `adhan/${v.id}.${hash}.aac` || buf.length !== v.bytes) fail(`adhan: ${v.file} does not match its bytes (rebuild with npm run adhan)`);
    if (!(buf[0] === 0xff && (buf[1] & 0xf0) === 0xf0)) fail(`adhan: ${v.file} is not an AAC (ADTS) stream`);
    const commons = !!v.license && /^https:\/\/creativecommons\.org\//.test(v.licenseUrl) && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(v.url);
    const archive = !v.license && v.by === "archive.org" && /^https:\/\/archive\.org\/details\/[\w.-]+$/.test(v.url);
    const islamweb = !v.license && v.by === "islamweb.net" && /^https:\/\/audio\.islamweb\.net\/audio\/index\.php\?page=audioinfo&audioid=\d+$/.test(v.url);
    if (!v.by || !(commons || archive || islamweb) || !(v.seconds > 60) || !(v.short > 5 && v.short < v.seconds)) fail("adhan: incomplete entry " + v.id);
    if (!enStrings["prayer.v." + v.id]) fail(`adhan: no prayer.v.${v.id} string`);
    if (!enStrings["prayer.g." + v.group]) fail(`adhan: ${v.id} has no group with a prayer.g.<group> string`);
  }
  const pj = fs.readFileSync(path.join(root, "js/prayer.js"), "utf8");
  const def = (/voice: "([\w-]+)", fajrVoice: "([\w-]+)"/.exec(pj) || []).slice(1);
  if (!ax.voices.some(v => v.id === def[0] && !v.fajr) || !ax.voices.some(v => v.id === def[1] && v.fajr)) fail("adhan: the default voices in js/prayer.js are not in adhan/index.json");
  const cacheOf = src => (/const ADHAN_CACHE = "([^"]+)"/.exec(src) || [])[1];
  if (!cacheOf(pj) || cacheOf(pj) !== cacheOf(fs.readFileSync(path.join(root, "sw.js"), "utf8"))) fail("adhan: ADHAN_CACHE differs between sw.js and js/prayer.js");
}

// The prayer alerts server (push/): it imports the app's own js/prayer-calc.js (never a copy), the app and the server
// use the same VAPID public key, sw.js reads what js/prayer.js leaves for it, and push/test.js passes (it needs
// node:sqlite, Node 22.13 or later).
{
  const pj = fs.readFileSync(path.join(root, "js/prayer.js"), "utf8"), sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const pushDir = path.join(root, "..", "push"), sched = fs.readFileSync(path.join(pushDir, "src/schedule.js"), "utf8");
  if (!sched.includes('from "../../www/js/prayer-calc.js"')) fail("push/src/schedule.js must import www/js/prayer-calc.js");
  const copies = fs.readdirSync(path.join(pushDir, "src")).filter(f => /prayer|calc/i.test(f));
  if (copies.length) fail("push/src must not hold a copy of the prayer calculation: " + copies.join(", "));
  const [, url, key] = /const PUSH = \{ url: "([^"]*)", key: "([^"]*)" \}/.exec(pj) || [];
  const tomlKey = (/^VAPID_PUBLIC_KEY = "([^"]*)"/m.exec(fs.readFileSync(path.join(pushDir, "wrangler.toml"), "utf8")) || [])[1];
  if (url === undefined || tomlKey === undefined) fail("PUSH in js/prayer.js or VAPID_PUBLIC_KEY in push/wrangler.toml not found");
  else {
    if (key !== tomlKey) fail("PUSH.key in js/prayer.js differs from VAPID_PUBLIC_KEY in push/wrangler.toml (rerun npm run keys in push/)");
    if (url && (!/^https:\/\/[\w.-]+$/.test(url) || !/^[\w-]{87}$/.test(key))) fail("PUSH in js/prayer.js: an https address without a trailing slash, and the 65-byte public key");
  }
  const info = (/const PRAYER_INFO = "([^"]+)"/.exec(sw) || [])[1];
  if (!info || !pj.includes(`put("${info}"`)) fail("sw.js PRAYER_INFO differs from the file js/prayer.js writes");
  let sqlite = true; try { require("node:sqlite"); } catch { sqlite = false; }
  if (!sqlite) console.log("⚠ push/test.js skipped: it needs node:sqlite (Node 22.13 or later)");
  else {
    const r = spawnSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", path.join(pushDir, "test.js")], { encoding: "utf8", cwd: pushDir });
    if (r.status !== 0) fail("push/test.js: " + (r.stderr + r.stdout).split("\n").filter(l => l.startsWith("✗")).join("; "));
  }
}

// The fiqh research server (faqih/): it checks quotations with the same normalisation the index was cut with
// (scripts/faqih-chunk.mjs, imported, never copied), the app names the server the way check-sources.js reads it,
// and the tests of the passages (scripts/faqih-test.mjs) and of the server (faqih/test.js, needs node:sqlite) pass.
{
  const faqihDir = path.join(root, "..", "faqih");
  for (const f of ["src/verify.js", "src/prompt.js"]) if (!fs.readFileSync(path.join(faqihDir, f), "utf8").includes('from "../../scripts/faqih-chunk.mjs"')) fail(`faqih/${f} must import scripts/faqih-chunk.mjs`);
  const copies = fs.readdirSync(path.join(faqihDir, "src")).filter(f => /chunk|normali/i.test(f));
  if (copies.length) fail("faqih/src must not hold a copy of the passage code: " + copies.join(", "));
  const url = (/const FAQIH = \{ url: "([^"]*)" \}/.exec(fs.readFileSync(path.join(root, "js/faqih.js"), "utf8")) || [])[1];
  if (url === undefined) fail("FAQIH in js/faqih.js not found");
  else if (url && !/^https:\/\/[\w.-]+$/.test(url)) fail("FAQIH.url in js/faqih.js: an https address without a trailing slash");
  const t1 = spawnSync(process.execPath, [path.join(__dirname, "faqih-test.mjs")], { encoding: "utf8" });
  if (t1.status !== 0) fail("scripts/faqih-test.mjs: " + (t1.stderr + t1.stdout).split("\n").filter(l => l.startsWith("✗")).join("; "));
  let sqlite = true; try { require("node:sqlite"); } catch { sqlite = false; }
  if (!sqlite) console.log("⚠ faqih/test.js skipped: it needs node:sqlite (Node 22.13 or later)");
  else {
    const r = spawnSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", path.join(faqihDir, "test.js")], { encoding: "utf8", cwd: faqihDir });
    if (r.status !== 0) fail("faqih/test.js: " + (r.stderr + r.stdout).split("\n").filter(l => l.startsWith("✗")).join("; "));
  }
}

// The kids' corner and A Muslim's day (data/guide.json and guide/<lang>.json, scripts/build-guide.js): every text the
// structure names is there in Arabic and English; every interface language has the same texts, with the same
// {placeholders}, the same number of list lines, and the Arabic words quoted in «» kept as they are; the evidence
// points at verses that exist, hadith sections of the hadith index and adhkar of the adhkar data.
{
  const g = readJson("data/guide.json"), gen = readJson("guide/en.json"), gar = readJson("guide/ar.json");
  const want = new Set(Object.keys(gen).filter(k => /^(ui|menu)\./.test(k)));
  const ev = (list, where) => (list || []).forEach(([kind, x]) => {
    if (kind === "q") { const v = g.verses[x]; if (!v || v.text.length !== v.to - v.from + 1 || v.text.some(a => !/[ء-ي]/.test(a))) fail("data/guide.json " + where + ": verse " + x); }
    else if (kind === "h") { const h = g.hadith[x], b = h && hx.books.find(k => k.id === h[0]); if (!b || !b.sections.some(sec => sec[0] === h[2]) || !g.hbooks[h[0]]) fail("data/guide.json " + where + ": hadith " + x); }
    else if (kind === "d") { if (!db.categories.some(c => c.items.some(i => i.id === x))) fail("data/guide.json " + where + ": dhikr " + x); }
    else fail("data/guide.json " + where + ": evidence " + kind);
  });
  const links = (list, where) => (list || []).forEach(([href, key]) => { if (!/^#\//.test(href) || (key.startsWith("@") ? !(key.slice(1) in gen) : !(key in readJson("i18n/en.json")))) fail("data/guide.json " + where + ": link " + href + " " + key); });
  for (const u of g.kids) {
    want.add("k." + u.id + ".t").add("k." + u.id + ".s");
    for (const c of u.cards) { const k = "k." + u.id + "." + c.id; want.add(k + ".q").add(k + ".a"); if (c.l) want.add(k + ".l"); ev(c.ev, k); links(c.links, k); }
    for (let i = 1; i <= u.quiz; i++) { const z = "k." + u.id + ".z" + i; want.add(z + ".q").add(z + ".0").add(z + ".1").add(z + ".2"); }
    if (!u.cards.length || u.quiz < 1) fail("data/guide.json: unit " + u.id + " needs cards and a quiz");
  }
  // The stories of the prophets: their evidence is verses alone; the video series named under a story, and those of
  // the «watch» page, are children's series of data/videos.json.
  if (g.kids.some(u => ["qasas", "watch", "games"].includes(u.id))) fail("data/guide.json: a unit takes the address of the stories, the watch page or the games");
  if (new Set(g.stories.map(s => s.id)).size !== g.stories.length || !g.stories.length) fail("data/guide.json: stories need ids of their own");
  for (const s of g.stories) {
    const k = "s." + s.id; want.add(k + ".t").add(k + ".s").add(k + ".l");
    for (const x of s.parts) { want.add(k + "." + x.id + ".h").add(k + "." + x.id + ".p"); ev(x.ev, k + "." + x.id); if (!(x.ev || []).length || x.ev.some(e => e[0] !== "q")) fail("data/guide.json " + k + "." + x.id + ": a part of a story needs verses, and verses only"); }
    for (let i = 1; i <= s.quiz; i++) { const z = k + ".z" + i; want.add(z + ".q").add(z + ".0").add(z + ".1").add(z + ".2"); }
    if (!s.parts.length || s.quiz < 1) fail("data/guide.json: story " + s.id + " needs parts and a quiz");
    for (const id of s.watch || []) if (videos.series.find(v => v.id === id)?.group !== "kids") fail("data/guide.json " + k + ": no children's video series " + id);
  }
  for (const tp of g.watch.topics) {
    if (!(("ui.topic" + tp[0].toUpperCase() + tp.slice(1)) in gen)) fail("data/guide.json watch: no name for the topic " + tp);
    if (!videos.series.some(v => v.group === "kids" && v.topic === tp)) fail("data/guide.json watch: no video series in the topic " + tp);
  }
  for (const v of videos.series) if (v.group === "kids" && v.topic !== "lang" && !g.watch.topics.includes(v.topic)) fail("data/guide.json watch: the series " + v.id + " is in no topic of the page");
  for (const id of g.watch.family) if (!videos.series.some(v => v.id === id)) fail("data/guide.json watch: no video series " + id);
  // The learning games ask about what the lessons hold: lists of the lessons, stories in their order, short surahs
  // copied whole.
  {
    const gm = g.games, at = id => g.stories.findIndex(s => s.id === id);
    for (const o of gm.order) {
      if (!(("ui.set" + o.id[0].toUpperCase() + o.id.slice(1)) in gen)) fail("data/guide.json games: no name for the set " + o.id);
      if (o.list ? !(want.has(o.list) && gen[o.list].split("\n").length >= 3) : !(o.stories.length >= o.pick && o.pick >= 3)) fail("data/guide.json games: nothing to put in order in the set " + o.id);
      if (o.stories && o.stories.map(at).some((x, i, a) => x < 0 || (i && x <= a[i - 1]))) fail("data/guide.json games: the stories of the set " + o.id + " are out of order");
    }
    if (!(gm.pairs >= 3 && gm.pairs <= g.stories.length) || !(gm.questions >= 3) || !(gm.lives >= 1) || gm.letters.length < gm.rounds || gm.letters.some(x => !/^[ء-ي]{3,}$/.test(x))) fail("data/guide.json games: the sizes of the rounds do not fit");
    for (const [s, n] of gm.surahs) { const v = g.verses[s + ":1-" + n]; if (!(n >= 3) || !v || v.s !== s || v.from !== 1 || v.text.length !== n || v.text.some(a => !/[ء-ي]/.test(a))) fail("data/guide.json games: surah " + s + " is not whole"); }
  }
  for (const st of g.steps) {
    want.add("m." + st.id + ".t").add("m." + st.id + ".s").add("m." + st.id + ".todo"); links(st.links, "m." + st.id);
    for (const x of st.secs) { const k = "m." + st.id + "." + x.id; want.add(k + ".h"); if (x.p) want.add(k + ".p"); if (x.l) want.add(k + ".l"); ev(x.ev, k); links(x.links, k); }
  }
  for (const p of g.day) { want.add("d." + p.id + ".t"); for (const i of p.items) { want.add("d." + p.id + "." + i.id + ".t"); if (i.x) want.add("d." + p.id + "." + i.id + ".x"); if (![1, 2, 3].includes(i.lv)) fail("data/guide.json: level of " + i.id); } }
  if (!g.day.some(p => p.items.some(i => i.lv === 1))) fail("data/guide.json: the day needs essentials (level 1)");
  for (const part of ["kids", "muslim"]) for (const [l, list] of Object.entries(g.books[part] || {})) for (const b of list) if (!b.t || !/^https:\/\/d1\.islamhouse\.com\/.+\.pdf$/i.test(b.url)) fail("data/guide.json: book " + part + " " + l);
  const holes = x => [...String(x).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(",");
  const quoted = x => [...String(x).matchAll(/«([^»]*[ء-ي][^»]*)»/g)].map(m => m[1]);
  const glangs = [...new Set([...fs.readFileSync(path.join(root, "js/i18n.js"), "utf8").matchAll(/\["([a-z]{2,3})", "[^"]+"\]/g)].map(m => m[1]))];
  for (const l of glangs) {
    if (!fs.existsSync(path.join(root, "guide", l + ".json"))) { fail("missing guide/" + l + ".json"); continue; }
    const d = l === "en" ? gen : l === "ar" ? gar : readJson("guide/" + l + ".json"), errs = [];
    for (const k of want) {
      const v = d[k], e = gen[k];
      if (typeof v !== "string" || !v.trim()) { errs.push("missing " + k); continue; }
      if (holes(v) !== holes(e)) errs.push(k + ": placeholders");
      if (/\.l$/.test(k) && v.split("\n").length !== e.split("\n").length) errs.push(k + ": " + v.split("\n").length + " lines, " + e.split("\n").length + " expected");
      if (l !== "ar") for (const q of quoted(e)) if (!v.includes(q)) errs.push(k + ": the Arabic «" + q.slice(0, 25) + "» is not kept");
    }
    for (const k of Object.keys(d)) if (!want.has(k)) errs.push("unknown " + k);
    if (errs.length) fail("guide/" + l + ".json: " + errs.length + " problem(s): " + errs.slice(0, 6).join("; "));
  }
  if (glangs.some(l => !g.langs.includes(l))) fail("data/guide.json langs: rerun npm run guide after adding a language file");
}

// «بشريات مواسم الخير» (data/mawasim.json, scripts/build-mawasim.js): the passages of «لطائف المعارف» and the hadith of
// «رياض الصالحين» are there with their page or number, narrator and source; each hadith's place in the hadith reader
// is a section of the hadith index; the verses are whole; the adhkar the seasons show are in the adhkar data; every
// season the page knows (js/mawasim.js) has its texts and its name and note among the interface strings.
{
  const mw = readJson("data/mawasim.json"), en = readJson("i18n/en.json"), where = "data/mawasim.json — run npm run mawasim";
  const arabic = x => typeof x === "string" && /[ء-ي]/.test(x) && !/[<>]|&[a-z]+;|\(\^/.test(x);
  const place = h => { const b = h && hx.books.find(k => k.id === h[0]); return !!b && Number.isInteger(h[1]) && b.sections.some(sec => sec[0] === h[2]) && !!mw.hbooks[h[0]]; };
  const hadith = (v, what) => { if (!v || !arabic(v.t) || !Number.isInteger(v.n) || !/^عن /.test(v.by || "") || !/^(متفق|رواه)/.test(String(v.src).replace(/[ً-ْ]/g, "")) || !place(v.h)) { fail(`${where}: hadith ${what}`); return false; } return true; };
  for (const k of ["bushra", "salaf", "dua", "weak", "weakDua", "nima"]) { const q = mw.quotes?.[k]; if (!q || !arabic(q.t) || !q.p?.length || q.p.some(p => !Number.isInteger(p))) fail(`${where}: passage ${k}`); }
  if (!place(mw.quotes?.bushra?.h)) fail(`${where}: the hadith of the glad tidings has no place in the hadith books`);
  if (!mw.quotes?.weak?.t.includes(mw.quotes.weakDua.t) || !/ضعف/.test(mw.quotes.weak.t)) fail(`${where}: the weak narration must come with the judgement on its chain`);
  for (const v of mw.virtues || []) if (hadith(v, v?.id) && !en["ramadan.v." + v.id]) fail(`i18n: no heading ramadan.v.${v.id} — run npm run i18n`);
  hadith(mw.qadrDua, "qadrDua");
  if ((mw.virtues || []).length < 8) fail(`${where}: virtues missing`);
  for (const [ref, v] of Object.entries(mw.verses || {})) if (v.text.length !== v.to - v.from + 1 || v.text.some(x => !arabic(x))) fail(`${where}: verse ${ref}`);
  // The seasons of js/mawasim.js: each has texts here (hadith, verses or adhkar) and a name and a note to show.
  const ids = [...fs.readFileSync(path.join(root, "js/mawasim.js"), "utf8").matchAll(/\{ id: "([A-Za-z]+)", (?:m|d|wd): /g)].map(m => m[1]);
  if (ids.length < 10) fail("js/mawasim.js: the list of seasons was not read");
  const named = { ramadan: ["ramadan.title", "hijri.ev.ramadanNote"], shaban: ["mawasim.shabanNote"], monThu: ["hijri.monThu", "hijri.monThuNote"], friday: ["prayer.jumua", "hijri.fridayNote"] };
  for (const id of ids) {
    const x = mw.seasons?.[id];
    if (!x || !((x.h || []).length + (x.q || []).length + (x.d || []).length)) { fail(`${where}: no texts for the season ${id}`); continue; }
    (x.h || []).forEach(v => hadith(v, id + " " + v?.n));
    for (const ref of x.q || []) if (!mw.verses[ref]) fail(`${where}: ${id}: verse ${ref}`);
    for (const d of x.d || []) if (!db.categories.some(c => c.items.some(i => i.id === d))) fail(`${where}: ${id}: dhikr ${d}`);
    for (const c of x.c || []) if (!db.categories.some(k => k.id === c)) fail(`${where}: ${id}: chapter ${c}`);
    for (const k of named[id] || ["hijri.ev." + id, "hijri.ev." + id + "Note"]) if (!en[k]) fail(`i18n: the season ${id} needs the string ${k}`);
  }
  for (const id of Object.keys(mw.seasons || {})) if (!ids.includes(id)) fail(`${where}: ${id} is not a season of js/mawasim.js`);
  if (!mw.seasons?.ramadan?.d?.length || !mw.seasons.ramadan.q?.length) fail(`${where}: Ramadan needs its verses and the supplication on sighting the crescent`);
  // «دراسة جدوى رمضان» and the day's reckoning (js/jadwa.js) take their evidence from the same file (jadwa): every
  // passage, hadith, verse, dhikr and chapter the two pages name is there, each passage has its gist for readers of
  // other languages, each chapter of fasting in the library still opens at its heading, and every interface string
  // the pages ask for exists.
  const jd = mw.jadwa || {}, jsrc = fs.readFileSync(path.join(root, "js/jadwa.js"), "utf8");
  const used = re => [...new Set([...jsrc.matchAll(re)].map(m => m[1]))];
  for (const [k, q] of Object.entries(jd.quotes || {})) {
    if (!arabic(q.t) || !q.p?.length || q.p.some(p => !Number.isInteger(p))) fail(`${where}: jadwa: passage ${k}`);
    if (!en["jadwa.n." + k] && !en["hisab.n." + k]) fail(`i18n: the passage ${k} of the study needs its gist (jadwa.n.${k})`);
  }
  for (const [k, v] of Object.entries(jd.h || {})) hadith(v, "jadwa " + k);
  const shown = { quotes: used(/\bQT\("(\w+)"\)/g), h: used(/\bH\("(\w+)"\)/g), virtues: used(/\bV\("(\w+)"\)/g) };
  if (shown.quotes.length < 10 || shown.h.length < 10 || shown.virtues.length < 6) fail("js/jadwa.js: the evidence it shows was not read");
  for (const k of shown.quotes) if (!jd.quotes?.[k]) fail(`${where}: jadwa: js/jadwa.js shows the passage ${k}`);
  for (const k of shown.h) if (!jd.h?.[k]) fail(`${where}: jadwa: js/jadwa.js shows the hadith ${k}`);
  for (const k of shown.virtues) if (!(mw.virtues || []).some(v => v.id === k)) fail(`${where}: jadwa: js/jadwa.js shows the virtue ${k}`);
  for (const ref of [...(jd.q || []), ...used(/versesHtml\(\["([\d:-]+)"\]\)/g)]) if (!mw.verses?.[ref]) fail(`${where}: jadwa: verse ${ref}`);
  for (const d of jd.d || []) if (!db.categories.some(c => c.items.some(i => i.id === d))) fail(`${where}: jadwa: dhikr ${d}`);
  for (const c of [...(jd.c || []), ...used(/\bchapter\((\d+)\)/g).map(Number)]) if (!db.categories.some(k => k.id === c)) fail(`${where}: jadwa: chapter ${c}`);
  const bare = s => String(s).replace(/^[٠-٩]+ - /, "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/\s+/g, " ").trim(); // a heading without its number and marks
  for (const [id, s, ar, , heading] of jd.books || []) {
    const b = kt.books.find(x => x.id === id), sec = b && fs.existsSync(path.join(root, "kutub", b.file)) ? readJson("kutub/" + b.file).sections?.[s] : null;
    if (!b || b.ar !== ar || !sec || bare(sec.t) !== bare(heading)) fail(`${where}: jadwa: «${heading}» is no longer section ${s} of ${id}`);
  }
  if ((jd.books || []).length < 4) fail(`${where}: jadwa: the chapters of fasting in the library are missing`);
  const listOf = name => { const x = new RegExp("const " + name + " = \\[([^;]+)\\];").exec(jsrc)?.[1] || ""; return [...x.matchAll(x.includes("id:") ? /id: "(\w+)"/g : /"(\w+)"/g)].map(m => m[1]); };
  const asked = [...used(/\b[tT]\("([A-Za-z]+(?:\.[A-Za-z]+)+)"[,)]/g), ...used(/"((?:jadwa|hisab)\.[A-Za-z.]*[A-Za-z])"(?!\s*\+)/g), ...listOf("SECTIONS").flatMap(x => ["jadwa.s." + x, "jadwa.i." + x]), ...listOf("PREP").flatMap(x => ["jadwa.p." + x, "jadwa.p." + x + "Hint"]),
    ...listOf("DEEDS").map(x => "hisab.d." + x), ...listOf("PRAYERS").map(x => "prayer." + x), ...["high", "mid", "low", "none"].map(x => "hisab.ready." + x),
    ...[...jsrc.matchAll(/\["(\w+)", "(\w+)", (?:hadith|mw\.versesHtml)\(/g)].flatMap(m => ["jadwa.r." + m[1], "jadwa.g." + m[2]])];
  if (asked.length < 120 || listOf("PREP").length < 6 || listOf("DEEDS").length < 8) fail("js/jadwa.js: the interface strings it asks for were not read");
  for (const k of new Set(asked)) if (!en[k]) fail(`i18n: js/jadwa.js asks for the string ${k} — run npm run i18n`);
}

// «رسائل إلى الشباب» (data/shabab.json, scripts/build-shabab.js): every message has its name and note among the
// interface strings and its evidence here; each hadith has its narrator and a place in the hadith reader, and one of
// the Sunan carries al-Albani's grading; the verses are whole; each of the scholars' passages is still in the book of
// the library it names, at the reading page and paragraph it opens at; the treatises listed are those of the
// library's shelf.
{
  const sh = readJson("data/shabab.json"), en = readJson("i18n/en.json"), where = "data/shabab.json — run npm run shabab";
  const arabic = x => typeof x === "string" && /[ء-ي]/.test(x) && !/[<>]|&[a-z]+;|[⟦⟧]/.test(x);
  const bare = s => String(s).replace(/[^ء-ي]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي");
  // The honorific ligatures of the books are written out in the passages (as scripts/build-shabab.js does).
  const LIG = [[0xFD40, "رحمه الله"], [0xFD41, "رضي الله عنه"], [0xFD42, "رضي الله عنها"], [0xFD43, "رضي الله عنهم"], [0xFD44, "رضي الله عنهما"], [0xFD47, "عليه السلام"], [0xFD4A, "عليه الصلاة والسلام"], [0xFDFA, "صلى الله عليه وسلم"], [0xFDFE, "سبحانه وتعالى"], [0xFDFF, "عز وجل"]];
  const words = t => LIG.reduce((x, [c, w]) => x.split(String.fromCodePoint(c)).join(w), t);
  const pages = {};
  const paragraph = x => {
    const b = kt.books.find(k => k.id === x.k); if (!b) return null;
    const p = (pages[x.k] ||= { head: readJson("kutub/" + b.file), parts: {} }), s = p.head.sections[x.s]; if (!s || s.c == null) return null;
    const part = (p.parts[s.c] ||= readJson(`kutub/${b.id}/${s.c}.${b.chunks[s.c]}.json`));
    return part[x.s]?.body?.[x.p]?.p ?? null;
  };
  // The passage starts in the paragraph it opens at: its first words (up to the first line break) are there.
  const passage = (x, what) => {
    const text = x && arabic(x.t) ? paragraph(x) : null;
    if (text == null || !bare(words(text)).includes(bare(x.t.split("\n")[0]).slice(0, 40)) || !sh.books[x.k]) fail(`${where}: passage ${what}`);
  };
  passage(sh.lead, "lead");
  if ((sh.themes || []).length < 9) fail(`${where}: messages missing`);
  for (const th of sh.themes || []) {
    for (const k of ["shabab.t." + th.id, "shabab.n." + th.id]) if (!en[k]) fail(`i18n: the message ${th.id} needs the string ${k} — run npm run i18n`);
    if (!th.icon || !(th.h.length + th.q.length) || !th.x.length || !th.r.length) fail(`${where}: ${th.id} lacks its evidence or its books`);
    for (const ref of th.q) { const v = sh.verses[ref]; if (!v || v.text.length !== v.to - v.from + 1 || v.text.some(x => !arabic(x))) fail(`${where}: ${th.id}: verse ${ref}`); }
    th.h.forEach((h, i) => {
      const b = h && hx.books.find(k => k.id === h.ref?.[0]), sahih = ["bukhari", "muslim"].includes(h?.ref?.[0]);
      if (!b || !arabic(h.t) || !/^عن /.test(h.by || "") || !Number.isInteger(h.ref[1]) || !b.sections.some(sec => sec[0] === h.ref[2]) || !sh.hbooks[h.ref[0]]) fail(`${where}: ${th.id}: hadith ${i + 1}`);
      else if (sahih ? h.g : !["sahih", "hasan"].includes(h.g)) fail(`${where}: ${th.id}: hadith ${i + 1} of ${h.ref[0]} needs its grading (and one of the two Sahihs none)`);
      if (h?.g && !en["shabab." + h.g]) fail(`i18n: no string shabab.${h.g}`);
    });
    th.x.forEach((x, i) => passage(x, `${th.id} ${i + 1}`));
    for (const id of th.r) if (!sh.books[id] || !kt.books.some(b => b.id === id)) fail(`${where}: ${th.id}: no book ${id}`);
  }
  const shelved = (sh.shelf || []).flatMap(([g, list]) => { if (!en["shabab.g." + g]) fail(`i18n: no string shabab.g.${g}`); return list; });
  for (const id of shelved) if (kt.books.find(b => b.id === id)?.group !== "shabab" || !sh.books[id]) fail(`${where}: ${id} is not a book of the library's shelf`);
  for (const b of kt.books) {
    if (b.group === "shabab" && !shelved.includes(b.id)) fail(`${where}: the library's ${b.id} is not listed`);
    const x = sh.books[b.id]; if (x && (x[0] !== b.ar || x[1] !== b.en || x[2] !== b.by || x[3] !== b.byEn)) fail(`${where}: ${b.id} is named otherwise in the library`);
  }
}

// Interface languages: every language listed in js/i18n.js has a strings file that passes check-i18n.js
// LANGS entries look like ["fr", "Français"]; other arrays in the file do not end right after the second string.
const langs = [...new Set([...fs.readFileSync(path.join(root, "js/i18n.js"), "utf8").matchAll(/\["([a-z]{2,3})", "[^"]+"\]/g)].map(m => m[1]))];
for (const l of langs) if (!fs.existsSync(path.join(root, "i18n", l + ".json"))) fail("missing i18n/" + l + ".json");
const i18nCheck = spawnSync(process.execPath, [path.join(__dirname, "check-i18n.js")], { encoding: "utf8" });
if (i18nCheck.status !== 0) fail("i18n: " + i18nCheck.stdout.split("\n").filter(l => l.startsWith("✗")).join("; "));

// JS syntax (Node detects ES module syntax automatically)
for (const f of ["js/app.js", "js/prayer.js", "js/prayer-calc.js", "../scripts/build-adhan.js", "../scripts/check-prayer.js", "js/quran.js", "js/hadith.js", "js/tafsir.js", "js/asma.js", "js/dua.js", "../scripts/build-dua.js", "js/kutub.js", "js/videos.js", "js/tajweed.js", "js/clip.js", "js/glyphs.js", "js/qaida.js", "js/arabic.js", "js/guide.js", "../scripts/build-guide.js", "../scripts/guide-source.js", "../scripts/guide-stories.js", "../scripts/guide-games.js", "js/games.js", "js/mawasim.js", "js/jadwa.js", "../scripts/build-mawasim.js", "js/shabab.js", "../scripts/build-shabab.js", "js/mutun.js", "js/qiraat.js", "js/qdiff.js", "js/hifz.js", "js/tasmee.js", "../scripts/check-tasmee.mjs", "../scripts/build-tajweed.js", "../scripts/tajweed-source.js", "../scripts/lib/glyphs.js", "../scripts/build-qaida.js", "../scripts/qaida-source.js", "../scripts/build-mutun.js", "../scripts/build-qiraat.js", "../scripts/qiraat-source.js", "../scripts/check-qiraat.mjs", "../scripts/build-series.js", "../scripts/build-tafsir-index.js", "../scripts/build-asma.js", "../scripts/build-kutub.js", "js/i18n.js", "js/offline.js", "js/mirror.js", "sw.js", "../scripts/build-hadith-index.js", "../scripts/build-mushaf-pages.js", "../scripts/build-mushaf-ayat.js", "../scripts/build-mushaf-colors.js", "../scripts/serve.js", "../scripts/build-quran.js", "../scripts/check-radios.js", "../scripts/check-i18n.js", "../scripts/build-hisn-en.js", "../scripts/i18n-source.js", "../scripts/measure-audio.js", "../scripts/fetch-fonts.js", "../scripts/check-sources.js", "../scripts/build-mirror.js", "../scripts/build-site.js", "../scripts/make-og.js", "../scripts/headless.js", "../scripts/make-store.js",
  "../push/src/index.js", "../push/src/webpush.js", "../push/src/schedule.js", "../push/keys.js", "../push/test.js",
  "js/faqih.js", "js/fihris-words.js", "../scripts/build-fihris.mjs", "../scripts/fihris-test.mjs", "../scripts/faqih-chunk.mjs", "../scripts/faqih-test.mjs", "../scripts/build-faqih.mjs", "../faqih/src/index.js", "../faqih/src/prompt.js", "../faqih/src/verify.js", "../faqih/src/llm.js", "../faqih/test.js"]) {
  const r = spawnSync(process.execPath, ["--check", path.join(root, f)], { encoding: "utf8" });
  if (r.status !== 0) fail(`${f}: ${(r.stderr || "").split("\n").slice(0, 5).join(" ")}`);
}

console.log(ok
  ? `✓ all checks passed (${db.categories.length} adhkar chapters, ${langs.length} UI languages, ${qi.riwayat.length} riwayat / ${ayat} ayat, ${hx.books.length} hadith books / ${hadithCount} hadith, ${tx.books.length} tafsir books, ${asma.names.length} names of Allah, ${dua.items.length} supplications of the dua book, ${tjr.chapters.length} Tajweed chapters / ${tjr.chapters.reduce((n, c) => n + c.s.reduce((m, s) => m + (s.ex || []).length, 0), 0)} examples, ${qa.lessons.length} reading lessons, ${kt.books.length} creed and fiqh books, ${readJson("adhan/index.json").voices.length} adhan recordings, ${radios.live.length} live radios, ${(radios.sunnah || []).length} hadith radios, ${(radios.topics || []).length} subject radios, ${lessons.series.length} audio series, ${videos.series.length} video series / ${episodes} episodes, ${videos.live.length} live channels)`
  : "checks failed");
process.exit(ok ? 0 : 1);
