// The learning games of the kids' corner (#/kids/games, www/js/games.js). They ask about what the corner already
// teaches, so they add no lesson of their own: the sets to put in order are lists of the units, the memory game pairs
// each prophet with the subtitle of his story, the question challenge draws from the quizzes of the units and the
// stories, and «which verse comes next?» recites short surahs, copied from the Mushaf text like every other verse
// (scripts/build-guide.js). Only the names and the short instructions are new texts (ui.g… and ui.set… in
// scripts/guide-source.js).

const games = {
  // Sets to put in order. `list`: a list text of the lessons whose lines are already in their order. `stories`: ids of
  // stories in the order of the stories, `pick` of them in a round. Only the prophets whose order in time the Quran
  // itself tells are here (ʿAd before Thamud: 7:74; the peoples in order: 9:70, 22:42-44; Yusuf before Musa: 40:34;
  // Dawud after Musa: 2:246; ʿIsa after them: 5:46); the places of Ayyub and Yunus among them are not established,
  // so they are left out. Each set is named by ui.set<Id>.
  order: [
    { id: "arkan", list: "k.deen.arkan.l" },
    { id: "iman", list: "k.iman.six.l" },
    { id: "wudu", list: "k.wudu.how.l" },
    { id: "prayers", list: "k.salah.count.l" },
    { id: "salah", list: "k.salah.how.l" },
    { id: "prophets", stories: ["adam", "nuh", "hud", "salih", "ibrahim", "yusuf", "musa", "sulayman", "isa", "muhammad"], pick: 5 },
  ],
  // The memory game: pairs in a round (a prophet and the subtitle of his story), drawn from all the stories.
  pairs: 6,
  // The question challenge: questions in a round, and the wrong answers allowed.
  questions: 10, lives: 3,
  // «Which verse comes next?»: the short surahs children memorise first, in the order they are usually learned.
  surahs: [1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103],
  // The letter hunt: letters that look alike (their isolated forms), a round for each of `rounds` groups.
  letters: ["بتثن", "جحخ", "دذرز", "سشصض", "طظعغ", "فقكل"], rounds: 5,
};

module.exports = { games };
