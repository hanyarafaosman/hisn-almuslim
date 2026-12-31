// Builds the data of the Shamarly print (مصحف الشمرلي, Cairo, Hafs, 15 lines): where each page starts and where every
// verse stands on it. The pages themselves are pictures (black ink on a transparent ground) made by Quran for Android
// (files.quran.app) and are not copied into the app: it reads them from a pinned commit of a public repository that
// holds the same files byte for byte, because files.quran.app sends no CORS header. The script checks that they are the same.
// Page numbers are those printed in the book: al-Fatihah is page 2 and the last page is 522 (picture n is page n + 1).
// Output: www/mushaf/shamarly.json (pages, small) and www/mushaf/shamarlyayat.json (verses; kept for good by QURAN_CACHE,
// so a rebuild that changes them needs new file names).   Usage: node scripts/build-mushaf-shamarly.js   (about 240 MB)
const fs = require("fs"), path = require("path"), os = require("os"), zlib = require("zlib"), crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..");
const SRC = "https://files.quran.app/hafs/shemerly";
const PAGE = "https://cdn.jsdelivr.net/gh/hifdziapp/mushaf@c69ca1078a5237bcec6f366f84049075f7062eca/shemerly/width_1200/page{n}.png";
const COUNT = 521, FIRST = 2;

async function get(url) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status); return Buffer.from(await r.arrayBuffer()); }
    catch (e) { if (i === 3) throw new Error(`${url}: ${e.message}`); await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
  }
}
// The files of a zip archive, read from its central directory: [name, () => content].
function unzip(b) {
  let end = b.length - 22; while (b.readUInt32LE(end) !== 0x06054b50) end--;
  let p = b.readUInt32LE(end + 16); const out = [];
  for (let i = b.readUInt16LE(end + 10); i--;) {
    const method = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), at = b.readUInt32LE(p + 42);
    out.push([b.toString("utf8", p + 46, p + 46 + nl), () => { const s = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28); const d = b.subarray(s, s + size); return method ? zlib.inflateRawSync(d) : d; }]);
    p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return out;
}
const sha = b => crypto.createHash("sha256").update(b).digest("hex");

(async () => {
  const [dbZip, picZip] = await Promise.all([get(`${SRC}/databases/ayahinfo/ayahinfo_1200.zip`), get(`${SRC}/zips/images_1200.zip`)]);
  const pics = new Map(unzip(picZip).map(([n, f]) => [/page(\d{3})\.png$/.exec(n)?.[1], f]).filter(x => x[0]));
  if (pics.size !== COUNT) throw new Error(`${pics.size} pictures, expected ${COUNT}`);
  const size = []; let bytes = 0; const q = [...pics];
  await Promise.all(Array.from({ length: 16 }, async () => { while (q.length) {
    const [n, f] = q.shift(); const a = f(), b = await get(PAGE.replace("{n}", n));
    if (sha(a) !== sha(b)) throw new Error(`page${n}.png differs from files.quran.app`);
    size[+n] = [a.readUInt32BE(16), a.readUInt32BE(20)]; bytes += a.length;
  } }));

  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "shamarly-")), "a.db");
  fs.writeFileSync(tmp, unzip(dbZip).find(([n]) => n.endsWith(".db"))[1]());
  const db = new DatabaseSync(tmp, { readOnly: true });
  const rows = db.prepare("SELECT page_number p, line_number l, sura_number s, ayah_number a, min_x x0, max_x x1, min_y y0, max_y y1 FROM glyphs").all().map(r => ({ ...r }));
  db.close(); fs.rmSync(path.dirname(tmp), { recursive: true });

  // One slip in the source, corrected from the picture of page 497 (al-Mursalat): the end of line 2 is verse 39, not 38,
  // and line 3 holds verses 40 and 41 only.
  const line = l => rows.filter(r => r.p === 497 && r.l === l);
  const [l2, l3] = [line(2), line(3)];
  if (l2.length !== 1 || l2[0].a !== 38 || l3.map(r => r.a).sort().join() !== "39,40,41,42") throw new Error("page 497: the source has changed, check the correction of 77:38-41");
  rows.push({ ...l2[0], a: 39, x1: 559 }); l2[0].x0 = 559;
  rows.splice(rows.indexOf(l3.find(r => r.a === 39)), 1); Object.assign(l3.find(r => r.a === 40), { x0: 737, x1: 1171 });

  // Every verse once, in order, its parts side by side on each line and inside the picture.
  rows.sort((a, b) => a.p - b.p || a.l - b.l || b.x1 - a.x1);
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, "www/quran/index.json"), "utf8")).riwayat.find(r => r.id === "hafs");
  const pages = Array.from({ length: COUNT }, (_, i) => ({ w: size[i + 1][0], h: size[i + 1][1], v: [] })); const starts = Array(COUNT).fill(null);
  let last = [1, 0], total = 0, prev = null;
  for (const r of rows) {
    if (prev && prev.p === r.p && prev.l === r.l && Math.abs(prev.x0 - r.x1) > 2) throw new Error(`page ${r.p} line ${r.l}: gap or overlap before ${r.s}:${r.a} (${prev.x0}, ${r.x1})`);
    prev = r;
    const pg = pages[r.p - 1]; let v = pg.v.at(-1);
    const fresh = r.s !== last[0] || r.a !== last[1];
    if (fresh) {
      if (!(r.s === last[0] && r.a === last[1] + 1) && !(r.s === last[0] + 1 && r.a === 1 && last[1] === meta.surahs[last[0] - 1][1])) throw new Error(`page ${r.p}: ${r.s}:${r.a} follows ${last.join(":")}`);
      last = [r.s, r.a]; total++; starts[r.p - 1] ||= [r.s, r.a];
    }
    if (fresh || !v) pg.v.push(v = [r.s, r.a]);
    const x0 = Math.max(0, r.x0), x1 = Math.min(pg.w, r.x1);
    if (!(x1 > x0 && r.y1 > r.y0 && r.y0 >= 0 && r.y1 <= pg.h)) throw new Error(`page ${r.p}: bad box of ${r.s}:${r.a}`);
    v.push(x0, x1, r.y0, r.y1);
  }
  if (total !== meta.ayat || last.join() !== "114,6") throw new Error(`${total} verses, last ${last.join(":")}`);
  if (starts.includes(null)) throw new Error("a page on which no verse starts"); // the app relies on it (pageOf in quran.js)

  const built = new Date().toISOString().slice(0, 10), source = "Shamarly print (Cairo), pages and verse boxes made by Quran for Android (files.quran.app/hafs/shemerly)";
  const write = (f, j) => fs.writeFileSync(path.join(ROOT, "www/mushaf", f), JSON.stringify(j));
  write("shamarly.json", { source: source + "; starts: the first verse that starts on each page, from page 2", built, fonts: { sh: { url: PAGE, bytes } }, first: FIRST, starts });
  write("shamarlyayat.json", { source: source + "; v: [surah, aya, then x0, x1, y0, y1 for each line], in pixels of the picture", built, pages });
  console.log(`✓ ${COUNT} pages (${FIRST}-${FIRST + COUNT - 1}), ${(bytes / 1048576).toFixed(1)} MB, same files as files.quran.app · ${total} verses in order`);
})().catch(e => { console.error("✗", e.message); process.exit(1); });
