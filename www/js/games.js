/* ===== ألعاب تعليمية في ركن الأطفال (#/kids/games) ===== */
// Five short games that ask about what the corner already teaches (data/guide.json `games`, scripts/guide-games.js):
//   order    tap shuffled cards in their right order (the pillars, the steps of wudu and the prayer, the prophets);
//   match    a memory game: each prophet and the subtitle of his story are a pair;
//   next     «which verse comes next?» in a short surah, its verses copied whole from the Mushaf text;
//   quiz     ten questions drawn from the quizzes of the units and the stories, three wrong answers end the round;
//   letters  find an Arabic letter among the letters that look like it.
// Each game keeps its best result as stars (0 to 3) beside those of the quizzes: LS "guide".stars["g.<game>"].
// The page belongs to js/guide.js, which hands over its texts (tx), its data and its helpers.

const GAMES = [["order", "list"], ["match", "layers"], ["next", "quran"], ["quiz", "chat"], ["letters", "search"]];
const MAX = 3;
const cap = s => s[0].toUpperCase() + s.slice(1);
const shuffle = a => { for (let j = a.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [a[j], a[r]] = [a[r], a[j]]; } return a; };
// A shuffle that never hands back the right order itself.
const mixed = n => { const a = Array.from({ length: n }, (_, i) => i); do shuffle(a); while (n > 1 && a.every((x, i) => x === i)); return a; };
// Stars for a game with no way to lose: by the mistakes made.
const grade = mistakes => mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;

