/* ===== تحفيظ القرآن: تكرار الآيات وترديدها، وإخفاؤها للاختبار، ومراجعة المحفوظ في مواعيده ===== */
// A stretch of verses of one surah, in a riwayah, is repeated by the app's player (player.surahs with loop, js/quran.js):
// every verse reps times, the stretch rounds times, a silent gap after each verse to say it aloud, at a chosen rate. The
// voice is a recitation with verse timings for that riwayah (TIMED in quran.js, al-Husary where he has one) or any
// recording the user picks, among them the teaching Mushaf recordings (المصحف المعلم) which have no timings and so are
// repeated as whole surahs. The verses show in the riwayah's font; they can be hidden (a tap shows a verse) or tested
// (the first word shows, a tap shows the next). What was memorised is kept in LS "hifz": each stretch in a Leitner box
// 0–4 with reviews after 1, 3, 7, 14 and 30 days, a daily goal, and a day log for the streak. Progress is kept per
// riwayah, since the verse numbers differ between them.
// التسميع (js/tasmee.js): the reader recites the stretch from memory and the browser listens. The words are hidden; each
// shows when it is read, a wrong or skipped word shows in red with an alert sound, and a word may be asked for as a hint.
import * as T from "./tasmee.js?v=1.53.0";

const INTERVALS = [1, 3, 7, 14, 30]; // days until the next review, by box
const DAY = 86400000;
const KEEP_LOG = 400; // days of the log kept

