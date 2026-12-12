/* ===== دراسة جدوى رمضان (#/mawasim/jadwa) ومحاسبة اليوم والتدريب قبل رمضان (#/mawasim/hisab) ===== */
// Two pages under «بشريات مواسم الخير» (js/mawasim.js sets this module up and hands it its own tools):
//  - the study: Ramadan read as a venture that is studied before it is entered — its capital, its returns, what
//    wastes them, the preparation before it (a list the reader ticks), the plan of its days (with a khatma planner
//    and the dates of the odd nights) and what follows it. The frame is interface strings; the evidence under each
//    point is in data/mawasim.json (jadwa), copied from «لطائف المعارف» and «رياض الصالحين» by
//    scripts/build-mawasim.js, and is shown as on the other pages of the seasons (Arabic texts never translated: other
//    languages get the gist of each passage as an interface string and each hadith's place in the hadith reader);
//  - the reckoning: in Ramadan a sheet of the day's good deeds to tick, a grid of the month's days, and the tally of
//    the month with what is weakest, so that what remains of the month can make it up; before Ramadan the same sheet
//    is a training day («live today as if it were in Ramadan») and gives a readiness figure, from the latest training
//    days and the preparation list; in Shawwal it is the harvest of the month that ended.
// Nothing here is tied to a year: the stage (preparation, the month, its last ten nights, after it) comes from the
// Hijri calendar each time. What the reader ticks stays on the device (localStorage "jadwa"), a record per calendar
// day, so a change of the Hijri day adjustment moves the day numbers and not the records.

const DAY = 864e5;
const PAGES = 604, KH_DAYS = 29; // the Madinah Mushaf, over the shorter month so that a khatma is never left short
const ODD = [21, 23, 25, 27, 29];
const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
// The day's good deeds, in the order of the sheet. five = the five prayers, ticked one by one.
const DEEDS = [
  { id: "fast", icon: "moon" }, { id: "prayers", icon: "prayer", five: true }, { id: "quran", icon: "quran" }, { id: "qiyam", icon: "star" },
  { id: "adhkar", icon: "sun" }, { id: "sadaqa", icon: "heart" }, { id: "tongue", icon: "chat" }, { id: "dua", icon: "dua" }, { id: "birr", icon: "people" },
];
const PREP = ["dua", "tawba", "qada", "shaban", "quran", "fiqh", "plan", "train"];
const SECTIONS = ["idea", "returns", "risks", "prep", "days", "after"];
const TRAIN_MIN = 3, TRAIN_MAX = 7; // training days: after these the figure is reliable; the latest of these are counted
const HUB_DAYS = 60; // Home offers the training when Ramadan is within these days