export function setupGames(c) {
  const { view, $, esc, icon, t, num, sep, tx, rich, state, save, stale, setHeader, setNav, loading, failed, load, data, surah, starRow, note } = c;
  const starsOf = id => Math.min(MAX, state.stars["g." + id] || 0);
  const total = () => ({ got: GAMES.reduce((n, [id]) => n + starsOf(id), 0), total: GAMES.length * MAX });
  const name = id => tx("ui.g" + cap(id)), sub = id => tx(`ui.g${cap(id)}Sub`);
  const later = (hash, fn, ms) => setTimeout(() => { if (!stale(hash)) fn(); }, ms);

  // ---------- the list of games ----------
  async function home() {
    setNav("more"); setHeader(t("kids.title"), { back: true }); const hash = location.hash; view.innerHTML = loading();
    try { await load(); } catch (e) { if (!stale(hash)) failed(e, home); return; }
    if (stale(hash)) return;
    setHeader(tx("ui.games"), { back: true }); const all = total();
    view.innerHTML = `${note()}
      <div class="g-unit-head c5"><div class="ic">${icon("game")}</div><div><small>${esc(tx("ui.gamesCount", { n: GAMES.length }))}${sep()}${esc(tx("ui.stars", { n: all.got, total: all.total }))}</small><h2>${esc(tx("ui.games"))}</h2><p>${esc(tx("ui.gamesIntro"))}</p></div></div>
      <div class="g-units gm-list">${GAMES.map(([id, ic], i) => `<a class="g-unit c${i % 6}" href="#/kids/games/${id}"><div class="ic">${icon(ic)}</div>
        <div class="g-unit-t"><b>${esc(name(id))}</b><span>${esc(sub(id))}</span></div>${starRow(starsOf(id), MAX)}</a>`).join("")}</div>
      <div class="tj-nav g-nav"><a class="btn ghost" href="#/kids">${icon("back", "dir")} ${esc(t("kids.title"))}</a><a class="btn ghost" href="#/kids/qasas">${esc(tx("ui.stories"))} ${icon("back", "flip")}</a></div>`;
  }

  // ---------- one game ----------
  async function open(id) {
    setNav("more"); setHeader(t("kids.title"), { back: true }); const hash = location.hash; view.innerHTML = loading();
    try { await load(); } catch (e) { if (!stale(hash)) failed(e, () => open(id)); return; }
    if (stale(hash)) return;
    const i = GAMES.findIndex(g => g[0] === id); if (i < 0) { location.replace("#/kids/games"); return; }
    setHeader(name(id), { back: true });
    view.innerHTML = `<div class="g-unit-head c${i % 6}"><div class="ic">${icon(GAMES[i][1])}</div><div class="g-unit-t"><h2>${esc(name(id))}</h2><p>${esc(sub(id))}</p></div><span id="gm-best">${starRow(starsOf(id), MAX)}</span></div>
      <section class="g-sec gm" id="gm" aria-live="polite"></section>
      <div class="tj-nav g-nav gm-nav"><a class="btn ghost" href="#/kids/games">${icon("back", "dir")} ${esc(tx("ui.gAll"))}</a><a class="btn ghost" href="#/kids">${esc(t("kids.title"))} ${icon("back", "flip")}</a></div>${note()}`;
    PLAY[id]({ box: $("#gm"), hash, G: data().games });
  }
  // The end of a round: its stars (the best are kept), a line about it, and the way on.
  function finish(box, id, stars, line, again, { lost = false, before = "", extra = "" } = {}) {
    if (stars > starsOf(id)) { state.stars["g." + id] = stars; save(); }
    const best = $("#gm-best"); if (best) best.innerHTML = starRow(starsOf(id), MAX);
    box.innerHTML = `${before}<div class="g-result">${starRow(stars, MAX)}<b>${esc(tx(lost ? "ui.gOver" : "ui.gWin"))}</b>${line ? `<span>${esc(line)}</span>` : ""}</div>
      <div class="more-row g-row"><button class="btn" id="gm-again">${icon("reset")} ${esc(tx("ui.gAgain"))}</button>${extra}</div>`;
    $("#gm-again").onclick = again; box.scrollIntoView({ block: "nearest" });
  }
  const counter = (key, n) => { const el = $("#gm-m"); if (el) el.textContent = tx(key, { n }); };
  const shake = b => { b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); setTimeout(() => b.classList.remove("shake"), 450); };

  const PLAY = {
    // ----- رتّب: the cards of a set, tapped from the first to the last -----
    order({ box, hash, G }) {
      const title = o => tx("ui.set" + cap(o.id));
      const pick = () => {
        box.innerHTML = `<h3><span>${esc(tx("ui.gPick"))}</span></h3><div class="g-opts">${G.order.map(o => `<button class="g-opt" data-id="${o.id}">${esc(title(o))}</button>`).join("")}</div>`;
        box.querySelectorAll("[data-id]").forEach(b => { b.onclick = () => start(G.order.find(o => o.id === b.dataset.id)); });
      };
      const start = o => {
        // The items in their right order: the lines of a list of the lessons, or some of the stories (their order kept).
        const items = o.list ? tx(o.list).split("\n")
          : shuffle(o.stories.map((_, i) => i)).slice(0, o.pick).sort((a, b) => a - b).map(i => tx(`s.${o.stories[i]}.t`));
        let at = 0, mistakes = 0;
        box.innerHTML = `<h3><span>${esc(title(o))}</span></h3><p class="gm-hint">${esc(tx("ui.gOrderSub"))}</p>
          <ol class="gm-done" id="gm-done"></ol>
          <div class="g-opts" id="gm-cards">${mixed(items.length).map(i => `<button class="g-opt gm-card" data-i="${i}">${rich(items[i])}</button>`).join("")}</div>
          <div class="gm-bar"><span id="gm-m">${esc(tx("ui.gMistakes", { n: 0 }))}</span><button class="btn small ghost" id="gm-other">${esc(tx("ui.gPick"))}</button></div>`;
        $("#gm-other").onclick = pick;
        const row = (x, i) => `<li><b class="gm-no">${esc(num(i + 1))}</b><span>${rich(x)}</span></li>`;
        box.querySelectorAll(".gm-card").forEach(b => { b.onclick = () => {
          if (Number(b.dataset.i) !== at) { mistakes++; counter("ui.gMistakes", mistakes); shake(b); return; }
          $("#gm-done").insertAdjacentHTML("beforeend", row(items[at], at)); b.remove(); at++;
          if (at === items.length) finish(box, "order", grade(mistakes), tx("ui.gMistakes", { n: mistakes }), () => start(o),
            { before: `<h3><span>${esc(title(o))}</span></h3><ol class="gm-done">${items.map(row).join("")}</ol>`, extra: `<button class="btn ghost" id="gm-other">${esc(tx("ui.gPick"))}</button>` });
          if (at === items.length) $("#gm-other").onclick = pick;
        }; });
      };
      pick();
    },

    // ----- لعبة الذاكرة: two cards at a time; a prophet and the subtitle of his story stay open -----
    match({ box, hash, G }) {
      const start = () => {
        const cards = shuffle(shuffle(data().stories.slice()).slice(0, G.pairs).flatMap(s => [{ id: s.id, kind: "a", text: tx(`s.${s.id}.t`) }, { id: s.id, kind: "b", text: tx(`s.${s.id}.s`) }]));
        let open = [], found = 0, tries = 0, busy = false;
        box.innerHTML = `<div class="gm-grid">${cards.map((x, i) => `<button class="gm-flip ${x.kind}" data-i="${i}" aria-label="${esc(num(i + 1))}"><span class="gm-back">${icon("star-f")}</span><span class="gm-face">${esc(x.text)}</span></button>`).join("")}</div>
          <div class="gm-bar"><span id="gm-m">${esc(tx("ui.gTries", { n: 0 }))}</span></div>`;
        const show = (b, on) => { b.classList.toggle("open", on); b.setAttribute("aria-label", on ? cards[b.dataset.i].text : num(Number(b.dataset.i) + 1)); };
        box.querySelectorAll(".gm-flip").forEach(b => { b.onclick = () => {
          if (busy || b.classList.contains("open") || b.classList.contains("found")) return;
          show(b, true); open.push(b); if (open.length < 2) return;
          tries++; counter("ui.gTries", tries);
          const [x, y] = open; open = [];
          if (cards[x.dataset.i].id === cards[y.dataset.i].id) {
            x.classList.add("found"); y.classList.add("found"); found++;
            // Twelve cards can be cleared in six tries; a good memory needs a few more.
            if (found === G.pairs) later(hash, () => finish(box, "match", tries <= G.pairs + 4 ? 3 : tries <= G.pairs + 8 ? 2 : 1, tx("ui.gTries", { n: tries }), start), 700);
          } else { busy = true; later(hash, () => { show(x, false); show(y, false); busy = false; }, 1100); }
        }; });
      };
      start();
    },

    // ----- ما الآية التالية؟: a short surah recited verse by verse; the answers are verses of the same surah -----
    next({ box, hash, G }) {
      // G.surahs: [surah, its number of verses]; the whole surah is among the verses of the data.
      const of = s => data().verses[`${s}:1-${G.surahs.find(x => x[0] === s)[1]}`];
      const block = (v, n) => `<p class="g-aya gm-surah" lang="ar" dir="rtl">﴿${v.slice(0, n).map((a, i) => `${esc(a)} <span class="g-n">${esc(num(i + 1))}</span>`).join(" ")}﴾</p>`;
      const pick = () => {
        box.innerHTML = `<h3><span>${esc(tx("ui.gPickSurah"))}</span></h3><div class="list gm-surahs">${G.surahs.map(([s]) => `<button class="row" data-s="${s}"><div class="num">${esc(num(s))}</div><div class="lbl">${esc(surah(s))}<span class="sub">${esc(tx("ui.gVerses", { n: of(s).text.length }))}</span></div>${icon("play", "chev-play")}</button>`).join("")}</div>`;
        box.querySelectorAll("[data-s]").forEach(b => { b.onclick = () => start(Number(b.dataset.s)); });
      };
      const start = s => {
        const v = of(s).text; let at = 1, mistakes = 0;
        const other = `<button class="btn ghost" id="gm-other">${esc(tx("ui.gPickSurah"))}</button>`;
        const ask = () => {
          // The right verse, and up to two other verses of the surah that read differently (a surah may repeat a verse).
          const seen = new Set([v[at]]), opts = [at];
          for (const i of shuffle(v.map((_, k) => k))) { if (opts.length === 3) break; if (i !== at - 1 && !seen.has(v[i])) { seen.add(v[i]); opts.push(i); } }
          box.innerHTML = `<h3><span>${esc(surah(s))}</span></h3>${block(v, at)}
            <p class="g-zq">${esc(tx("ui.gNext"))}</p>
            <div class="g-opts">${shuffle(opts).map(i => `<button class="g-opt gm-aya" lang="ar" dir="rtl" data-i="${i}">${esc(v[i])}</button>`).join("")}</div>
            <div class="gm-bar"><span id="gm-m">${esc(tx("ui.gMistakes", { n: mistakes }))}</span>${other}</div>`;
          $("#gm-other").onclick = pick;
          box.querySelectorAll(".gm-aya").forEach(b => { b.onclick = () => {
            if (Number(b.dataset.i) !== at) { mistakes++; counter("ui.gMistakes", mistakes); b.classList.add("wrong"); b.disabled = true; return; }
            at++; if (at < v.length) { ask(); return; }
            finish(box, "next", grade(mistakes), tx("ui.gMistakes", { n: mistakes }), () => start(s), { before: `<h3><span>${esc(surah(s))}</span></h3>${block(v, v.length)}`,
              extra: `${other}<a class="btn ghost" href="#/quran/hafs/${s}">${icon("quran")} ${esc(tx("ui.gOpenSurah"))}</a>` });
            $("#gm-other").onclick = pick;
          }; });
        };
        ask();
      };
      pick();
    },

    // ----- تحدي الأسئلة: questions from every quiz of the corner, one answer each; a wrong answer costs a life -----
    quiz({ box, hash, G }) {
      const pool = [...data().kids.map(u => [`k.${u.id}`, u.quiz]), ...(data().stories || []).map(s => [`s.${s.id}`, s.quiz])].flatMap(([k, n]) => Array.from({ length: n }, (_, i) => `${k}.z${i + 1}`));
      const hearts = n => `<span class="gm-lives" id="gm-lives" aria-label="${esc(tx("ui.gLives", { n }))}">${Array.from({ length: G.lives }, (_, i) => icon("heart", i < n ? "" : "off")).join("")}</span>`;
      const start = () => {
        const qs = shuffle(pool.slice()).slice(0, G.questions); let at = 0, score = 0, lives = G.lives;
        const ask = () => {
          if (at === qs.length || !lives) { finish(box, "quiz", lives, tx("ui.quizScore", { n: score, total: qs.length }), start, { lost: !lives }); return; }
          const z = qs[at];
          box.innerHTML = `<div class="gm-bar"><span class="g-count">${esc(tx("ui.quizOf", { n: at + 1, total: qs.length }))}</span>${hearts(lives)}</div>
            <p class="g-zq">${rich(tx(`${z}.q`))}</p>
            <div class="g-opts">${shuffle([0, 1, 2]).map(o => `<button class="g-opt" data-o="${o}">${rich(tx(`${z}.${o}`))}</button>`).join("")}</div>
            <div class="g-fb" id="g-fb"></div>`;
          const all = [...box.querySelectorAll(".g-opt")];
          all.forEach(b => { b.onclick = () => {
            const ok = b.dataset.o === "0"; all.forEach(x => { x.disabled = true; });
            all.find(x => x.dataset.o === "0").classList.add("right");
            if (ok) score++; else { lives--; b.classList.add("wrong"); $("#gm-lives").outerHTML = hearts(lives); }
            $("#g-fb").innerHTML = `${ok ? `<span class="ok">${icon("check")} ${esc(tx("ui.right"))}</span>` : `<span></span>`}<button class="btn small" id="g-next">${esc(tx("ui.next"))} ${icon("back", "flip")}</button>`;
            $("#g-next").onclick = () => { at++; ask(); }; $("#g-next").focus();
          }; });
        };
        ask();
      };
      start();
    },

    // ----- صيد الحروف: every copy of a letter, among the letters that look like it -----
    letters({ box, hash, G }) {
      const start = () => {
        const groups = shuffle(G.letters.slice()).slice(0, G.rounds); let r = 0, mistakes = 0;
        const round = () => {
          if (r === groups.length) { finish(box, "letters", grade(mistakes), tx("ui.gMistakes", { n: mistakes }), start); return; }
          const group = [...groups[r]], target = group[Math.floor(Math.random() * group.length)], rest = shuffle(group.filter(x => x !== target));
          const hits = 3 + Math.floor(Math.random() * 2); let left = hits;
          const cells = shuffle([...Array(hits).fill(target), ...Array.from({ length: 12 - hits }, (_, i) => rest[i % rest.length])]);
          box.innerHTML = `<div class="gm-bar"><span class="g-count">${esc(tx("ui.gRound", { n: r + 1, total: groups.length }))}</span><span id="gm-m">${esc(tx("ui.gMistakes", { n: mistakes }))}</span></div>
            <p class="gm-ask">${esc(tx("ui.gFind", { letter: "\u0001" })).replace("\u0001", `<b class="gm-letter" lang="ar">${target}</b>`)}</p>
            <div class="gm-letters" lang="ar" dir="rtl">${cells.map(x => `<button class="gm-cell" data-l="${x}">${x}</button>`).join("")}</div>`;
          box.querySelectorAll(".gm-cell").forEach(b => { b.onclick = () => {
            b.disabled = true;
            if (b.dataset.l !== target) { mistakes++; counter("ui.gMistakes", mistakes); b.classList.add("wrong"); return; }
            b.classList.add("right"); if (--left === 0) later(hash, () => { r++; round(); }, 650);
          }; });
        };
        round();
      };
      start();
    },
  };

  return { render: id => id ? open(id) : home(), total };
}