export function setupHifz(ctx) {
  const { view, $, esc, icon, t, num, sep, getLang, LS, Q, toast, vibrate, setHeader, setNav } = ctx;
  const stale = hash => location.hash !== hash;
  const isAr = () => getLang() === "ar";
  const L = x => Array.isArray(x) ? x[isAr() ? 0 : 1] : x;
  const rShort = rid => t("riwayahShort." + rid);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ---------- what was memorised ----------
  // { v, rid, goal: { unit: "ayat"|"pages", n }, items: [{ r, s, a, b, p, q, day, box, due }], log: { day: [learned, reviewed] },
  //   rec: { rid: the recording chosen for this riwayah }, set: { reps, rounds, gap, rate, mode, beep }, last: { r, s, a, b } }
  // p, q: the printed pages of verses a and b; day: a local day number; due: the day of the next review.
  const H = Object.assign({ v: 1, rid: null, goal: { unit: "ayat", n: 5 }, items: [], log: {}, rec: {}, set: {}, last: null }, LS.get("hifz", {}));
  H.set = Object.assign({ reps: 3, rounds: 1, gap: 1, rate: 1, mode: "", beep: true }, H.set);
  const save = () => LS.set("hifz", H);
  const dayNum = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / DAY);
  const logOf = d => (H.log[d] ||= [0, 0]);
  const prune = () => { const d = dayNum(); for (const k of Object.keys(H.log)) if (d - Number(k) > KEEP_LOG) delete H.log[k]; };
  // The verses of surah s (riwayah r) in the memorised stretches.
  function memorised(r, s) { const set = new Set(); H.items.forEach(it => { if (it.r === r && it.s === s) for (let a = it.a; a <= it.b; a++) set.add(a); }); return set; }
  const memorisedCount = r => { const by = new Map(); H.items.forEach(it => { if (it.r === r) { if (!by.has(it.s)) by.set(it.s, new Set()); for (let a = it.a; a <= it.b; a++) by.get(it.s).add(a); } }); let n = 0; by.forEach(x => { n += x.size; }); return { ayat: n, surahs: by.size }; };
  // A stretch learned today: joined to a stretch of the same day and surah that touches it; new verses count toward the goal.
  function learned(r, s, a, b, p, q) {
    const d = dayNum(); const had = memorised(r, s); let fresh = 0; for (let x = a; x <= b; x++) if (!had.has(x)) fresh++;
    let it = H.items.find(x => x.r === r && x.s === s && x.day === d && x.a <= b + 1 && x.b >= a - 1);
    if (it) { it.a = Math.min(it.a, a); it.b = Math.max(it.b, b); it.p = Math.min(it.p, p); it.q = Math.max(it.q, q); }
    else { it = { r, s, a, b, p, q, day: d, box: 0, due: d + INTERVALS[0] }; H.items.push(it); }
    logOf(d)[0] += fresh; prune(); save(); return it;
  }
  const due = r => H.items.filter(it => (!r || it.r === r) && it.due <= dayNum()).sort((x, y) => x.due - y.due || x.s - y.s || x.a - y.a);
  // A review: known well moves the stretch up a box (a longer wait), not known brings it back to the first.
  function reviewed(it, ok) { const d = dayNum(); it.box = ok ? Math.min(INTERVALS.length - 1, it.box + 1) : 0; it.due = d + INTERVALS[it.box]; logOf(d)[1]++; prune(); save(); }
  function forget(it) { const i = H.items.indexOf(it); if (i >= 0) H.items.splice(i, 1); save(); }
  const pagesToday = d => { const set = new Set(); H.items.forEach(it => { if (it.day === d) for (let p = it.p; p <= it.q; p++) set.add(it.r + ":" + p); }); return set.size; };
  // Days in a row with something learned or reviewed; yesterday keeps the streak until today is written.
  function streak() { const active = k => { const l = H.log[k]; return !!l && (l[0] > 0 || l[1] > 0); }; let d = dayNum(), n = 0; if (!active(d)) d--; while (active(d)) { n++; d--; } return n; }
  function todayInfo() {
    const d = dayNum(), l = H.log[d] || [0, 0];
    return { done: H.goal.unit === "pages" ? pagesToday(d) : l[0], goal: H.goal.n, unit: H.goal.unit, reviewed: l[1], due: due(null).length, streak: streak() };
  }
  const whenText = days => days <= 0 ? t("hifz.today") : days === 1 ? t("hifz.tomorrow") : t("hifz.inDays", { n: days });
  const itemHref = (it, review = false) => `#/hifz/${it.r}/${it.s}?from=${it.a}&to=${it.b}${review ? "&review=1" : ""}`;

  // ---------- helpers ----------
  const loading = () => `<div class="empty"><div class="spinner"></div><div>${esc(t("common.loading"))}</div></div>`;
  const failed = (err, retry) => {
    const offline = !navigator.onLine || err instanceof TypeError;
    view.innerHTML = `<div class="empty">${icon("download")}<div>${esc(t(offline ? "offline.needOnce" : "common.loadFailed"))}</div><br><button class="btn" id="retry">${esc(t("common.retry"))}</button></div>`;
    $("#retry").onclick = retry;
  };
  const ALL = Array.from({ length: 114 }, (_, i) => i + 1);
  // The recording for riwayah rid: the one the user picked here, else the riwayah's timed recitation (al-Husary for Hafs).
  function recOf(rid) {
    if (H.rec[rid]) return H.rec[rid];
    const c = Q.clips(rid); return c ? { name: L(c.name), server: c.server, list: ALL, timed: true } : null;
  }
  const recList = rec => Array.isArray(rec.list) ? rec.list : Q.surahList(rec);
  const pickRec = (rid, then) => Q.pickReciter(rid, x => { H.rec[rid] = { name: x.name, moshaf: x.moshaf, server: x.server, list: x.list, timed: !!x.timed, teach: !!x.teach }; save(); then?.(); }, { fromAya: true, teach: true, current: recOf(rid)?.server, remember: false });

  // ---------- the page: today, a new stretch, what is due, what is memorised ----------
  async function renderHome() {
    setNav("quran"); setHeader(t("hifz.title"), { back: true }); const hash = location.hash; view.innerHTML = loading();
    let RIW, names; try { RIW = await Q.riwayat(); names = await Q.surahNames(); } catch (e) { return failed(e, renderHome); }
    if (stale(hash)) return;
    const qs = LS.get("quran", {});
    const rid = [H.rid, qs.riwayah, "hafs"].find(id => RIW.some(r => r.id === id)); const meta = RIW.find(r => r.id === rid);
    const info = todayInfo(), dueList = due(null), count = memorisedCount(rid);
    // The stretch to offer: after the last one memorised in this riwayah, else the place being read, else the beginning.
    const last = H.last?.r === rid ? H.last : null; let s0 = last?.s || (qs.last?.r === rid ? qs.last.s : 1), a0 = last ? last.b + 1 : (qs.last?.r === rid ? qs.last.a : 1);
    if (a0 > meta.surahs[s0 - 1][1]) { s0 = Math.min(114, s0 + 1); a0 = 1; }
    const n0 = meta.surahs[s0 - 1][1], b0 = Math.min(n0, a0 + 2);
    const pct = Math.min(100, Math.round(info.done / Math.max(1, info.goal) * 100));
    const row = (it, review) => { const m = RIW.find(r => r.id === it.r); const late = dayNum() - it.due; return `<div class="row split"><a class="row-main" href="${itemHref(it, review)}"><div class="num">${review ? icon("reset") : icon("check")}</div><div class="lbl">${esc(`${names(it.s)} ${num(it.a)}–${num(it.b)}`)}<span class="sub">${esc(m ? rShort(m.id) : it.r)}${sep()}${esc(t("hifz.box", { n: it.box + 1, total: INTERVALS.length }))}${sep()}${esc(review ? (late > 0 ? t("hifz.late", { n: late }) : t("hifz.today")) : t("hifz.nextReview", { when: whenText(it.due - dayNum()) }))}</span></div></a><button class="icon-btn dl-btn" data-forget="${H.items.indexOf(it)}" aria-label="${esc(t("hifz.delete"))}">${icon("trash")}</button></div>`; };
    const mine = H.items.filter(it => it.r === rid).sort((x, y) => x.s - y.s || x.a - y.a);
    view.innerHTML = `
      <section class="hero slim hz-today">
        <h2>${esc(t("hifz.todayTitle"))}</h2>
        <p>${esc(t(info.unit === "pages" ? "hifz.progressPages" : "hifz.progressAyat", { done: info.done, goal: info.goal }))}${info.streak ? `${sep()}${esc(t("hifz.streak", { n: info.streak }))}` : ""}</p>
        <div class="progress light"><div style="width:${pct}%"></div></div>
        <p class="hz-due">${esc(info.due ? t("hifz.dueCount", { n: info.due }) : t("hifz.noDue"))}</p>
      </section>
      <p class="info">${icon("repeat")}<span>${esc(t("hifz.hint"))}</span></p>
      <h2 class="section-title">${esc(t("hifz.start"))}</h2>
      <div class="chips" role="tablist" aria-label="${esc(t("quran.riwayah"))}">${RIW.map(r => `<button class="chip ${r.id === rid ? "on" : ""}" data-r="${r.id}" role="tab" aria-selected="${r.id === rid}">${esc(rShort(r.id))}</button>`).join("")}</div>
      <div class="card hz-form">
        <div class="setting"><div class="lbl">${esc(t("hifz.surah"))}</div><select id="hz-s" class="hz-select">${meta.surahs.map((x, i) => `<option value="${i + 1}" ${i + 1 === s0 ? "selected" : ""}>${num(i + 1)}. ${esc(names(i + 1))}</option>`).join("")}</select></div>
        <div class="setting"><div class="lbl">${esc(t("hifz.from"))}</div><input id="hz-a" class="hz-num" type="number" inputmode="numeric" min="1" max="${n0}" value="${a0}"></div>
        <div class="setting"><div class="lbl">${esc(t("hifz.to"))}</div><input id="hz-b" class="hz-num" type="number" inputmode="numeric" min="1" max="${n0}" value="${b0}"></div>
        <div class="setting"><div class="lbl">${esc(t("hifz.goal"))}<small>${esc(t("hifz.riwayahNote"))}</small></div><div class="hz-goal"><span class="segmented" id="hz-goal">${[1, 3, 5, 10, 20].map(n => `<button type="button" data-n="${n}" class="${H.goal.n === n ? "on" : ""}">${num(n)}</button>`).join("")}</span><span class="segmented" id="hz-unit"><button type="button" data-u="ayat" class="${H.goal.unit === "ayat" ? "on" : ""}">${esc(t("hifz.unitAyat"))}</button><button type="button" data-u="pages" class="${H.goal.unit === "pages" ? "on" : ""}">${esc(t("hifz.unitPages"))}</button></span></div></div>
        <div class="setting hz-go"><button class="btn block" id="hz-go">${icon("repeat")} ${esc(t("hifz.go"))}</button></div>
      </div>
      <div id="hz-lists">
      ${dueList.length ? `<h2 class="section-title">${esc(t("hifz.due"))}</h2><div class="list">${dueList.map(it => row(it, true)).join("")}</div>` : ""}
      <h2 class="section-title">${esc(t("hifz.memorised"))}${sep()}${esc(rShort(rid))}</h2>
      ${mine.length ? `<p class="riwayah-note">${esc(t("count.ayat", { n: count.ayat }))}${sep()}${esc(t("count.surahs", { n: count.surahs }))}</p><div class="list">${mine.map(it => row(it, false)).join("")}</div>` : `<div class="empty">${icon("repeat")}<div>${esc(t("hifz.none"))}</div></div>`}
      </div>`;
    view.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { H.rid = b.dataset.r; save(); renderHome(); });
    const sel = $("#hz-s"), ia = $("#hz-a"), ib = $("#hz-b");
    sel.onchange = () => { const n = meta.surahs[Number(sel.value) - 1][1]; ia.max = ib.max = n; ia.value = 1; ib.value = Math.min(n, 3); };
    $("#hz-goal").onclick = e => { const b = e.target.closest("[data-n]"); if (!b) return; H.goal.n = Number(b.dataset.n); save(); renderHome(); };
    $("#hz-unit").onclick = e => { const b = e.target.closest("[data-u]"); if (!b) return; H.goal.unit = b.dataset.u; save(); renderHome(); };
    const go = () => {
      const s = Number(sel.value), n = meta.surahs[s - 1][1];
      const a = clamp(Number(ia.value) || 1, 1, n), b = clamp(Number(ib.value) || a, a, n);
      H.rid = rid; save(); location.hash = `#/hifz/${rid}/${s}?from=${a}&to=${b}`;
    };
    $("#hz-go").onclick = go;
    view.querySelectorAll(".hz-num").forEach(i => i.onkeydown = e => { if (e.key === "Enter") go(); });
    $("#hz-lists").onclick = e => {
      const f = e.target.closest("[data-forget]"); if (!f) return;
      const it = H.items[Number(f.dataset.forget)]; if (!it || !confirm(t("hifz.delete") + "?")) return;
      forget(it); toast(t("hifz.deleted")); renderHome();
    };
  }

  // ---------- a stretch: its verses, the loop's controls, and marking it memorised or reviewed ----------
  let unLoop = null, unTime = null;
  // The listening of a recitation test ends when the page is left or hidden (tmLeave: with nothing to show; tmHide: with its result).
  let tmLeave = null, tmHide = null;
  window.addEventListener("hashchange", () => tmLeave?.());
  document.addEventListener("visibilitychange", () => { if (document.hidden) tmHide?.(); });
  async function renderSegment(rid, s, params) {
    tmLeave?.();
    setNav("quran"); const hash = location.hash; setHeader(t("hifz.title"), { back: true }); view.innerHTML = loading();
    let meta, data, names;
    try { ({ meta, data } = await Q.textOf(rid)); names = await Q.surahNames(); } catch (e) { return failed(e, () => renderSegment(rid, s, params)); }
    if (stale(hash)) return;
    s = clamp(s | 0 || 1, 1, 114);
    if (meta.id !== rid) { location.replace(`#/hifz/${meta.id}/${s}`); return; }
    const ayat = data.s[s - 1], n = ayat.length;
    const from = clamp(Number(params.get("from")) || 1, 1, n), to = clamp(Number(params.get("to")) || from + 2, from, n);
    // A review: the due stretch that holds these verses.
    const reviewing = params.get("review") === "1" ? due(rid).find(it => it.s === s && it.a <= from && it.b >= to) || null : null;
    H.rid = rid; H.last = { r: rid, s, a: from, b: to }; save();
    const name = names(s); const range = t("hifz.ayaRange", { from, to });
    setHeader(`${name}${sep()}${range}`, { back: true, onTitle: () => { location.hash = "#/hifz"; } });
    const showBasmala = from === 1 && s !== 9 && !(s === 1 && meta.basmalaIsAya);
    // Each word of a verse in a span, so the test can show them one by one; the verse's number stays outside.
    const verse = a => {
      const { words, tail } = T.verseWords(ayat[a - 1][0]); // the same words, in the same order, as the recitation test expects
      return `<div class="aya" data-a="${a}" tabindex="0"><span class="aya-text" lang="ar" dir="rtl">${words.map((w, i) => `<span class="w${i ? "" : " on"}">${esc(w)}</span>`).join(" ")}${tail ? `<span class="an">${esc(tail)}</span>` : ""}</span></div>`;
    };
    const MODES = [["", "hifz.modeAll"], ["hide", "hifz.modeHide"], ["test", "hifz.modeTest"]];
    const GAPS = [0, 0.5, 1, 2], RATES = [0.75, 1, 1.25, 1.5];
    const stepper = (k, v) => `<span class="hz-step" role="group"><button type="button" data-step="${k}:-1" aria-label="${esc(t("settings.smaller"))}">${icon("minus")}</button><b id="hz-${k}">${num(v)}</b><button type="button" data-step="${k}:1" aria-label="${esc(t("settings.larger"))}">${icon("plus")}</button></span>`;
    const rec = recOf(rid);
    const prevHref = from > 1 ? `#/hifz/${rid}/${s}?from=${Math.max(1, from - (to - from + 1))}&to=${from - 1}` : s > 1 ? `#/hifz/${rid}/${s - 1}?from=${Math.max(1, meta.surahs[s - 2][1] - (to - from))}&to=${meta.surahs[s - 2][1]}` : "";
    const nextHref = to < n ? `#/hifz/${rid}/${s}?from=${to + 1}&to=${Math.min(n, to + (to - from + 1))}` : s < 114 ? `#/hifz/${rid}/${s + 1}?from=1&to=${Math.min(meta.surahs[s][1], to - from + 1)}` : "";
    const seg = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    const had = memorised(rid, s); const known = seg.every(a => had.has(a));
    const kufi = meta.ayat === 6236; // translations are numbered on the Kufan count (Hafs, Shuʿbah), as in the reader
    view.innerHTML = `
      <div class="reader-bar">
        <span class="pill">${icon("layers")} ${esc(rShort(rid))}</span><span class="pill ghost">${esc(range)}</span>
        <a class="pill ghost" href="#/quran/${rid}/${s}${from > 1 ? `?a=${from}` : ""}">${icon("book")} ${esc(t("hifz.openReader"))}</a>
        ${kufi ? `<button type="button" class="pill ghost" id="hz-tr" aria-label="${esc(t("quran.chooseTranslation"))}">${icon("translate")} <span dir="auto">${esc(t("quran.showTranslation"))}</span></button>` : ""}
        <span class="segmented hz-modes" id="hz-mode">${MODES.map(([m, k]) => `<button type="button" data-m="${m}" class="${H.set.mode === m ? "on" : ""}">${esc(t(k))}</button>`).join("")}</span>
      </div>
      <p class="source-note hz-hint" id="hz-hint"></p>
      <div class="hz-tm" id="hz-tm" hidden></div>
      <article class="mushaf hz-text mode-${H.set.mode}" id="hz-text" lang="ar" dir="rtl" style="--qfont:'kfgqpc-${meta.id}'">
        ${showBasmala ? `<div class="basmala">${esc(meta.basmala)}</div>` : ""}
        ${seg.map(verse).join("")}
      </article>
      <div class="hz-play">
        <button class="btn block" id="hz-play">${icon("play")} <span>${esc(t("hifz.play"))}</span></button>
        <button class="btn block ghost" id="hz-tm-go">${icon("mic")} <span>${esc(t("hifz.tmStart"))}</span></button>
        <div class="hz-status" id="hz-status"></div>
        <p class="info hz-tm-msg" id="hz-tm-msg" hidden></p>
        <p class="source-note">${esc(t("hifz.tmNote"))}</p>
      </div>
      <div class="card hz-ctl">
        <div class="setting"><span class="ic">${icon("headphones")}</span><div class="lbl">${esc(t("hifz.reciter"))}<small id="hz-rec" dir="auto">${esc(rec ? rec.name : t("hifz.chooseReciter"))}</small></div><button class="btn ghost small" id="hz-rec-btn">${esc(t("common.change"))}</button></div>
        <div class="setting"><div class="lbl">${esc(t("hifz.reps"))}</div>${stepper("reps", H.set.reps)}</div>
        <div class="setting"><div class="lbl">${esc(t("hifz.rounds"))}</div>${stepper("rounds", H.set.rounds)}</div>
        <div class="setting"><div class="lbl">${esc(t("hifz.gap"))}<small>${esc(t("hifz.gapHint"))}</small></div><span class="segmented hz-seg" id="hz-gap">${GAPS.map(g => `<button type="button" data-v="${g}" class="${H.set.gap === g ? "on" : ""}">${g ? "×" + num(g) : esc(t("hifz.gapNone"))}</button>`).join("")}</span></div>
        <div class="setting"><div class="lbl">${esc(t("hifz.rate"))}</div><span class="segmented hz-seg" id="hz-rate">${RATES.map(r => `<button type="button" data-v="${r}" class="${H.set.rate === r ? "on" : ""}">×${num(r)}</button>`).join("")}</span></div>
        <p class="source-note hz-note" id="hz-note" hidden></p>
        <div class="setting"><span class="ic">${icon("volume")}</span><div class="lbl">${esc(t("hifz.tmBeep"))}</div><button class="switch ${H.set.beep ? "on" : ""}" id="hz-beep" role="switch" aria-checked="${!!H.set.beep}" aria-label="${esc(t("hifz.tmBeep"))}"></button></div>
        <p class="source-note">${esc(t("hifz.autoSaved"))}</p>
      </div>
      <div class="card hz-done" id="hz-done"></div>
      <nav class="tj-nav">
        ${prevHref ? `<a class="btn ghost" href="${prevHref}">${icon("back", "dir")} ${esc(t("hifz.prevSeg"))}</a>` : "<span></span>"}
        ${nextHref ? `<a class="btn ghost" href="${nextHref}">${esc(t("hifz.nextSeg"))} ${icon("back", "flip")}</a>` : "<span></span>"}
      </nav>
      <p class="source-note">${esc(t("quran.sourceNote", { source: t("kfgqpc.name"), v: meta.version }))}</p>`;
    const text = $("#hz-text"), hint = $("#hz-hint"), status = $("#hz-status"), playBtn = $("#hz-play"), note = $("#hz-note");

    // ---- showing, hiding and testing
    const showHint = () => { hint.textContent = H.set.mode === "hide" ? t("hifz.tapReveal") : H.set.mode === "test" ? t("hifz.tapWord") : ""; hint.hidden = !H.set.mode; };
    const resetReveal = () => text.querySelectorAll(".aya").forEach(el => { el.classList.remove("shown"); el.querySelectorAll(".w").forEach((w, i) => w.classList.toggle("on", i === 0)); });
    showHint();
    $("#hz-mode").onclick = e => {
      const b = e.target.closest("[data-m]"); if (!b) return;
      tmClose();
      H.set.mode = b.dataset.m; save(); text.className = `mushaf hz-text mode-${H.set.mode}`; resetReveal(); showHint();
      $("#hz-mode").querySelectorAll("button").forEach(x => x.classList.toggle("on", x.dataset.m === H.set.mode));
    };
    const reveal = el => {
      if (H.set.mode === "hide") { el.classList.toggle("shown"); return; }
      if (H.set.mode !== "test") return;
      const next = el.querySelector(".w:not(.on)");
      if (next) next.classList.add("on"); else el.querySelectorAll(".w").forEach((w, i) => w.classList.toggle("on", i === 0)); // all shown: start over
    };
    text.addEventListener("click", e => {
      if (tm) { const w = e.target.closest(".w"); if (w) tmTap(w); return; } // in a recitation test a tap tells what was heard for a word
      if (window.getSelection && String(window.getSelection()).length) return; const el = e.target.closest(".aya"); if (el) reveal(el);
    });
    text.addEventListener("keydown", e => { if (!tm && (e.key === "Enter" || e.key === " ") && e.target.classList.contains("aya")) { e.preventDefault(); reveal(e.target); } });

    // ---- the loop's settings: saved as they change, and applied to the loop that is running (player.setLoop)
    const LIM = { reps: [1, 10], rounds: [1, 10] };
    const applyLive = () => { if (mineLoop()) { player.setLoop({ reps: H.set.reps, rounds: H.set.rounds, gap: H.set.gap, rate: H.set.rate }); showLoop(player.loopState()); } };
    view.querySelectorAll("[data-step]").forEach(b => b.onclick = () => {
      const [k, d] = b.dataset.step.split(":"); const [lo, hi] = LIM[k];
      H.set[k] = clamp(H.set[k] + Number(d), lo, hi); save(); $("#hz-" + k).textContent = num(H.set[k]); applyLive();
    });
    for (const [id, k] of [["hz-gap", "gap"], ["hz-rate", "rate"]]) $("#" + id).onclick = e => {
      const b = e.target.closest("[data-v]"); if (!b) return; H.set[k] = Number(b.dataset.v); save();
      $("#" + id).querySelectorAll("button").forEach(x => x.classList.toggle("on", Number(x.dataset.v) === H.set[k])); applyLive();
    };
    // ---- the translation under the verses, when one is chosen (the same list as the reader's)
    const trPill = $("#hz-tr");
    if (trPill) {
      trPill.onclick = () => Q.pickTranslation(() => renderSegment(rid, s, params));
      Q.translationOf(s).then(tr => {
        if (!tr || stale(hash)) return;
        trPill.querySelector("span").textContent = tr.meta?.title || trPill.textContent;
        const dir = tr.meta?.direction === "rtl" ? "rtl" : "ltr", lang = tr.meta?.language_iso_code || "";
        tr.rows.forEach(r => { const el = text.querySelector(`.aya[data-a="${Number(r.aya)}"]`); if (el) el.insertAdjacentHTML("beforeend", `<div class="aya-tr" dir="${dir}" lang="${esc(lang)}">${esc(r.translation)}</div>`); });
      }).catch(() => {});
    }
    const showRec = () => { const r = recOf(rid); $("#hz-rec").textContent = r ? r.name : t("hifz.chooseReciter"); note.hidden = !(r && !r.timed && r.teach); if (!note.hidden) note.textContent = t("hifz.teachNote"); };
    showRec();
    $("#hz-rec-btn").onclick = () => pickRec(rid, showRec);

    // ---- playing: inside the tap, the timings arriving while the recitation starts silent (player.surahs, js/quran.js)
    const player = Q.player;
    const mineLoop = () => { const now = player.now(); return !!now && now.rid === rid && now.surah === s && !!player.loopState(); };
    const showLoop = st => {
      const on = mineLoop() && st; const cur = on && !st.done ? st.a : 0;
      text.querySelectorAll(".aya").forEach(el => el.classList.toggle("play", Number(el.dataset.a) === cur));
      const busy = on && !st.done && player.loopPlaying();
      playBtn.innerHTML = `${icon(busy ? "pause" : "play")} <span>${esc(t(busy ? "hifz.stop" : "hifz.play"))}</span>`;
      status.classList.toggle("gap", !!on && st.phase === "gap" && !st.done);
      status.textContent = !on ? "" : st.done ? t("hifz.done") : st.phase === "gap" ? t("hifz.gapNow") : st.timed ? `${t("player.aya", { n: st.a })}${sep()}${num(st.k)}/${num(st.reps)}${sep()}${t("hifz.round", { n: st.round, total: st.rounds })}` : t("hifz.round", { n: st.round, total: st.rounds });
      if (on && st.done) $("#hz-done").classList.add("ask");
    };
    unLoop?.(); unLoop = player.onLoop(st => { if (stale(hash) || !document.body.contains(text)) return unLoop?.(); showLoop(st); });
    unTime?.(); unTime = player.listen(() => { if (stale(hash) || !document.body.contains(text)) return unTime?.(); showLoop(player.loopState()); });
    showLoop(player.loopState());
    playBtn.onclick = () => {
      if (mineLoop() && player.loopPlaying()) { player.stopLoop(); showLoop(null); return; }
      tmClose(); // the microphone would hear the recitation
      const r = recOf(rid); if (!r) return pickRec(rid, () => playBtn.click());
      const list = recList(r); if (!list.includes(s)) { toast(t("listen.surahUnavailable")); return; }
      const starts = Q.verseTimes(rid, r.server, s).then(S => { if (!S && !stale(hash)) { note.hidden = false; note.textContent = t(r.teach ? "hifz.teachNote" : "hifz.noTiming"); } return S; }).catch(() => null);
      player.surahs({ server: r.server, list, start: s, sub: `${r.name}${sep()}${rShort(rid)}`, rid, loop: { from, to, reps: H.set.reps, rounds: H.set.rounds, gap: H.set.gap, rate: H.set.rate, starts } });
      showLoop(player.loopState());
    };

    // ---- التسميع: the stretch is recited from memory while the browser listens (js/tasmee.js)
    // The words are hidden and each shows as it is read. A word read as another word, or skipped, shows in red with an
    // alert sound once it is certain; a word a letter away shows as one to check; «ذكّرني» shows the next word.
    const W = [...text.querySelectorAll(".w")], tmBox = $("#hz-tm"), tmMsg = $("#hz-tm-msg"), tmGo = $("#hz-tm-go"), doneBox = $("#hz-done");
    const silent = ayat.some(v => v[0].includes(String.fromCodePoint(0x6E1))); // a text that marks the letters not read (js/tasmee.js)
    let others = null; // another riwayah: the keys of Hafs's words, which is how a recogniser writes what it hears
    if (rid !== "hafs") Q.textOf("hafs").then(h => { others = T.hafsKeys(ayat, h.data.s[s - 1]); }).catch(() => {});
    // A mistake is shown when the recogniser has settled, or has kept to it for CONFIRM ms while the reading went on, or
    // for SURE ms; IDLE ms after the last word a word that fits nothing is a mistake; QUIET ms of silence end the test;
    // a mistake in the stretch's last word may be put right for GRACE ms before the test ends.
    const CONFIRM = 600, SURE = 1500, IDLE = 1600, QUIET = 90000, GRACE = 6000;
    let tm = null; // the test: { E, M, ear, toks, said, settled, at, res, since, alerted, hinted, on, ended, cur, timers, lock }
    // The page moved to the word awaited: a scroll of its own that the end of the test can stop (the browser's smooth
    // scroll cannot be stopped, and would carry the result out of sight).
    let tmGlide = 0;
    const glideTo = top => {
      cancelAnimationFrame(tmGlide); if (matchMedia("(prefers-reduced-motion: reduce)").matches) return window.scrollTo(0, top);
      const from = scrollY, t0 = performance.now();
      const step = now => { const k = Math.min(1, (now - t0) / 300); window.scrollTo(0, from + (top - from) * (1 - (1 - k) ** 3)); if (k < 1) tmGlide = requestAnimationFrame(step); };
      tmGlide = requestAnimationFrame(step);
    };
    const tmSay = k => { tmMsg.innerHTML = `${icon("mic")}<span>${esc(t(k))}</span>`; tmMsg.hidden = false; };
    const tmSilence = () => { cancelAnimationFrame(tmGlide); if (!tm) return; tm.ear?.stop(); clearTimeout(tm.tConfirm); clearTimeout(tm.tIdle); clearTimeout(tm.tQuiet); clearTimeout(tm.tLast); tm.lock?.release?.().catch(() => {}); tm.lock = null; };
    function tmClose() {
      if (!tm) return;
      tmSilence(); tm = null; tmBox.hidden = true; tmBox.innerHTML = ""; tmGo.hidden = false;
      text.className = `mushaf hz-text mode-${H.set.mode}`; W.forEach(w => { w.className = "w"; }); resetReveal(); showHint();
    }
    tmLeave = () => { tmSilence(); tm = null; };
    tmHide = () => { if (tm && !tm.ended) tmEnd(); };
    function tmStart() {
      tmMsg.hidden = true;
      if (!T.canListen()) return tmSay("hifz.tmUnsupported");
      if (!navigator.onLine) return tmSay("hifz.tmNetwork");
      T.unlockSound(); // inside the tap, so that the alert may sound later
      if (mineLoop()) { player.stopLoop(); showLoop(null); } else { const now = player.now(); if (now && !now.paused) player.pause(); }
      tmSilence();
      const E = T.expected(ayat, s, from, to, { silent, others }), M = T.matcher(E);
      const me = tm = { E, M, ear: null, toks: [], said: "", settled: true, at: 0, res: M.update([]), since: new Map(), alerted: new Set(), hinted: new Set(), on: false, ended: false, cur: -1, tConfirm: 0, tIdle: 0, tQuiet: 0, tLast: 0, lock: null };
      text.className = "mushaf hz-text mode-tasmee"; W.forEach(w => { w.className = "w"; }); hint.hidden = true; tmGo.hidden = true; doneBox.classList.remove("ask");
      tmBox.className = "hz-tm"; tmBox.hidden = false;
      tmBox.innerHTML = `<div class="hz-tm-row"><span class="hz-tm-mic" id="hz-tm-mic">${icon("mic")}</span><div class="hz-tm-info"><b id="hz-tm-state" aria-live="polite">${esc(t("hifz.tmWaiting"))}</b><small id="hz-tm-heard" lang="ar" dir="rtl"></small></div><span class="hz-tm-count" id="hz-tm-count"></span></div><div class="hz-btns"><button class="btn ghost small" id="hz-tm-hint">${esc(t("hifz.tmHint"))}</button><button class="btn small" id="hz-tm-stop">${esc(t("hifz.tmStop"))}</button></div>`;
      tmPaint();
      tm.tQuiet = setTimeout(() => tmEnd(), QUIET);
      navigator.wakeLock?.request("screen").then(l => { if (tm === me && !me.ended) me.lock = l; else l.release().catch(() => {}); }).catch(() => {}); // a long stretch outlasts the screen
      const ear = T.listen({
        onText: (said, settled) => { if (tm === me) tmHear(said, settled); },
        onState: on => { if (tm !== me || me.ended) return; me.on = on; $("#hz-tm-mic")?.classList.toggle("on", on); const st = $("#hz-tm-state"); if (st) st.textContent = t(on ? "hifz.tmListening" : "hifz.tmWaiting"); },
        onError: kind => { if (tm === me) tmFail(kind); },
      });
      if (tm === me) me.ear = ear; else ear.stop();
    }
    function tmFail(kind) {
      if (tm.toks.length) tmEnd(); else tmClose();
      tmSay({ denied: "hifz.tmDenied", nomic: "hifz.tmNoMic", network: "hifz.tmNetwork" }[kind] || "hifz.tmFailed");
    }
    function tmHear(said, settled) {
      if (tm.ended || (said === tm.said && settled === tm.settled)) return;
      if (said !== tm.said) { // the recogniser also reports when it starts again after a silence, with nothing new
        tm.at = Date.now(); clearTimeout(tm.tIdle); tm.tIdle = setTimeout(tmIdle, IDLE);
        clearTimeout(tm.tQuiet); tm.tQuiet = setTimeout(() => tmEnd(), QUIET);
      }
      tm.said = said; tm.settled = settled; tm.toks = T.heardWords(said); tm.res = tm.M.update(tm.toks, settled); tmPaint();
    }
    // The reader has stopped: a last word that fits nothing is a mistake in the word the reading stands at.
    function tmIdle() {
      if (!tm || tm.ended) return;
      if (!tm.settled && Date.now() - tm.at < IDLE * 2) { tm.tIdle = setTimeout(tmIdle, 400); return; }
      tm.settled = true; tm.res = tm.M.update(tm.toks, true, true); tmPaint();
    }
    function tmPaint() {
      if (!tm) return;
      const { res, E } = tm, off = E.length - W.length, now = Date.now(), end = tm.ended;
      const cur = end || res.pos >= E.length ? -1 : Math.max(res.pos, off) - off; let fresh = false, wait = false, shown = 0;
      W.forEach((el, i) => {
        const j = i + off; let st = res.st[j], c = "";
        if (st >= T.BAD && !tm.hinted.has(j)) { // a word given as a hint is not judged
          if (!tm.since.has(j)) tm.since.set(j, now);
          const kept = now - tm.since.get(j);
          if (end || tm.settled || kept >= SURE || (kept >= CONFIRM && res.pos - j >= 3)) { if (!tm.alerted.has(j)) { tm.alerted.add(j); fresh = true; } }
          else { st = 0; wait = true; }
        } else tm.since.delete(j);
        if (tm.hinted.has(j)) c = "tm-hint";
        else if (st === T.OK) c = res.fixed[j] || tm.alerted.has(j) ? "tm-fix" : "tm-ok"; // read right after a first reading that was not
        else if (st === T.CLOSE) c = "tm-close";
        else if (st === T.BAD) c = "tm-bad";
        else if (st === T.MISS) c = "tm-miss";
        else c = end ? "tm-none" : "tm-off"; // not read: shown plain at the end, hidden until then
        if (st || tm.hinted.has(j)) shown++;
        const cls = `w${c ? " " + c : ""}${i === cur ? " tm-cur" : ""}`; if (el.className !== cls) el.className = cls;
      });
      clearTimeout(tm.tConfirm); if (end) return;
      if (wait) tm.tConfirm = setTimeout(tmPaint, 250);
      if (fresh) { if (H.set.beep) T.sound("error"); vibrate?.([60, 50, 60]); }
      const count = $("#hz-tm-count"), heard = $("#hz-tm-heard");
      if (count) count.textContent = `${num(shown)}/${num(W.length)}`;
      if (heard) heard.textContent = tm.toks.slice(-5).map(x => x.raw).join(" ");
      if (cur >= 0 && cur !== tm.cur) { // the word awaited stays in sight, under the panel
        tm.cur = cur; const r = W[cur].getBoundingClientRect(), top = tmBox.getBoundingClientRect().bottom + 12;
        if (r.top < top || r.bottom > innerHeight - 110) glideTo(scrollY + r.top - Math.max(top + 30, innerHeight * 0.38));
      }
      if (shown === W.length && !wait) { // every word has been read
        const last = E.length - 1;
        if (res.st[last] >= T.BAD && !tm.hinted.has(last)) tm.tLast ||= setTimeout(() => tmEnd(), GRACE); else tmEnd();
      }
    }
    function tmHint() {
      if (!tm || tm.ended) return;
      const off = tm.E.length - W.length; let j = Math.max(tm.res.pos, off); while (j < tm.E.length && (tm.hinted.has(j) || tm.res.st[j])) j++;
      if (j >= tm.E.length) return;
      tm.hinted.add(j); tm.M.hint(j); tm.res = tm.M.update(tm.toks, tm.settled); tmPaint();
    }
    // The end, by the last word, by «إنهاء», by a long silence or by leaving the app: every word shows, with the count of each kind.
    function tmEnd() {
      if (!tm || tm.ended) return;
      tmSilence();
      if (!tm.toks.length && !tm.hinted.size) return tmClose(); // nothing was heard
      tm.res = tm.M.update(tm.toks, true, true); tm.settled = true; tm.ended = true; tmPaint(); text.classList.add("tm-done");
      const n = { ok: 0, fix: 0, close: 0, bad: 0, hint: 0, none: 0 };
      W.forEach(el => { const c = el.className; if (c.includes("tm-hint")) n.hint++; else if (c.includes("tm-ok")) n.ok++; else if (c.includes("tm-fix")) n.fix++; else if (c.includes("tm-close")) n.close++; else if (c.includes("tm-none")) n.none++; else n.bad++; });
      const clean = !n.bad && !n.none, perfect = clean && !n.fix && !n.close && !n.hint;
      const chip = (k, c, label) => n[k] ? `<span class="tm-chip ${c}">${esc(t(label))} <b>${num(n[k])}</b></span>` : "";
      tmBox.className = `hz-tm res${perfect ? " perfect" : ""}`;
      tmBox.innerHTML = `<b class="hz-tm-title" role="status">${esc(t(n.none ? "hifz.tmStopped" : perfect ? "hifz.tmPerfect" : "hifz.tmDone"))}</b><div class="tm-chips">${chip("ok", "ok", "hifz.tmRight")}${chip("bad", "bad", "hifz.tmWrong")}${chip("fix", "fix", "hifz.tmFixed")}${chip("close", "close", "hifz.tmNear")}${chip("hint", "hint", "hifz.tmHints")}${chip("none", "none", "hifz.tmUnread")}</div>${n.bad || n.close || n.fix ? `<p class="source-note">${esc(t("hifz.tmTip"))}</p>` : ""}<div class="hz-btns"><button class="btn small" id="hz-tm-again">${icon("mic")} ${esc(t("hifz.tmAgain"))}</button><button class="btn ghost small" id="hz-tm-close">${esc(t("hifz.tmClose"))}</button></div>`;
      if (clean) { if (H.set.beep) T.sound("done"); doneBox.classList.add("ask"); }
      const r = tmBox.getBoundingClientRect(); if (r.top < 120 || r.bottom > innerHeight - 80) window.scrollTo(0, Math.max(0, scrollY + r.top - 130)); // the result in sight
    }
    function tmTap(el) {
      const j = W.indexOf(el) + tm.E.length - W.length, said = tm.res.heard[j];
      if (el.classList.contains("tm-miss")) toast(t("hifz.tmMissed"));
      else if (said && /tm-(bad|close|fix)/.test(el.className)) toast(t("hifz.tmHeard", { w: said }));
    }
    tmGo.onclick = tmStart;
    tmBox.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "hz-tm-hint") tmHint(); else if (b.id === "hz-tm-stop") tmEnd(); else if (b.id === "hz-tm-again") tmStart(); else if (b.id === "hz-tm-close") tmClose();
    };
    $("#hz-beep").onclick = e => {
      const b = e.currentTarget; H.set.beep = !H.set.beep; save(); b.classList.toggle("on", H.set.beep); b.setAttribute("aria-checked", String(H.set.beep));
      if (H.set.beep) { T.unlockSound(); setTimeout(() => T.sound("error"), 60); } // the alert, to hear what it is
    };

    // ---- memorised, or reviewed
    const drawDone = () => {
      if (reviewing) doneBox.innerHTML = `<div class="hz-ask">${esc(t("hifz.review"))}${sep()}${esc(t("hifz.box", { n: reviewing.box + 1, total: INTERVALS.length }))}</div><div class="hz-btns"><button class="btn" id="hz-ok">${icon("check")} ${esc(t("hifz.reviewOk"))}</button><button class="btn ghost" id="hz-again">${icon("reset")} ${esc(t("hifz.reviewAgain"))}</button></div>`;
      else {
        const it = H.items.find(x => x.r === rid && x.s === s && x.a <= from && x.b >= to);
        doneBox.innerHTML = `<div class="hz-btns"><button class="btn ${known ? "ghost" : ""}" id="hz-learned">${icon("check")} ${esc(t("hifz.learned"))}</button></div>${it ? `<div class="hz-ask">${esc(t("hifz.nextReview", { when: whenText(it.due - dayNum()) }))}${sep()}${esc(t("hifz.box", { n: it.box + 1, total: INTERVALS.length }))}</div>` : ""}`;
      }
    };
    drawDone();
    doneBox.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "hz-learned") { learned(rid, s, from, to, ayat[from - 1][1], ayat[to - 1][1]); toast(t("hifz.learnedToast")); doneBox.classList.remove("ask"); drawDone(); return; }
      if (!reviewing) return;
      reviewed(reviewing, b.id === "hz-ok"); toast(t("hifz.reviewedToast", { next: t("hifz.nextReview", { when: whenText(reviewing.due - dayNum()) }) }));
      const more = due(null); if (more.length) location.hash = itemHref(more[0], true); else location.hash = "#/hifz";
    };
  }

  return {
    render(parts, params) { return parts.length >= 2 ? renderSegment(parts[0], Number(parts[1]), params || new URLSearchParams()) : renderHome(); },
    // For the reader: the memorised verses of a surah, to mark them.
    memorised,
    // For the Home page: today's memorisation beside the reading place, once memorising has begun.
    hubCard() {
      if (!H.items.length && !H.last) return "";
      const i = todayInfo(); const pct = Math.min(100, Math.round(i.done / Math.max(1, i.goal) * 100));
      const text = `${t(i.unit === "pages" ? "hifz.progressPages" : "hifz.progressAyat", { done: i.done, goal: i.goal })}${i.due ? sep() + t("hifz.dueCount", { n: i.due }) : ""}`;
      return `<a class="now" href="${i.due ? itemHref(due(null)[0], true) : "#/hifz"}">${icon("repeat")}<div><small>${esc(t("hifz.todayTitle"))}</small><b>${esc(text)}</b><div class="progress light"><div style="width:${pct}%"></div></div></div>${i.streak ? `<span class="pct">${esc(t("hifz.streak", { n: i.streak }))}</span>` : icon("back", "chev")}</a>`;
    },
  };
}