export function setupJadwa(ctx) {
  const { view, $, esc, icon, t, num, sep, getLang, share, SITE, setHeader, setNav, hijri: HJ, catTitle, catById, LS, mw } = ctx;
  const T = (k, p) => esc(t(k, p));
  const isAr = () => getLang() === "ar";
  const stale = hash => location.hash !== hash;
  const pct = x => t("common.percent", { n: Math.round(x * 100) });
  const RAMADAN = mw.season("ramadan");

  // ---------- what is kept on the device ----------
  // log: a record per calendar day ("2027-02-10" → the deeds ticked; x = the day's excuse, 1 illness or travel,
  // 2 menses); prep: the preparation list ticked for one Ramadan (y = its Hijri year); kh: the khatmas planned.
  const S = Object.assign({ log: {}, prep: { y: 0, d: {} }, kh: 1 }, LS.get("jadwa", {}));
  const iso = ms => new Date(ms).toISOString().slice(0, 10); // days are UTC-noon stamps (js/hijri.js)
  function save() {
    const keep = iso(HJ.today() - 420 * DAY); for (const k of Object.keys(S.log)) if (k < keep) delete S.log[k];
    LS.set("jadwa", S);
  }

  // ---------- the stage ----------
  // prep: before Ramadan; run: its first twenty days; last: its last ten nights; after: Shawwal, when the month that
  // ended is still what the page is about. o = Ramadan's coming (running or next), y = the Hijri year of the Ramadan
  // the stage belongs to.
  function phase(now = HJ.today()) {
    const h = HJ.hijriOf(now), o = mw.occurrence(RAMADAN, now);
    if (o.in) return { k: o.day > 20 ? "last" : "run", y: o.y, o, now };
    return h.m === 10 ? { k: "after", y: h.y, o, now } : { k: "prep", y: o.y, o, now };
  }
  const monthText = (y, ph) => HJ.hijriText(y === ph.o.y ? ph.o.start : HJ.dayOf(y, 9, 1), { month: "long", year: "numeric" });
  const inRamadan = ms => HJ.hijriOf(ms).m === 9;
  const monthDays = y => Array.from({ length: HJ.lengthOf(y, 9) }, (_, i) => ({ d: i + 1, ms: HJ.dayOf(y, 9, i + 1) }));

  // ---------- counting ----------
  // What a day's record comes to, per deed [done, of]. In Ramadan the fast is owed unless the day has an excuse;
  // outside it a fast is voluntary and counts only when kept. With menses there is no prayer and no fast.
  function parts(r, ram) {
    const out = {};
    for (const d of DEEDS) {
      if (r.x === 2 && (d.id === "fast" || d.five || d.id === "qiyam")) continue;
      if (d.id === "fast" && (ram ? r.x : !r.fast)) continue;
      out[d.id] = d.five ? [PRAYERS.filter(p => r[p]).length, 5] : [r[d.id] ? 1 : 0, 1];
    }
    return out;
  }
  const sum = list => list.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
  const score = (r, ram) => sum(Object.values(parts(r, ram)));
  function tally(list, ram) {
    const per = {};
    for (const r of list) for (const [k, [x, y]] of Object.entries(parts(r, ram))) { per[k] ||= [0, 0]; per[k][0] += x; per[k][1] += y; }
    const all = sum(Object.values(per));
    return { per, all, ratio: all[1] ? all[0] / all[1] : 0 };
  }
  // The deeds logged least, weakest first.
  const weakest = per => DEEDS.filter(d => per[d.id] && per[d.id][0] < per[d.id][1]).sort((a, b) => per[a.id][0] / per[a.id][1] - per[b.id][0] / per[b.id][1]).slice(0, 3);
  const deedName = (d, ram) => t(d.id === "fast" && !ram ? "hisab.d.fastT" : d.id === "qiyam" && ram ? "jadwa.t.qiyam" : "hisab.d." + d.id); // Tarawih is of Ramadan only
  // The training days: the latest days logged before Ramadan, newest first.
  function trainingDays(now) {
    const list = [];
    for (let i = 0; i < 30 && list.length < TRAIN_MAX; i++) { const ms = now - i * DAY; if (inRamadan(ms)) break; const r = S.log[iso(ms)]; if (r) list.push(r); }
    return list;
  }
  // The preparation list of a Ramadan: a new Ramadan starts a new list; a training day logged ticks its own line.
  function prep(ph) {
    if (S.prep?.y !== ph.o.y) S.prep = { y: ph.o.y, d: {} };
    const d = { ...S.prep.d }; if (ph.k === "prep" && trainingDays(ph.now).length) d.train = 1;
    return { d, done: PREP.filter(k => d[k]).length, total: PREP.length };
  }
  // How ready the reader is: seven parts from the training days, three from the preparation list.
  function readiness(ph) {
    const list = trainingDays(ph.now), tl = tally(list, false), p = prep(ph);
    const value = list.length ? Math.round(100 * (0.7 * tl.ratio + 0.3 * p.done / p.total)) : null;
    return { n: list.length, tl, prep: p, value, level: value == null ? "none" : value >= 80 ? "high" : value >= 50 ? "mid" : "low" };
  }

  // ---------- the evidence ----------
  const D = () => mw.data(), J = () => mw.data().jadwa;
  const V = id => D().virtues.find(v => v.id === id);
  const H = id => J().h[id];
  const QT = id => J().quotes[id];
  const hadith = v => !v ? "" : `<div class="jd-ev">${mw.ar("rm-hadith", v.q ? `«${v.t}»` : v.t)}${mw.ar("rm-by", `${v.by} — ${v.src}`)}<p class="fadl-cite">— ${T("ramadan.riyad", { n: v.n })}</p>${mw.reader(v.h)}</div>`;
  // A passage of «لطائف المعارف»: readers of other languages get its gist first.
  const quote = (q, key) => !q ? "" : `<div class="jd-ev">${isAr() ? "" : `<p class="rm-p">${T(key)}</p>`}<blockquote class="rm-q" lang="ar" dir="rtl">${esc(q.t)}</blockquote>${mw.lataif(q)}</div>`;
  // The early Muslims' six months of asking to reach Ramadan and six of asking for its acceptance, with their dua
  // (the passage ends on the words that introduce the dua, so the two are always shown together).
  const salafDua = () => { const q = D().quotes; return `<div class="jd-ev">${isAr() ? `<blockquote class="rm-q" lang="ar" dir="rtl">${esc(q.salaf.t)}</blockquote>` : `<p class="rm-p">${T("ramadan.salafNote")}</p>`}${mw.ar("rm-dua sm", q.dua.t)}${isAr() ? "" : `<p class="rm-p">${T("ramadan.salafMeaning")}</p>`}${mw.lataif(q.dua)}</div>`; };
  const link = (href, ic, label, attr = "") => `<a class="g-ref" href="${href}"${attr}>${icon(ic)}<span>${esc(label)}</span>${icon("back", "flip")}</a>`;
  const chapter = id => { const c = catById.get(id); return c ? link(`#/cat/${c.id}`, "book", catTitle(c)) : ""; };
  const card = (ic, title, body) => `<article class="rm-card">${mw.head(ic, title)}${body}</article>`;
  const fold = (summary, body, cls = "") => `<details class="jd-row${cls ? " " + cls : ""}"><summary>${summary}</summary><div class="jd-body">${body}</div></details>`;
  const line = (ic, title, body) => fold(`${icon(ic)}<b>${esc(title)}</b>`, body);

  // ---------- the cards that lead here (the pages of the seasons) and Home's line ----------
  const hisabName = ph => ph.k === "prep" ? ["hisab.train", "hisab.trainSub"] : ph.k === "after" ? ["hisab.harvest", "hisab.harvestSub"] : ["hisab.title", "hisab.sub"];
  function cards() {
    const [name, sub] = hisabName(phase());
    const row = (href, ic, a, b) => `<a href="${href}"><div class="num">${icon(ic)}</div><div class="lbl">${T(a)}<span class="sub">${T(b)}</span></div>${icon("back", "chev")}</a>`;
    return `<div class="list jd-cards">${row("#/mawasim/jadwa", "journal", "jadwa.title", "jadwa.sub")}${row("#/mawasim/hisab", "check", name, sub)}</div>`;
  }
  // Home: in Ramadan, today's reckoning and how much of it is ticked; near Ramadan, the training and the readiness.
  function hubLine() {
    const ph = phase();
    if (ph.o.in) { const [a, b] = score(S.log[iso(ph.now)] || {}, true); return `<a class="hub-date jd-hub" href="#/mawasim/hisab">${icon("check")}<span>${T("hisab.title")}</span><small>${T("hisab.done", { n: a, total: b })}</small></a>`; }
    if (ph.k !== "prep" || ph.o.days > HUB_DAYS) return "";
    const r = readiness(ph);
    return `<a class="hub-date jd-hub" href="#/mawasim/hisab">${icon("check")}<span>${T("hisab.train")}</span>${r.value == null ? "" : `<small>${T("hisab.ready")} ${esc(pct(r.value / 100))}</small>`}</a>`;
  }

  // ---------- #/mawasim/jadwa: the study ----------
  const stageOf = ph => ph.k === "prep" ? "prep" : ph.k === "after" ? "after" : "days";
  function studyHero(ph) {
    const stage = ph.k === "prep" ? `${t("jadwa.stage.prep")}${sep()}${HJ.inDays(ph.o.days)}` : ph.k === "after" ? t("jadwa.stage.after")
      : `${t("jadwa.stage.run")}${sep()}${t("ramadan.dayN", { n: ph.o.day })}`;
    const fact = (k, v) => `<div><dt>${T(k)}</dt><dd>${esc(v)}</dd></div>`;
    return `<section class="hero rm-hero jd-hero">
        <div class="rm-info"><small>${T("jadwa.title")}</small><h2>${T("jadwa.project", { ramadan: monthText(ph.y, ph) })}</h2>${ph.k === "prep" ? `<p>${T("ramadan.firstDay", { date: HJ.gregText(ph.o.start) })}</p>` : ""}</div>
        <dl class="jd-facts">${fact("jadwa.duration", t("jadwa.durationV", { a: 29, b: 30 }))}${fact("jadwa.capital", t("jadwa.capitalV"))}${fact("jadwa.return", t("jadwa.returnV"))}</dl>
        <div class="hj-chips"><span class="hj-chip">${icon("pin")} ${T("jadwa.stage")}: ${esc(stage)}</span></div>
        ${mw.calcNote()}</section>`;
  }
  const secHead = (id, ph) => `<h2 class="section-title" id="jd-${id}">${T("jadwa.s." + id)}${stageOf(ph) === id ? ` <span class="badge good">${T("jadwa.here")}</span>` : ""}</h2><p class="rm-lead">${T("jadwa.i." + id)}</p>`;
  const sub = text => `<h3 class="jd-sub">${esc(text)}</h3>`;

  // The returns: a table of the deed and what it earns, each line opening on its evidence.
  function returnsHtml() {
    const six = D().seasons.sixShawwal?.h?.[0];
    const rows = [
      ["fast", "forgive", hadith(V("fast"))], ["qiyam", "forgive", hadith(V("qiyam"))],
      ["qadr", "qadr", mw.versesHtml(["97:1-5"]) + hadith(V("qadr")), { n: 83 }], ["reward", "reward", hadith(V("reward"))],
      ["iftar", "iftar", hadith(H("iftar"))], ["quran", "quran", hadith(H("harf"))], ["umrah", "umrah", hadith(V("umrah"))],
      ["kaffara", "kaffara", hadith(V("kaffara"))], ["rayyan", "rayyan", hadith(V("rayyan"))], ["six", "six", hadith(six) + quote(QT("thawban"), "jadwa.n.thawban")],
    ];
    return `<div class="jd-table"><div class="jd-th"><span>${T("jadwa.do")}</span><span>${T("jadwa.return")}</span></div>
      ${rows.map(([r, g, body, p]) => fold(`<span class="jd-do">${T("jadwa.r." + r)}</span><span class="jd-get">${T("jadwa.g." + g, p)}</span>`, body, "two")).join("")}</div>`;
  }
  const risksHtml = () => `<div class="jd-rows">
      ${line("chat", t("jadwa.k.zur"), hadith(H("zur")))}${line("volume", t("jadwa.k.rafath"), hadith(H("rafath")))}
      ${line("food", t("jadwa.k.empty"), quote(QT("rubba"), "jadwa.n.rubba"))}${line("people", t("jadwa.k.muflis"), hadith(H("muflis")))}
      ${line("bell", t("jadwa.k.mahrum"), quote(QT("minbar"), "jadwa.n.minbar"))}</div>`;
  // The preparation list: each line is ticked by its box and opens on its evidence and on where it leads in the app.
  function prepHtml(ph) {
    const p = prep(ph), shaban = D().seasons.shaban?.h?.[0];
    const body = {
      dua: salafDua() + link("#/mawasim/ramadan", "moon", t("ramadan.duaTitle")),
      tawba: mw.versesHtml(["39:53"]) + hadith(H("tawba")) + chapter(129),
      qada: mw.versesHtml(["2:185"]),
      shaban: hadith(shaban) + quote(QT("tamrin"), "jadwa.n.tamrin") + link("#/mawasim/shaban", "moon", mw.title(mw.season("shaban"))),
      quran: quote(QT("qurra"), "jadwa.n.qurra") + link("#/quran", "quran", t("nav.quran")),
      fiqh: hadith(H("fiqh")) + `<p class="jd-cap">${T("jadwa.books")}</p>` + J().books.map(([id, s, ar, en, heading]) => link(`#/kutub/${id}/${s}`, "kutub", isAr() ? `${ar}: ${heading}` : en)).join(""),
      plan: link("#/mawasim/jadwa", "calendar", t("jadwa.s.days"), ' data-go="days"'),
      train: link("#/mawasim/hisab", "check", t("hisab.train")),
    };
    const task = k => `<div class="jd-task${p.d[k] ? " on" : ""}" data-p="${k}"><button class="jd-check" type="button" role="checkbox" aria-checked="${p.d[k] ? "true" : "false"}" aria-label="${T("jadwa.p." + k)}">${icon("check")}</button>
        ${fold(`<span class="jd-tl"><b>${T("jadwa.p." + k)}</b><span class="sub">${T("jadwa.p." + k + "Hint")}</span></span>`, body[k])}</div>`;
    return `<article class="rm-card">${quote(QT("zar"), "jadwa.n.zar")}</article>
      <div class="progress-row jd-prog"><span id="jd-prep-n">${T("jadwa.prepDone", { n: p.done, total: p.total })}</span><div class="progress"><div id="jd-prep-bar" style="width:${Math.round(100 * p.done / p.total)}%"></div></div></div>
      <div class="jd-rows jd-tasks">${PREP.map(task).join("")}</div>
      ${sub(t("jadwa.cautions"))}
      <div class="jd-rows">${line("bell", t("jadwa.c.noPre"), hadith(H("noPre")))}${line("moon", t("jadwa.c.ruya"), hadith(H("ruya")))}</div>`;
  }
  // The khatma planner: pages a day and with each prayer, and in the month where today's portion ends.
  function khatmaHtml(ph) {
    const k = [1, 2, 3].includes(S.kh) ? S.kh : 1, perDay = Math.ceil(PAGES * k / KH_DAYS), day = ph.o.in ? ph.o.day : 0;
    const from = (perDay * Math.max(0, day - 1)) % PAGES + 1, upto = (Math.min(PAGES * k, perDay * day) - 1) % PAGES + 1;
    return `${mw.head("quran", t("jadwa.d.khatma"))}
      <div class="jd-kh-pick"><span>${T("jadwa.kh.count")}</span><div class="chips">${[1, 2, 3].map(n => `<button class="chip${n === k ? " on" : ""}" type="button" data-kh="${n}" aria-pressed="${n === k}">${esc(num(n))}</button>`).join("")}</div></div>
      <div class="jd-kh-out"><div><b>${esc(num(perDay))}</b><span>${T("jadwa.kh.perDay")}</span></div><div><b>${esc(num(Math.ceil(perDay / 5)))}</b><span>${T("jadwa.kh.perPrayer")}</span></div></div>
      <p class="fadl-cite">${T("jadwa.kh.note", { pages: PAGES, days: KH_DAYS })}</p>
      ${day ? link(`#/mushaf/tajweed/${from}`, "quran", t("jadwa.kh.today", { n: day, page: upto })) : link("#/quran", "quran", t("jadwa.kh.open"))}`;
  }
  // The odd nights of the last ten: a night comes before its day, so night 21 begins at the sunset of the 20th.
  const nightsHtml = ph => `<p class="jd-cap">${T("jadwa.l.nights", { ramadan: monthText(ph.o.y, ph) })}</p><ul class="jd-nights">${ODD.map(n => { const ms = HJ.dayOf(ph.o.y, 9, n - 1); return ms == null ? "" : `<li><b>${T("jadwa.l.night", { n })}</b><span>${T("jadwa.l.eve", { date: HJ.gregText(ms, { weekday: "long", day: "numeric", month: "long" }) })}</span></li>`; }).join("")}</ul><p class="fadl-cite">${T("ramadan.calcNote")}</p>`;
  function daysHtml(ph) {
    const iftarDua = J().d.map(id => mw.dhikrHtml(id)).join("");
    return `${sub(t("jadwa.d.day"))}
      <div class="jd-rows">
        ${line("dawn", t("jadwa.t.suhur"), hadith(H("suhur")))}${line("moon", t("jadwa.t.fast"), quote(QT("jabir"), "jadwa.n.jabir") + hadith(H("rafath")))}
        ${line("quran", t("jadwa.t.quran"), hadith(V("jood")) + quote(QT("zuhri"), "jadwa.n.zuhri"))}${line("dusk", t("jadwa.t.iftar"), hadith(H("tajil")) + hadith(H("rutab")) + iftarDua)}
        ${line("food", t("jadwa.t.feed"), hadith(H("iftar")))}${line("star", t("jadwa.t.qiyam"), hadith(V("qiyam")))}</div>
      <article class="rm-card jd-kh" id="jd-kh">${khatmaHtml(ph)}</article>
      ${sub(t("hijri.ev.lastTen"))}
      <div class="jd-rows">
        ${line("star", t("ramadan.v.lastTen"), hadith(V("lastTen")))}${line("kaaba", t("jadwa.l.itikaf"), hadith(H("itikaf")))}
        ${line("moon", t("jadwa.l.witr"), hadith(H("witr")) + nightsHtml(ph))}${line("dua", t("ramadan.qadrDua"), hadith(D().qadrDua))}</div>
      ${sub(t("jadwa.d.close"))}
      <article class="rm-card">${quote(QT("khitam"), "jadwa.n.khitam")}</article>
      ${card("star", t("jadwa.takbir"), mw.versesHtml(["2:185"]))}
      ${link("#/mawasim/hisab", "check", t(hisabName(ph)[0]))}`;
  }
  const afterHtml = () => {
    const six = D().seasons.sixShawwal?.h?.[0];
    return `${card("moon", t("jadwa.r.six"), hadith(six) + link("#/mawasim/sixShawwal", "moon", mw.title(mw.season("sixShawwal"))))}
      ${card("heart", t("jadwa.a.accept"), salafDua())}
      ${card("repeat", t("jadwa.a.keep"), quote(QT("qabul"), "jadwa.n.qabul") + quote(QT("ajal"), "jadwa.n.ajal") + (isAr() ? "" : mw.versesHtml(["15:99"])))}`; // the verse al-Hasan recited: its meaning from the reader's translation
  };
  const studyHtml = ph => `${secHead("idea", ph)}${mw.versesHtml(["35:29-30"])}
      <article class="rm-card">${quote(QT("tijara"), "jadwa.n.tijara")}</article>
      ${card("star", t("jadwa.h.ghabn"), hadith(H("ghabn")))}
      <article class="rm-card">${quote(QT("midmar"), "jadwa.n.midmar")}</article>
      ${secHead("returns", ph)}${returnsHtml()}
      ${secHead("risks", ph)}${risksHtml()}
      ${secHead("prep", ph)}${prepHtml(ph)}
      ${secHead("days", ph)}${daysHtml(ph)}
      ${secHead("after", ph)}${afterHtml()}`;

  async function study() {
    setNav("more"); const hash = location.hash, ph = phase();
    setHeader(t("jadwa.title"), { back: true, actions: `<button class="icon-btn" id="jd-send" aria-label="${T("common.share")}">${icon("share")}</button>` });
    view.innerHTML = `${studyHero(ph)}
      <p class="rm-lead jd-lead">${T("jadwa.lead")}</p>
      <div class="chips jd-nav">${SECTIONS.map(id => `<button class="chip${stageOf(ph) === id ? " on" : ""}" type="button" data-go="${id}">${T("jadwa.s." + id)}</button>`).join("")}</div>
      <div id="jd-body"><div class="empty"><div class="spinner"></div><div>${T("common.loading")}</div></div></div>
      <p class="source-note">${T("ramadan.source")}</p>`;
    $("#jd-send").onclick = () => share(t("jadwa.title"), `${t("jadwa.title")}\n${t("jadwa.sub")}\n\n— ${t("app.name")}\n${SITE}#/mawasim/jadwa`);
    const box = $("#jd-body");
    const go = id => document.getElementById("jd-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    $(".jd-nav").onclick = box.onclick = e => {
      const to = e.target.closest("[data-go]"); if (to) { e.preventDefault(); go(to.dataset.go); return; }
      const kh = e.target.closest("[data-kh]"); if (kh) { S.kh = Number(kh.dataset.kh); save(); $("#jd-kh").innerHTML = khatmaHtml(ph); $(`#jd-kh [data-kh="${S.kh}"]`)?.focus(); return; }
      const tick = e.target.closest(".jd-check"); if (!tick) return;
      // A line of the preparation list is ticked or cleared; the training line clears only when no training day is logged.
      const row = tick.closest(".jd-task"), k = row.dataset.p; prep(ph);
      if (S.prep.d[k]) delete S.prep.d[k]; else S.prep.d[k] = 1;
      save(); const p = prep(ph);
      row.classList.toggle("on", !!p.d[k]); tick.setAttribute("aria-checked", p.d[k] ? "true" : "false");
      $("#jd-prep-n").textContent = t("jadwa.prepDone", { n: p.done, total: p.total }); $("#jd-prep-bar").style.width = Math.round(100 * p.done / p.total) + "%";
    };
    try { await mw.load(); } catch (e) {
      if (stale(hash)) return;
      box.innerHTML = `<div class="empty">${icon("download")}<div>${T(!navigator.onLine || e instanceof TypeError ? "offline.needOnce" : "common.loadFailed")}</div><br><button class="btn" id="retry">${T("common.retry")}</button></div>`;
      $("#retry").onclick = () => study(); return;
    }
    if (stale(hash)) return;
    box.innerHTML = studyHtml(ph); mw.wire(box, hash);
  }

  // ---------- #/mawasim/hisab: the day's reckoning, the training before Ramadan, the harvest after it ----------
  // The nearest day whose fast is sunnah (Monday, Thursday, the white days), for a training fast; none in the day or
  // two before Ramadan.
  function fastHint(ph) {
    const near = ["monThu", "white"].map(id => mw.occurrence(mw.season(id), ph.now)).filter(Boolean).map(o => ({ s: o.s, ms: Math.max(o.start, ph.now) })).sort((a, b) => a.ms - b.ms)[0];
    if (ph.o.days <= 2 || !near || near.ms > ph.o.start - 3 * DAY) return ph.o.days <= 7 ? `<p class="jd-hint">${icon("bell")}<span>${T("hisab.noFast")}</span></p>` : "";
    return `<a class="jd-hint" href="#/mawasim/${near.s.id}">${icon("moon")}<span>${T("hisab.fastDay", { day: `${mw.title(near.s)}${sep()}${near.ms === ph.now ? t("prayer.today") : HJ.gregText(near.ms, { weekday: "long", day: "numeric", month: "long" })}` })}</span></a>`;
  }
  function hisab() {
    setNav("more"); const hash = location.hash, ph = phase(), ram = ph.k !== "prep", names = hisabName(ph);
    setHeader(t(names[0]), { back: true });
    // The days on offer: the month's days in and after Ramadan; before it, today and the six days before it.
    const days = ram ? monthDays(ph.y) : Array.from({ length: 7 }, (_, i) => ({ ms: ph.now - (6 - i) * DAY })).filter(x => !inRamadan(x.ms));
    let sel = Math.min(days[days.length - 1].ms, ph.now); // the day whose sheet is open: today, or the month's last day once it has ended
    view.innerHTML = `<section class="hero rm-hero" id="hs-hero"></section>
      <p class="rm-lead jd-lead">${T(ph.k === "after" ? "hisab.harvestSub" : ram ? "hisab.lead" : "hisab.simLead")}</p>
      ${ram ? "" : fastHint(ph)}
      <div class="hs-grid${ram ? "" : " week"}" id="hs-grid"></div>
      <article class="rm-card hs-sheet" id="hs-sheet"></article>
      <h2 class="section-title">${T(ram ? "hisab.stats" : "hisab.ready")}</h2>
      <article class="rm-card hs-stats" id="hs-stats"></article>
      <div id="hs-notes"></div>
      <div class="list rm-links">
        <a href="#/mawasim/jadwa"><div class="num">${icon("journal")}</div><div class="lbl">${T("jadwa.title")}<span class="sub">${T("jadwa.sub")}</span></div>${icon("back", "chev")}</a>
        ${ph.k === "after" ? `<a href="#/mawasim/sixShawwal"><div class="num">${icon("moon")}</div><div class="lbl">${T("hijri.ev.sixShawwal")}</div>${icon("back", "chev")}</a>` : ""}
        <a href="#/mawasim"><div class="num">${icon("moon")}</div><div class="lbl">${T("mawasim.title")}</div>${icon("back", "chev")}</a></div>
      <p class="source-note">${T("hisab.private")}</p>
      <div class="more-row"><button class="btn ghost small" id="hs-reset" type="button">${icon("trash")} ${T("hisab.reset")}</button></div>`;
    const open = x => x.ms <= ph.now, records = () => days.filter(x => open(x) && S.log[iso(x.ms)]).map(x => S.log[iso(x.ms)]);
    const bar = (a, b) => `<div class="progress"><div style="width:${b ? Math.round(100 * a / b) : 0}%"></div></div>`;
    const statRows = (per, mode) => DEEDS.filter(d => per[d.id]).map(d => `<div class="hs-stat">${icon(d.icon)}<span>${esc(deedName(d, mode))}</span><b>${T("hisab.done", { n: per[d.id][0], total: per[d.id][1] })}</b>${bar(...per[d.id])}</div>`).join("");

    function drawHero() {
      if (!ram) {
        const r = readiness(ph);
        $("#hs-hero").innerHTML = `<div class="rm-top">${mw.ring(r.value == null ? 0 : r.value / 100, r.value == null ? icon("check") : `<b>${esc(pct(r.value / 100))}</b>`)}
            <div class="rm-info"><small>${T("hisab.ready")}</small><h2 class="hs-verdict">${T("hisab.ready." + r.level)}</h2><p>${T("ramadan.hubLeft", { n: ph.o.days })}</p></div></div>`;
        return;
      }
      const recs = records(), tl = tally(recs, true), passed = days.filter(open).length, left = days.length - passed;
      $("#hs-hero").innerHTML = `<div class="rm-top">${mw.ring(tl.ratio, `<b>${esc(pct(tl.ratio))}</b>`)}
          <div class="rm-info"><small>${T("hisab.overall")}</small><h2>${ph.k === "after" ? esc(monthText(ph.y, ph)) : T("ramadan.dayN", { n: ph.o.day })}</h2><p>${T("hisab.logged", { n: recs.length, total: passed })}</p></div></div>
        ${left ? `<div class="hj-chips"><span class="hj-chip">${icon("calendar")} ${T("hisab.left", { n: left })}</span>${ph.k === "last" ? `<span class="hj-chip">${icon("star")} ${T("hijri.ev.lastTen")}</span>` : ""}</div>` : ""}`;
    }
    // The grid: a cell a day, darker the fuller its record; the days to come are closed.
    function drawGrid() {
      $("#hs-grid").innerHTML = days.map(x => {
        const r = S.log[iso(x.ms)], [a, b] = r ? score(r, ram) : [0, 0], lvl = !r ? 0 : !b ? 1 : 1 + Math.min(3, Math.floor(3 * a / b));
        const name = x.d ? num(x.d) : HJ.gregText(x.ms, { weekday: "short" });
        return `<button class="hs-cell l${lvl}${x.ms === sel ? " sel" : ""}${x.ms === ph.now ? " now" : ""}${r?.x ? " x" : ""}" type="button" data-ms="${x.ms}"${open(x) ? "" : " disabled"} aria-pressed="${x.ms === sel}" aria-label="${esc(x.d ? t("ramadan.dayN", { n: x.d }) : HJ.gregText(x.ms))}"><b>${esc(name)}</b>${x.d ? "" : `<span>${esc(num(new Date(x.ms).getUTCDate()))}</span>`}</button>`;
      }).join("");
    }
    // The sheet of the open day: its deeds to tick, the five prayers one by one, the day's excuse, and what it comes to.
    function drawSheet() {
      const r = S.log[iso(sel)] || {}, x = days.find(k => k.ms === sel), i = days.indexOf(x), [a, b] = score(r, ram);
      const off = d => r.x === 2 && (d.id === "fast" || d.five || d.id === "qiyam") || (ram && d.id === "fast" && r.x);
      const row = d => d.five
        ? `<div class="hs-row five${off(d) ? " off" : ""}">${icon(d.icon)}<span class="hs-lbl">${esc(deedName(d, ram))}</span><div class="hs-five">${PRAYERS.map(p => `<button class="hs-p${r[p] ? " on" : ""}" type="button" data-k="${p}" role="checkbox" aria-checked="${r[p] ? "true" : "false"}"${off(d) ? " disabled" : ""}>${T("prayer." + p)}</button>`).join("")}</div></div>`
        : `<button class="hs-row${r[d.id] ? " on" : ""}${off(d) ? " off" : ""}" type="button" data-k="${d.id}" role="checkbox" aria-checked="${r[d.id] ? "true" : "false"}"${off(d) ? " disabled" : ""}><span class="hs-box">${icon("check")}</span>${icon(d.icon)}<span class="hs-lbl">${esc(deedName(d, ram))}</span>${d.id === "fast" && !ram ? `<span class="badge">${T("hisab.optional")}</span>` : ""}</button>`;
      const excuses = ram ? [[0, "hisab.ex.none"], [1, "hisab.ex.travel"], [2, "hisab.ex.hayd"]] : [[0, "hisab.ex.none"], [2, "hisab.ex.hayd"]];
      $("#hs-sheet").innerHTML = `<div class="hs-head">
          <button class="icon-btn" type="button" data-step="-1" aria-label="${T("hisab.prevDay")}"${i > 0 ? "" : " disabled"}>${icon("back", "dir")}</button>
          <div><b>${x.d ? T("ramadan.dayN", { n: x.d }) : T("hisab.trainDay")}</b><span>${esc(HJ.gregText(sel, { weekday: "long", day: "numeric", month: "long" }))}${sel === ph.now ? ` ${icon("pin")}` : ""}</span></div>
          <button class="icon-btn" type="button" data-step="1" aria-label="${T("hisab.nextDay")}"${i < days.length - 1 && days[i + 1].ms <= ph.now ? "" : " disabled"}>${icon("back", "flip")}</button></div>
        <div class="hs-list">${DEEDS.map(row).join("")}</div>
        <div class="hs-ex"><span>${T(ram ? "hisab.excuse" : "hisab.excuseT")}</span><div class="chips">${excuses.map(([v, k]) => `<button class="chip${(r.x || 0) === v ? " on" : ""}" type="button" data-x="${v}" aria-pressed="${(r.x || 0) === v}">${T(k)}</button>`).join("")}</div></div>
        ${ram && r.x ? `<p class="fadl-cite">${T("hisab.exNote")}</p>` : ""}
        <div class="progress-row"><span>${T("hisab.done", { n: a, total: b })}</span>${bar(a, b)}</div>`;
    }
    function drawStats() {
      if (!ram) {
        const r = readiness(ph), weak = weakest(r.tl.per);
        $("#hs-stats").innerHTML = `${r.n ? statRows(r.tl.per, false) : `<p class="rm-p">${T("hisab.ready.none")}</p>`}
          <a class="hs-stat link" href="#/mawasim/jadwa">${icon("list")}<span>${T("hisab.prepList")}</span><b>${T("hisab.done", { n: r.prep.done, total: r.prep.total })}</b>${bar(r.prep.done, r.prep.total)}</a>
          ${weak.length ? `<p class="rm-p hs-weak"><b>${T("hisab.weak")}:</b> ${esc(weak.map(d => deedName(d, false)).join(sep()))}</p>` : ""}
          <p class="fadl-cite">${T("hisab.readyNote", { n: r.n, min: TRAIN_MIN })}</p>`;
        return;
      }
      const recs = records(), tl = tally(recs, true), passed = days.filter(open), missed = passed.filter(x => x.ms < ph.now && !S.log[iso(x.ms)]).length, left = days.length - passed.length;
      const owed = recs.filter(r => r.x).length, weak = weakest(tl.per);
      $("#hs-stats").innerHTML = !recs.length ? `<p class="rm-p">${T("hisab.noLog")}</p>` : `${statRows(tl.per, true)}
        ${missed ? `<p class="rm-p">${T("hisab.missed", { n: missed })}</p>` : ""}
        ${owed ? `<p class="rm-p">${T("hisab.qada", { n: owed })}</p>` : ""}
        ${weak.length ? (left ? `<div class="hs-catch">${mw.head("bell", t("hisab.catch"))}<p class="rm-p">${T("hisab.catchText", { deeds: weak.map(d => deedName(d, true)).join(sep()) })}</p></div>` : `<p class="rm-p hs-weak"><b>${T("hisab.weak")}:</b> ${esc(weak.map(d => deedName(d, true)).join(sep()))}</p>`) : `<p class="rm-p">${T("hisab.allGood")}</p>`}`;
    }
    const draw = () => { drawHero(); drawGrid(); drawSheet(); drawStats(); };
    draw();

    $("#hs-grid").onclick = e => { const b = e.target.closest("[data-ms]"); if (!b || b.disabled) return; sel = Number(b.dataset.ms); drawGrid(); drawSheet(); $(`#hs-grid [data-ms="${sel}"]`)?.focus(); };
    $("#hs-sheet").onclick = e => {
      const b = e.target.closest("[data-k],[data-x],[data-step]"); if (!b || b.disabled) return;
      if (b.dataset.step) { const i = days.findIndex(x => x.ms === sel) + Number(b.dataset.step); if (days[i] && days[i].ms <= ph.now) { sel = days[i].ms; drawGrid(); drawSheet(); $(`#hs-sheet [data-step="${b.dataset.step}"]:not([disabled])`)?.focus(); } return; }
      const key = iso(sel), r = S.log[key] || {};
      if (b.dataset.x != null) { const v = Number(b.dataset.x); if (v) r.x = v; else delete r.x; if (v && ram) delete r.fast; if (v === 2) { delete r.fast; delete r.qiyam; for (const p of PRAYERS) delete r[p]; } }
      else if (r[b.dataset.k]) delete r[b.dataset.k]; else r[b.dataset.k] = 1;
      if (Object.keys(r).length) S.log[key] = r; else delete S.log[key];
      save(); draw();
      $(b.dataset.x != null ? `#hs-sheet [data-x="${b.dataset.x}"]` : `#hs-sheet [data-k="${b.dataset.k}"]`)?.focus();
    };
    $("#hs-reset").onclick = () => {
      if (!confirm(t("hisab.resetAsk"))) return;
      if (ram) for (const x of days) delete S.log[iso(x.ms)];
      else for (const k of Object.keys(S.log)) if (!inRamadan(Date.parse(k + "T12:00:00Z"))) delete S.log[k];
      save(); draw();
    };

    // Under the tally: looking to what one has sent ahead, what counts in the end, and the evidence of each deed.
    mw.load().then(() => {
      if (stale(hash)) return; const box = $("#hs-notes"); if (!box) return;
      const ev = { fast: hadith(V("fast")), prayers: hadith(V("kaffara")), quran: hadith(H("harf")), qiyam: hadith(V("qiyam")), adhkar: chapter(27), sadaqa: hadith(V("jood")) + hadith(H("iftar")),
        tongue: hadith(H("zur")) + hadith(H("rafath")), dua: hadith(H("tawba")) + chapter(129), birr: hadith(H("rahim")) };
      box.innerHTML = `${mw.versesHtml(["59:18"])}
        ${ram ? "" : `<article class="rm-card">${quote(QT("tamrin"), "jadwa.n.tamrin")}</article>`}
        <article class="rm-card">${quote(QT("muawwal"), "hisab.n.muawwal")}</article>
        <h2 class="section-title">${T("jadwa.evidence")}</h2>
        <div class="jd-rows">${DEEDS.map(d => line(d.icon, deedName(d, true), ev[d.id])).join("")}</div>`;
      mw.wire(box, hash);
    }).catch(() => {});
  }

  const render = parts => parts[0] === "hisab" ? hisab() : study();
  return { render, cards, hubLine };
}
