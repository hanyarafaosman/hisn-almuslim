// Builds the lesson series:
//   www/data/videos.json  — video series (YouTube playlists of the scholars' own channels) and the live Quran and Sunnah channels;
//   www/data/lessons.json — recorded audio series played one lesson after another on the radio page (IslamHouse.com).
// YouTube: the public playlist page (no API key), so each series keeps the playlist's order. A video that cannot be
// played inside another site (its owner turned embedding off, or it is private) is left out, checked with YouTube's oEmbed.
// IslamHouse: its public API (api3.islamhouse.com); the MP3 files are the ones the scholar's foundation published there.
// Usage: node scripts/build-series.js   (answers are kept in .cache/series; delete it to fetch everything again)
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const CACHE = path.join(ROOT, ".cache", "series");
const IH = "https://api3.islamhouse.com/v3/paV29H2gm56kvLPy"; // the public key from the IslamHouse API documentation

// Channels the video series come from (the playlist's owner must be this channel).
const CHANNELS = {
  zad: { yt: "UCBoe29aQT-zMECFyyyO7H4Q", ar: "أكاديمية زاد", en: "Zad Academy" },
  uthaymeen: { yt: "UCFjzJYgxHjk44AFoEwwgPjg", ar: "قناة الشيخ محمد بن صالح العثيمين", en: "Shaykh Muhammad ibn Salih al-ʿUthaymin channel" },
  fawzan: { yt: "UCi7vzSJrU3beV_6Sdgpowng", ar: "قناة الشيخ صالح الفوزان", en: "Shaykh Salih al-Fawzan channel" },
  binbaz: { yt: "UCYZkmbBbVMWxB1gyioTPLIA", ar: "مؤسسة عبد العزيز بن باز الخيرية", en: "ʿAbd al-ʿAziz ibn Baz Charitable Foundation" },
  badr: { yt: "UCqkx1-ja55sqH0xQeSB7kzA", ar: "برامج الشيخ عبد الرزاق البدر", en: "Shaykh ʿAbd ar-Razzaq al-Badr programmes" },
  ruhaili: { yt: "UCBc5AoNVZ4dIz-WFJogM-Ww", ar: "قناة الشيخ إبراهيم الرحيلي", en: "Shaykh Ibrahim ar-Ruhayli channel" },
  khamees: { yt: "UCWjCSGhmSGu0VLf2mPFS0Kg", ar: "قناة الشيخ عثمان الخميس", en: "Shaykh ʿUthman al-Khamis channel" },
  raslan: { yt: "UCbvwLzU45wgAHOqXRQoC11A", ar: "موقع فضيلة الشيخ محمد بن سعيد رسلان", en: "Shaykh Muhammad Saʿid Raslan’s website" },
  // Tajweed and the readings: the teachers' own channels, the King Khalid Maqraʾah (Riyadh) and Islamweb.
  swaid: { yt: "UCKtLDrh3IgxwcZtxiTvOQAA", ar: "قناة الشيخ د. أيمن سويد", en: "Shaykh Dr. Ayman Suwayd’s channel", dated: true },
  ghawthani: { yt: "UChJFcmZKa0nnJ2LmmIKY2ZQ", ar: "قناة الشيخ د. يحيى الغوثاني", en: "Shaykh Dr. Yahya al-Ghawthani’s channel", dated: true },
  maqraa: { yt: "UC2YbBjsy-7vD-_Smjgb5ViA", ar: "مقرأة الملك خالد بالرياض", en: "King Khalid Maqraʾah, Riyadh" },
  abdelhakim: { yt: "UCzA1m28A6oFrL_FU3GjTM-g", ar: "قناة الدكتور أحمد عبد الحكيم", en: "Dr. Ahmad ʿAbd al-Hakim’s channel", dated: true },
  islamweb: { yt: "UCeH0M5ZjsNE1BDBs-AeH4sA", ar: "إسلام ويب", en: "Islamweb" },
  // The lessons given in the Two Holy Mosques, broadcast live by the mosques' religious affairs and kept in playlists.
  // dated: their playlists run newest first; the first and last episode's publish dates tell, and the list is turned round.
  haram: { yt: "UC3QAoXf9GN9xeQYhk-AZbTg", ar: "دروس المسجد الحرام", en: "Lessons at the Sacred Mosque", dated: true },
  nabawi: { yt: "UC0XNCc-DU8J5_ksR-eufPaw", ar: "دروس المسجد النبوي", en: "Lessons at the Prophet’s Mosque", dated: true },
  // For children: the channel of Shaykh Dr. Haytham Sarhan (teacher at the Prophet's Mosque and Quba Mosque), whose
  // «العب وتعلّم» lessons for the Muslim child are published in many languages; and Zad TV, the channel of the same
  // group as Zad Academy, with its children's programmes.
  sarhan: { yt: "UCEWJvdO70daHA0yH-eC9caA", ar: "قناة الشيخ د. هيثم سرحان", en: "Shaykh Dr. Haytham Sarhan’s channel" },
  zadtv: { yt: "UCOll3M-P7oKs5cSrQ9ytt6g", ar: "قناة زاد الفضائية", en: "Zad TV" },
  // Not a YouTube channel: reviewed videos of IslamHouse.com, played from its own MP4 files (see FILMS).
  islamhouse: { url: "https://islamhouse.com/ar/", ar: "موقع دار الإسلام (IslamHouse.com)", en: "IslamHouse.com" },
};
// Zad Academy teaches each subject in four levels; these are its second course (الدورة 2), complete in every subject.
const LEVELS = [["المستوى الأول", "Level 1"], ["المستوى الثاني", "Level 2"], ["المستوى الثالث", "Level 3"], ["المستوى الرابع", "Level 4"]];
const zad = lists => lists.map((list, i) => ({ ar: LEVELS[i][0], en: LEVELS[i][1], list }));

// group: quran, tajweed, sunnah, seerah, aqeedah, fiqh, misc (the same groups as the radio page), and kids (the
//   children's series, also listed in the kids' corner under their `topic`).
// strip: words every episode title of the playlist repeats (titles are checked with Arabic-Indic digits made 0-9).
// only: keep just the videos whose title matches (a playlist that holds a stray video from another series).
// skip: leave out the videos whose title matches.
// keep: the playlist's own order stands, even when some titles carry numbers.
// tags: false drops every #hashtag of the titles (a channel that signs each title with its own tags).
// lang: the language the series is spoken in, when not Arabic: shown only to readers of that interface language.
// name: { videoId: title } for the few titles the rules cannot clean.
// count: true numbers the episodes that follow one another under one title («فتح مكة (1)», «فتح مكة (2)» …).
const RASLAN = { ch: "raslan", by: "الشيخ محمد بن سعيد رسلان", byEn: "Shaykh Muhammad Saʿid Raslan" };
// Titles of the Two Holy Mosques' lessons: «… لفضيلة الشيخ فلان»; «الدروس العلمية لفضيلة الشيخ فلان - كتاب كذا» (the
// same for every lesson, so each is shown by its number); «محاضرة لفضيلة الشيخ فلان - بعنوان: (…)».
const TEACHER_AFTER = [/\s*(?:لفضيلة|لمعالي|لسماحة)\s+الشيخ.*$/];
// Shaykh Haytham Sarhan's channel signs every title with its own hashtags and a number of the channel's index («86/01»);
// its playlists are already in order.
const SARHAN = { ch: "sarhan", by: "الشيخ د. هيثم سرحان", byEn: "Shaykh Dr. Haytham Sarhan", tags: false, keep: true, count: true };
const SARHAN_SIGN = [/\s*[-–،]?\s*(?:(?:لل|ال)?شيخ\s*)?(?:(?:لل|ال)?دكتور\s*|د\.\s*)?هيثم(?: بن محمد)? سرحان(?:\s*حفظه الله)?(?:\s*-\s*وفقه الله ونفع به\s*-)?\s*\.?/, /\s*-?\s*قراءة الطالب يزن الشيبي\s*-?\s*/];
// The playlists of the other languages: the Arabic name of the language closes many titles, and the channel's index
// opens some («01 86 …»); rulings for grown-ups and clips in a third language are left out.
const LANG_STRIP = [...SARHAN_SIGN, /https?:\S+/, /\s*[-–]?\s*اللغة\s+\S+\s*$/, /^\d{2}\s+8\d\s+/, /^8\d\s+(?=\d{2}\s)/, /^Education Religieuse Niveau \d+\s+\d+\s+/, /~\d+$/];
const LANG_SKIP = /المني|المذي|مرأة|الم[َ]?هر|الجنازة|الخلوات|ابراج|الخفين|الحيض|النفاس|الطلاق|النكاح|زكاة الفطر|قضاء الحاجة|Bønnen|Hva bør/;
// Its children's playlists in the app's other languages: [Arabic name of the language, English name, playlist, and for
// a playlist that is not the «play and learn» one its own Arabic and English names].
const KIDS_LANGS = {
  am: ["الأمهرية", "Amharic", "PLBFEt29we81QuzCna-widQnHlnQorJ9dg"],
  az: ["الأذرية", "Azerbaijani", "PLBFEt29we81TBWdvzyn1vlp3Nta2FN6FK"],
  bn: ["البنغالية", "Bengali", "PLBFEt29we81StHeylPeWNCit3xbRXpRJ1"],
  bs: ["البوسنية", "Bosnian", "PLBFEt29we81Seekg50sLivwB2_ald1RfS"],
  de: ["الألمانية", "German", "PLBFEt29we81REf_Sd-ltT1HH-FnAXQJFJ"],
  en: ["الإنجليزية", "English", "PLBFEt29we81RFpcZmdsCKihrQ3CQPFAyi"],
  es: ["الإسبانية", "Spanish", "PLBFEt29we81RvY2wBenA2LlpfQ8EOItTI"],
  fa: ["الفارسية", "Persian", "PLBFEt29we81S75udMVqqgxWHsFRtAtNYV", "قصص الأنبياء بالفارسية", "Stories of the prophets (Persian)"],
  fr: ["الفرنسية", "French", "PLBFEt29we81RXani2N7I_ysy6akeUPJ7S"],
  ha: ["الهوسا", "Hausa", "PLBFEt29we81TEo4ZbdFGqhIH0oq3eXmLi"],
  hi: ["الهندية", "Hindi", "PLBFEt29we81Sq_jPgXvcq_Sk1goK5SJcc"],
  id: ["الإندونيسية", "Indonesian", "PLBFEt29we81SBtayYgUcVD8IZC33tHESQ"],
  it: ["الإيطالية", "Italian", "PLBFEt29we81QJNXYJsD-s907J3foHrsya"],
  ja: ["اليابانية", "Japanese", "PLBFEt29we81TNLrThcGs4f8HpBlGPyZCV"],
  ms: ["الملايوية", "Malay", "PLBFEt29we81SNO_IyPK2lzghsFsSP8fxo"],
  ps: ["البشتو", "Pashto", "PLBFEt29we81SXs9M_0qLBS10g2HFhfNJD"],
  pt: ["البرتغالية", "Portuguese", "PLBFEt29we81TnmGqmx2s1Dt9MZhOdYroI"],
  ru: ["الروسية", "Russian", "PLBFEt29we81QoL9TVH9HiA1tSs-GAg-kn"],
  so: ["الصومالية", "Somali", "PLBFEt29we81RVK92URZEcXXKj6z-lwmSX"],
  sq: ["الألبانية", "Albanian", "PLBFEt29we81QzVJx5OLiDT3uWc9VMPfo9"],
  sw: ["السواحلية", "Swahili", "PLBFEt29we81Qzpw0_wSykET1-naUB6jum"],
  ta: ["التاميلية", "Tamil", "PLBFEt29we81RuyOjq8yMfsw0_UDT2WMiN"],
  tr: ["التركية", "Turkish", "PLBFEt29we81TUy6K0vG22OTJEu7GaUk8g"],
  ur: ["الأردية", "Urdu", "PLBFEt29we81TC98Ouhed3l3VlIWGOZMpt"],
  uz: ["الأوزبكية", "Uzbek", "PLBFEt29we81SRBGTOKaahCgvIp1W1O29_"],
  zh: ["الصينية", "Chinese", "PLBFEt29we81SOGTPieLNI_-owGtjy3VRd"],
};
const MIN_LANG_EPISODES = 10; // a language's playlist with fewer lessons than this is not offered
const ONLY_NUMBER = [/^.*$/];
const LECTURE_TITLE = [/^.*?بعنوان\s*:\s*/];
const VIDEOS = [
  // ---- the Quran ----
  { id: "zad-tafsir", group: "quran", ch: "zad", ar: "التفسير", en: "Tafsir", by: "أكاديمية زاد", byEn: "Zad Academy",
    parts: zad(["PLH4NxcjPhgklmBrOQ9qVvFVLgJUJ5twrm", "PLH4NxcjPhgkk3w2yfR4hXhwV5VaAkTHHD", "PLH4NxcjPhgkkqFEg5dWrgB8OZnf75hCyf", "PLH4NxcjPhgklzl6rETZd-9Y-5yE0LtX3o"]) },
  { id: "zad-gharib", group: "quran", ch: "zad", ar: "التبيان في تفسير غريب القرآن لابن الهائم", en: "At-Tibyan: the rare words of the Quran (Ibn al-Haʾim)", by: "أكاديمية زاد", byEn: "Zad Academy",
    parts: [{ list: "PLH4NxcjPhgknP8YmUdubHEsuggQFdB9jr" }], strip: [/\s*\.?\s*التبيان في تفسير غريب القرآن/] },
  { id: "zad-haqq-quran", group: "quran", ch: "zad", ar: "حق القرآن على أمة القرآن", en: "What the Quran is owed by its nation", by: "أ. د. عبد الله بن عمر الدميجي", byEn: "Prof. ʿAbdullah ibn ʿUmar ad-Dumayji",
    parts: [{ list: "PLH4NxcjPhgknv0xuQyLQCSCilTgAriQ4R" }] },
  // ---- Tajweed and the readings: learning to read, the rules, then the matns (تحفة الأطفال، الجزرية، الشاطبية، الدرة، الطيبة) ----
  { id: "swaid-letters", group: "tajweed", ch: "swaid", ar: "سلسلة الحروف العربية: مخارجها وصفاتها", en: "The Arabic letters: where and how they are pronounced", by: "الشيخ د. أيمن رشدي سويد", byEn: "Shaykh Dr. Ayman Rushdi Suwayd",
    parts: [{ list: "PLJi21Zen45zT3XYozZ4BMaFxzuFb4xGcz" }], strip: [/^سلسلة الحروف العربية\s*-\s*/, /\s*-\s*الشيخ أيمن سويد\s*\.?\s*$/] },
  { id: "swaid-tajweed", group: "tajweed", ch: "swaid", ar: "أحكام التجويد", en: "The rules of Tajweed", by: "الشيخ د. أيمن رشدي سويد", byEn: "Shaykh Dr. Ayman Rushdi Suwayd",
    parts: [{ list: "PLJi21Zen45zQfA0unCRScc_PuUSh02gjl" }] },
  { id: "swaid-mufid", group: "tajweed", ch: "swaid", ar: "شرح منظومة المفيد في التجويد", en: "Commentary on al-Mufid fi at-Tajwid", by: "الشيخ د. أيمن رشدي سويد", byEn: "Shaykh Dr. Ayman Rushdi Suwayd",
    parts: [{ list: "PLJi21Zen45zQ1s5r8ANaBG98rpGXD0GRV" }] },
  { id: "abdelhakim-beginners", group: "tajweed", ch: "abdelhakim", ar: "تعليم التجويد للمبتدئين", en: "Tajweed for beginners", by: "الدكتور أحمد عبد الحكيم", byEn: "Dr. Ahmad ʿAbd al-Hakim",
    parts: [{ list: "PL8dYLhZPtp45xZg5c66wWB7B7tXFKeYSK" }], strip: [/^تعليم التجويد للمبتدئين\s*[.…:]*\s*/, /\s*[.…]+\s*د\s*\.?\s*أحمد عبد الحكيم\s*$/] },
  { id: "khamees-tuhfa", group: "tajweed", ch: "khamees", ar: "شرح تحفة الأطفال", en: "Commentary on Tuhfat al-Atfal", by: "الشيخ عثمان الخميس", byEn: "Shaykh ʿUthman al-Khamis",
    parts: [{ list: "PLx3Fh1kiMbrdSg3GJ1Q51DqHLebAiLagD" }] },
  { id: "ghawthani-tuhfa", group: "tajweed", ch: "ghawthani", ar: "تحفة الأطفال للحفظ", en: "Tuhfat al-Atfal for memorisation", by: "الشيخ د. يحيى الغوثاني", byEn: "Shaykh Dr. Yahya al-Ghawthani",
    parts: [{ list: "PLJN0i5WJcTax_badQa8BMlqx6Wo0WgSov" }], strip: [/منظومة تحفة الأطفال (?=من البيت)/] }, // «#1 منظومة…»: the number comes first
  { id: "ghawthani-jazariyya", group: "tajweed", ch: "ghawthani", ar: "شرح المقدمة الجزرية", en: "Commentary on al-Muqaddimah al-Jazariyyah", by: "الشيخ د. يحيى الغوثاني", byEn: "Shaykh Dr. Yahya al-Ghawthani",
    parts: [{ list: "PLJN0i5WJcTaxqJY-uTcGDJIEkI_NVJ_Ev" }], strip: [/\s*\(\s*كل خميس حلقة جديدة\s*\)/, /\s*بشرح د\.\s*يحيى الغوثاني/, /\|\s*شرح (?:منظومة )?الجزرية(?:\s*الحلقة)?[^|]*$/, /\s*د\.\s*يحيى الغوثاني\s*$/] },
  { id: "maqraa-jazariyya", group: "tajweed", ch: "maqraa", ar: "شرح المقدمة الجزرية", en: "Commentary on al-Muqaddimah al-Jazariyyah", by: "الشيخ المقرئ عدنان بن عبد الرحمن العرضي", byEn: "Shaykh ʿAdnan ibn ʿAbd ar-Rahman al-ʿArdi",
    parts: [{ list: "PLSY19X_iYpq6PfRB9sQPguLQidoaGF5k4" }], strip: [/^\(\d+\)\s*/, /\s*\.?\s*شرح المقدمة الجزرية\s*\.?\s*(?:للشيخ المقرئ|للمقرئ)\s*\.?\s*عدنان(?: بن عبد الرحمن)? العرضي\s*$/] },
  { id: "islamweb-jazariyya", group: "tajweed", ch: "islamweb", ar: "شرح متن الجزرية", en: "Commentary on al-Jazariyyah", by: "الشيخ المقرئ عبد الرشيد صوفي", byEn: "Shaykh ʿAbd ar-Rashid Sufi",
    parts: [{ list: "PLP3ke6jz11_AQiy1iYiK7gLJ3kdzX17IX" }] },
  { id: "maqraa-shatibiyya", group: "tajweed", ch: "maqraa", ar: "شرح متن الشاطبية", en: "Commentary on ash-Shatibiyyah", by: "الشيخ المقرئ عدنان بن عبد الرحمن العرضي", byEn: "Shaykh ʿAdnan ibn ʿAbd ar-Rahman al-ʿArdi",
    parts: [{ list: "PLSY19X_iYpq7kvVm7h95EbAD0mKHtFWQu" }], strip: [/\s*[–-]\s*للشيخ عدنان العرضي\s*$/] },
  { id: "abdelhakim-shatibiyya", group: "tajweed", ch: "abdelhakim", ar: "شرح الشاطبية كاملًا", en: "Commentary on ash-Shatibiyyah, complete", by: "الدكتور أحمد عبد الحكيم", byEn: "Dr. Ahmad ʿAbd al-Hakim",
    parts: [{ list: "PL8dYLhZPtp45zr8g4sTQYHTgB1DhNx0Gh" }], strip: [/^شرح الشاطبية\s*:\s*/, /\s*\.{3,}\s*أحمد عبد الحكيم\s*$/] },
  { id: "maqraa-durrah", group: "tajweed", ch: "maqraa", ar: "شرح متن الدرة المضية", en: "Commentary on ad-Durrah al-Mudiyyah", by: "الشيخ المقرئ عدنان بن عبد الرحمن العرضي", byEn: "Shaykh ʿAdnan ibn ʿAbd ar-Rahman al-ʿArdi",
    parts: [{ list: "PLSY19X_iYpq5dBa_nCe5yMX4DJR5aIRyt" }] },
  { id: "maqraa-tayyiba", group: "tajweed", ch: "maqraa", ar: "شرح طيبة النشر في القراءات العشر", en: "Commentary on Tayyibat an-Nashr (the ten readings)", by: "الشيخ المقرئ عدنان بن عبد الرحمن العرضي", byEn: "Shaykh ʿAdnan ibn ʿAbd ar-Rahman al-ʿArdi",
    parts: [{ list: "PLSY19X_iYpq7N9DlN7jWZERgyxQSBuIop" }], strip: [/^شرح طيبة النشر\s*\(\d+\)\s*\.?\s*/, /\s*\.?\s*ل?فضيلة الشيخ المقرئ\s*[–./-]?\s*عدنان بن عبد الرحمن العرضي\s*/] },
  { id: "maqraa-ashara", group: "tajweed", ch: "maqraa", ar: "تدريبات عملية على القراء العشر", en: "Practical training in the ten readings", by: "الشيخ المقرئ عدنان بن عبد الرحمن العرضي", byEn: "Shaykh ʿAdnan ibn ʿAbd ar-Rahman al-ʿArdi",
    parts: [{ list: "PLSY19X_iYpq6xbZSzIqjmO7IAV4n91Snq" }], strip: [/^تدريبات عملية على القراء العشر\s*\(\d+\)\s*\|?\s*/, /\|?\s*(?:لفضيلة الشيخ المقرئ|مع الشيخ)\s*\/?\s*عدنان بن عبد الرحمن العرضي\s*$/, /\s*\(\d+\)\s*$/] },
  // ---- the Sunnah ----
  { id: "uthaymeen-arbaeen", group: "sunnah", ch: "uthaymeen", ar: "شرح الأربعين النووية", en: "Commentary on an-Nawawi’s Forty Hadith", by: "الشيخ محمد بن صالح العثيمين", byEn: "Shaykh Muhammad ibn Salih al-ʿUthaymin",
    parts: [{ list: "PLXS0usquloW_VC2gPb6nu1FFQTxWc1Ww_" }], strip: [/\s*للشيخ محمد بن عثيمين\s*$/] },
  { id: "zad-riyad", group: "sunnah", ch: "zad", ar: "مختارات من شرح رياض الصالحين", en: "Selections from the commentary on Riyad as-Salihin", by: "الشيخ محمد بن صالح العثيمين", byEn: "Shaykh Muhammad ibn Salih al-ʿUthaymin",
    parts: [{ list: "PLH4NxcjPhgkmJ-4FLzx6-v3J1AXw1cmol" }], strip: [/مختارات من شرح الشيخ ابن عثيمين على رياض الصالحين/] },
  { id: "zad-bulugh", group: "sunnah", ch: "zad", ar: "مختارات من شرح بلوغ المرام", en: "Selections from the commentary on Bulugh al-Maram", by: "الشيخ محمد بن صالح العثيمين", byEn: "Shaykh Muhammad ibn Salih al-ʿUthaymin",
    parts: [{ list: "PLH4NxcjPhgklrlRr8SsKMFNF37dHIPkUg" }], strip: [/\s*مختارات من شرح كتاب بلوغ المرام.*$/] },
  { id: "zad-hadith", group: "sunnah", ch: "zad", ar: "الحديث", en: "Hadith", by: "أكاديمية زاد", byEn: "Zad Academy",
    parts: zad(["PLH4NxcjPhgkmryBdAWrz3oa26PMga7iGr", "PLH4NxcjPhgkkr6RzYGrV32sh46VDUQFUW", "PLH4NxcjPhgkk4dRxuG9T-wMQHFE3AjDlm", "PLH4NxcjPhgkmaKEWoLAHOXsyI5f55nEcI"]) },
  // ---- the Seerah ----
  { id: "zad-seerah", group: "seerah", ch: "zad", ar: "السيرة النبوية", en: "The Prophet’s biography", by: "أكاديمية زاد", byEn: "Zad Academy",
    parts: zad(["PLH4NxcjPhgknBOPJrtditZKYpT1nb-RKD", "PLH4NxcjPhgkn-k4sH2pEVr-ZoyJTrGDY_", "PLH4NxcjPhgkm56a8OfCCdoNJDRGRfSjbr", "PLH4NxcjPhgkl-N779ZIaXKTx7326lwJ1K"]) },
  { id: "ruhaili-mukhtasar", group: "seerah", ch: "ruhaili", ar: "شرح مختصر سيرة النبي ﷺ وسيرة أصحابه العشرة", en: "The short biography of the Prophet ﷺ and his ten Companions", by: "الشيخ أ. د. إبراهيم الرحيلي", byEn: "Shaykh Prof. Ibrahim ar-Ruhayli",
    parts: [{ list: "PL5daV2LOnBCEzey8Zep7Qvjevrmf0360g" }] },
  { id: "badr-fusool", group: "seerah", ch: "badr", ar: "شرح الفصول في سيرة الرسول ﷺ لابن كثير", en: "Al-Fusul fi Sirat ar-Rasul ﷺ (Ibn Kathir)", by: "الشيخ عبد الرزاق البدر", byEn: "Shaykh ʿAbd ar-Razzaq al-Badr",
    parts: [{ list: "PLClZ7RmnwNVNnoyVRYfyX0OIfUUwTnZg8" }], strip: [/^شرح كتاب الفصول في سيرة الرسول\s*\d*/] },
  { id: "khamees-seerah", group: "seerah", ch: "khamees", ar: "سيرة النبي محمد ﷺ", en: "The life of the Prophet Muhammad ﷺ", by: "الشيخ عثمان الخميس", byEn: "Shaykh ʿUthman al-Khamis",
    parts: [{ list: "PLx3Fh1kiMbrfePumOQTRgOIuCILlsiFna" }] },
  { id: "binbaz-zad-maad", group: "seerah", ch: "binbaz", ar: "إضاءات من زاد المعاد", en: "Lessons from Zad al-Maʿad", by: "الشيخ عبد العزيز بن باز", byEn: "Shaykh ʿAbd al-ʿAziz ibn Baz",
    parts: [{ list: "PLyXEKGc2wE9fYkl-foJMB4OvjZ0n8Q5qU" }], strip: [/الحلقة (?:رقم \(\s*\d+\s*\)|الأولى)|إضاءات من زاد المعاد للإمام ابن باز رحمه الله/g] },
  { id: "khamees-anbiya", group: "seerah", ch: "khamees", ar: "قصص الأنبياء", en: "Stories of the Prophets", by: "الشيخ عثمان الخميس", byEn: "Shaykh ʿUthman al-Khamis",
    parts: [{ list: "PLx3Fh1kiMbreJVTTd4FG8PafqUo9pltO1" }] },
  // ---- the creed ----
  { id: "binbaz-usool", group: "aqeedah", ch: "binbaz", ar: "شرح الأصول الثلاثة", en: "The Three Fundamental Principles", by: "الشيخ عبد العزيز بن باز", byEn: "Shaykh ʿAbd al-ʿAziz ibn Baz",
    parts: [{ list: "PLyXEKGc2wE9c5V56OaObBqdbhTYuYwGZI" }], strip: [/^.*$/] }, // every title only says «the Nth episode»
  // Ibn Baz's book, each lesson explained by another scholar (named in the episode's title).
  { id: "binbaz-durus", group: "aqeedah", ch: "binbaz", ar: "شرح «الدروس المهمة لعامة الأمة» لابن باز", en: "Ibn Baz’s “Important Lessons for the Muslim Ummah”", by: "عدد من العلماء", byEn: "Several scholars",
    parts: [{ list: "PLyXEKGc2wE9ffR9ylG4RLaeWw9zftYArR" }], strip: [/\s*\(\d+\)\s*(?:شرح الدروس المهمة.*)?$/] },
  { id: "uthaymeen-tawheed", group: "aqeedah", ch: "uthaymeen", ar: "شرح كتاب التوحيد", en: "Commentary on Kitab at-Tawhid", by: "الشيخ محمد بن صالح العثيمين", byEn: "Shaykh Muhammad ibn Salih al-ʿUthaymin",
    parts: [{ list: "PLXS0usquloW9pmTubrM_Dy7N338Lq05CU" }] },
  { id: "uthaymeen-wasitiya", group: "aqeedah", ch: "uthaymeen", ar: "شرح العقيدة الواسطية", en: "Commentary on al-ʿAqida al-Wasitiyya", by: "الشيخ محمد بن صالح العثيمين", byEn: "Shaykh Muhammad ibn Salih al-ʿUthaymin",
    parts: [{ list: "PLXS0usquloW-IXuZTBpY8si9ZLeV7i3AV" }] },
  { id: "fawzan-lumah", group: "aqeedah", ch: "fawzan", ar: "شرح لمعة الاعتقاد", en: "Commentary on Lumʿat al-Iʿtiqad", by: "الشيخ صالح الفوزان", byEn: "Shaykh Salih al-Fawzan",
    parts: [{ list: "PL3523jgHxjkbNZciTFssUEM6wkw9RPhAp" }] },
  { id: "fawzan-tahawiya", group: "aqeedah", ch: "fawzan", ar: "شرح العقيدة الطحاوية", en: "Commentary on al-ʿAqida at-Tahawiyya", by: "الشيخ صالح الفوزان", byEn: "Shaykh Salih al-Fawzan",
    parts: [{ list: "PL3523jgHxjkbNDm7rciDevyRO3DH_nZHw" }] },
  { id: "zad-aqeedah", group: "aqeedah", ch: "zad", ar: "العقيدة", en: "Creed", by: "أكاديمية زاد", byEn: "Zad Academy",
    parts: zad(["PLH4NxcjPhgkmzk7Qm0k1lskylJXkTNr8I", "PLH4NxcjPhgkk8nbk0jv3rzPx1iZ3D1bOd", "PLH4NxcjPhgkl1tWYVgjHq9MHo7DCMBayG", "PLH4NxcjPhgklEgcd4tdbopPbnKkJG3_SI"]) },
  // ---- fiqh ----
  { id: "zad-fiqh", group: "fiqh", ch: "zad", ar: "الفقه", en: "Fiqh", by: "أكاديمية زاد", byEn: "Zad Academy",
    parts: zad(["PLH4NxcjPhgkmqtyRuEu-qkFoIyBJcuyxE", "PLH4NxcjPhgkmYrqlQBm_vDHSaaMAoQj0N", "PLH4NxcjPhgknuLTPW1vJZ1DvobbF0cd9y", "PLH4NxcjPhgkn9RPwWnE2XDkNReqibk4Hq"]) },
  { id: "uthaymeen-mumti", group: "fiqh", ch: "uthaymeen", ar: "الشرح الممتع على زاد المستقنع: كتاب الطهارة", en: "Ash-Sharh al-Mumtiʿ on Zad al-Mustaqniʿ: Purification", by: "الشيخ محمد بن صالح العثيمين", byEn: "Shaykh Muhammad ibn Salih al-ʿUthaymin",
    parts: [{ list: "PLXS0usquloW8Z7_B-1dUk82Xn-c1xLcrk" }] },
  { id: "fawzan-mulakhkhas", group: "fiqh", ch: "fawzan", ar: "شرح الملخص الفقهي (حلقات إذاعية)", en: "Al-Mulakhkhas al-Fiqhi (radio episodes)", by: "الشيخ صالح الفوزان", byEn: "Shaykh Salih al-Fawzan",
    parts: [{ list: "PL3523jgHxjkY2hy-9-YqgbS3yzGhQkmuq" }] },
  { id: "zad-usool", group: "fiqh", ch: "zad", ar: "أصول الفقه: شرح الأصول من علم الأصول", en: "Principles of fiqh: al-Usul min ʿIlm al-Usul", by: "د. منصور بن عبد الرحمن الغامدي", byEn: "Dr. Mansur ibn ʿAbd ar-Rahman al-Ghamidi",
    parts: [{ list: "PLH4NxcjPhgkkYa721LC4nyojjqDh-VCHF" }] },
  // ---- other lessons ----
  { id: "zad-tarbiya", group: "misc", ch: "zad", ar: "التربية الإسلامية", en: "Islamic upbringing", by: "أكاديمية زاد", byEn: "Zad Academy",
    parts: zad(["PLH4NxcjPhgkmIfTta0TooZLYS0iQCMh0D", "PLH4NxcjPhgkmOvA0Btij2RYHaahg1RSI6", "PLH4NxcjPhgknVmTvq_Lv0g8F-TF3-BZof", "PLH4NxcjPhgkkuS02CyR0AFYrDtpQECMcp"]) },
  { id: "binbaz-kalimat", group: "misc", ch: "binbaz", ar: "كلمات مؤثرة", en: "Moving words", by: "الشيخ عبد العزيز بن باز", byEn: "Shaykh ʿAbd al-ʿAziz ibn Baz",
    parts: [{ list: "PLyXEKGc2wE9fT0LgUMdyFcQJQ7U4MO5u1" }], strip: [/\s*(?:كلمة )?للإمام ابن باز رحمه الله\s*$/] },

  // ---- Shaykh Muhammad Saʿid Raslan (Egypt), from his website's channel ----
  { ...RASLAN, id: "raslan-nisa", group: "quran", ar: "تفسير سورة النساء", en: "Tafsir of Surah an-Nisaʾ",
    parts: [{ list: "PLYeopyETdCcdaJRCU2vgIXbEECQeZUY20" }], only: /تفسير سورة النساء/ },
  { ...RASLAN, id: "raslan-fadail-quran", group: "quran", ar: "فضائل القرآن", en: "The virtues of the Quran",
    parts: [{ list: "PLYeopyETdCceRMHguZheTjwtESo3owOBN" }] },
  { ...RASLAN, id: "raslan-arbaeen", group: "sunnah", ar: "شرح الأربعين النووية", en: "Commentary on an-Nawawi’s Forty Hadith",
    parts: [{ list: "PLYeopyETdCce0yOe42BoCScn8zZ6nvXOI" }], strip: [/^شرح الأربعين النووية\s*\d*/] },
  { ...RASLAN, id: "raslan-seerah", group: "seerah", ar: "السيرة النبوية", en: "The Prophet’s biography",
    parts: [{ list: "PLYeopyETdCceetl7TTjZUgmjkUSmZn-lm" }], strip: [/^السيرة النبوية\s*\[\d+\]/] },
  { ...RASLAN, id: "raslan-abubakr", group: "seerah", ar: "سيرة أبي بكر الصديق رضي الله عنه", en: "The life of Abu Bakr as-Siddiq",
    parts: [{ list: "PLYeopyETdCceBU1ak5MF3jHiRUT_lgNw1" }] },
  { ...RASLAN, id: "raslan-umar", group: "seerah", ar: "سيرة عمر بن الخطاب رضي الله عنه", en: "The life of ʿUmar ibn al-Khattab",
    parts: [{ list: "PLYeopyETdCceOLaLBo-Sp96V6xhPYhbtB" }] },
  { ...RASLAN, id: "raslan-usool", group: "aqeedah", ar: "شرح ثلاثة الأصول وأدلتها", en: "The Three Fundamental Principles",
    parts: [{ list: "PLYeopyETdCcfYSayD7tKjgmPZ9LrwAG9z" }], strip: [/^شرح ثلاثة أصول وأدلتها\s*(?:\(\d+\))?/] },
  { ...RASLAN, id: "raslan-tawheed", group: "aqeedah", ar: "شرح كتاب التوحيد", en: "Commentary on Kitab at-Tawhid",
    parts: [{ list: "PLYeopyETdCcdE7l6Gn08sBdE0jZglE2kb" }] },
  { ...RASLAN, id: "raslan-wasitiya", group: "aqeedah", ar: "شرح العقيدة الواسطية", en: "Commentary on al-ʿAqida al-Wasitiyya",
    parts: [{ list: "PLYeopyETdCcebFI-Vp4NZlO0-CZ5xTrFU" }] },
  { ...RASLAN, id: "raslan-usul-sunnah", group: "aqeedah", ar: "شرح أصول السنة للإمام أحمد", en: "Commentary on Imam Ahmad’s Usul as-Sunnah",
    parts: [{ list: "PLYeopyETdCcdGdhKkt2pgZuE6WKT5lpIU" }] },
  { ...RASLAN, id: "raslan-umdah", group: "fiqh", ar: "شرح عمدة الأحكام", en: "Commentary on ʿUmdat al-Ahkam",
    parts: [
      { ar: "كتاب الطهارة", en: "Purification", list: "PLYeopyETdCceKloqFhaZfGxsSvzAPRo1K" },
      { ar: "كتاب الصلاة", en: "Prayer", list: "PLYeopyETdCcehbpmPm4P18F5frl7Aa1qP" },
      { ar: "كتاب الزكاة", en: "Zakah", list: "PLYeopyETdCcdcugM2N05rQg8bE5jWceZs" },
      { ar: "كتاب الصيام", en: "Fasting", list: "PLYeopyETdCcfkITeiX1HRZNJeNBxT9Twg" },
    ] },
  { ...RASLAN, id: "raslan-sifat-salah", group: "fiqh", ar: "شرح صفة الصلاة", en: "How the Prophet ﷺ prayed",
    parts: [{ list: "PLYeopyETdCcfvJNGJj-z1PP4ZZVT2eEqR" }] },
  { ...RASLAN, id: "raslan-khuluq", group: "misc", ar: "حسن الخلق وأساليب اكتسابه", en: "Good character and how to gain it",
    parts: [{ list: "PLYeopyETdCcfUe-hyuW49qoDGwkN8FTPS" }] },
  { ...RASLAN, id: "raslan-adhkar", group: "misc", ar: "شرح أذكار الصباح والمساء", en: "The morning and evening adhkar explained",
    parts: [{ list: "PLYeopyETdCcfNJobhMtrJVo8h6TbJKCbY" }] },

  // ---- lessons given in the Sacred Mosque (their channel also broadcasts the lessons live, see LIVE) ----
  { id: "haram-al-imran", group: "quran", ch: "haram", ar: "تفسير سورة آل عمران", en: "Tafsir of Surah Al ʿImran", by: "الشيخ د. طلال أبو النور", byEn: "Shaykh Dr. Talal Abu an-Nur",
    parts: [{ list: "PLgaTRTylCbZBo1HG_DdyY3EfKlgzZHSoa" }], strip: TEACHER_AFTER },
  { id: "haram-adhkar", group: "sunnah", ch: "haram", ar: "شرح كتاب الأذكار للإمام النووي", en: "Commentary on an-Nawawi’s al-Adhkar", by: "أ. د. خالد محمد عروس", byEn: "Prof. Khalid Muhammad ʿArus",
    parts: [{ list: "PLgaTRTylCbZBLD5l7W1Xcw7dRnWKEDA1S" }] },
  { id: "haram-tawheed", group: "aqeedah", ch: "haram", ar: "شرح رسالة في التوحيد", en: "Commentary on a treatise on Tawhid", by: "الشيخ صالح بن حميد", byEn: "Shaykh Salih ibn Humayd",
    parts: [{ list: "PLgaTRTylCbZB5q12-twWYAjVZaO2sAUpz" }] },
  { id: "haram-umdat-fiqh", group: "fiqh", ch: "haram", ar: "شرح كتاب عمدة الفقه", en: "Commentary on ʿUmdat al-Fiqh", by: "أ. د. خالد محمد عروس", byEn: "Prof. Khalid Muhammad ʿArus",
    parts: [{ list: "PLgaTRTylCbZD8Woq-7_BQJV77_p1xj5UI" }] },
  { id: "haram-mirath", group: "misc", ch: "haram", ar: "ميراث: روائع دروس كبار العلماء الراحلين بالمسجد الحرام", en: "Mirath: lessons of the late senior scholars in the Sacred Mosque", by: "كبار العلماء", byEn: "Senior scholars",
    parts: [{ list: "PLA3pCH_a0aXo" }] },
  // ---- lessons given in the Prophet's Mosque ----
  { id: "nabawi-wasitiya", group: "aqeedah", ch: "nabawi", ar: "التنبيهات السنية على العقيدة الواسطية", en: "At-Tanbihat as-Saniyya on al-ʿAqida al-Wasitiyya", by: "الشيخ عبد الرزاق البدر", byEn: "Shaykh ʿAbd ar-Razzaq al-Badr",
    parts: [{ list: "PLriFofF1xij5Zdk4sJACWQWC0b30RUK_D" }], strip: ONLY_NUMBER },
  { id: "nabawi-asma", group: "aqeedah", ch: "nabawi", ar: "مختصر فقه الأسماء الحسنى", en: "A summary of understanding the Beautiful Names", by: "الشيخ عبد الرزاق البدر", byEn: "Shaykh ʿAbd ar-Razzaq al-Badr",
    parts: [{ list: "PLriFofF1xij4eMezXbU1mft-isiVoeF7r" }], strip: ONLY_NUMBER },
  { id: "nabawi-bulugh", group: "sunnah", ch: "nabawi", ar: "شرح بلوغ المرام", en: "Commentary on Bulugh al-Maram", by: "أ. د. علي بن غازي التويجري", byEn: "Prof. ʿAli ibn Ghazi at-Tuwayjiri",
    parts: [{ list: "PLriFofF1xij6LkPhjC-5TPbJGHFIqc2Cy" }], strip: ONLY_NUMBER },
  { id: "nabawi-arbaeen", group: "sunnah", ch: "nabawi", ar: "شرح الأربعين النووية", en: "Commentary on an-Nawawi’s Forty Hadith", by: "أ. د. سامي بن محمد الصقير", byEn: "Prof. Sami ibn Muhammad as-Suqayr",
    parts: [{ list: "PLriFofF1xij4Q_f_r1BLaLu6AJhCaaGUE" }], strip: ONLY_NUMBER },
  { id: "nabawi-seerah", group: "seerah", ch: "nabawi", ar: "الدورة العلمية في السيرة النبوية: السنة والسيرة محبة واتباع", en: "Course on the Seerah: love and following", by: "عدد من العلماء", byEn: "Several scholars",
    parts: [{ list: "PLHCkuLQjTBIw" }], strip: LECTURE_TITLE },
  { id: "nabawi-siyam", group: "fiqh", ch: "nabawi", ar: "زاد المستقنع: كتاب الصيام", en: "Zad al-Mustaqniʿ: Fasting", by: "أ. د. علي بن غازي التويجري", byEn: "Prof. ʿAli ibn Ghazi at-Tuwayjiri",
    parts: [{ list: "PLriFofF1xij60CtPGeVG_hhb0vtF4yiL3" }], strip: ONLY_NUMBER },

  // ---- the stories of the prophets, told in full sittings at Quba Mosque (for the family; the children's series follow) ----
  { ...SARHAN, id: "sarhan-anbiya", group: "seerah", ar: "قصص الأنبياء والرسل من آدم إلى نبينا محمد ﷺ", en: "Stories of the prophets and messengers, from Adam to our Prophet Muhammad ﷺ",
    parts: [{ list: "PLBFEt29we81TG2EolfpcXKDu8E7EPeKTN" }], strip: [...SARHAN_SIGN, /\s*-?\s*(?:ال)?مجلس\s*\(?\s*\d+\s*\)?\s*/, /قصص الأنبياء\s*(?:-\s*\d+\s*-)?\s*-?\s*/, /\s*-?\s*ب?مسجد قباء(?: بالمدينة النبوية)?\s*-?\s*/, /^\s*-\s*/],
    name: { rlGkhWzGvHo: "شرح الأرجوزة المحبرة في التاريخ لعلي بن الجهم", rWjE77xWLc4: "شرح الأرجوزة المحبرة في التاريخ لعلي بن الجهم" } },

  // ---- for children (also listed in the kids' corner, by topic) ----
  // topic: stories, iman, salah, dhikr, seerah. The episodes are short (most are one to three minutes).
  { id: "zadtv-qasas-quran", group: "kids", topic: "stories", ch: "zadtv", ar: "قصص من القرآن مع زيدو", en: "Stories from the Quran with Zaydu", by: "قناة زاد الفضائية", byEn: "Zad TV",
    parts: [{ list: "PLXwTDEZdV1jrXOEk-595IRVtKXgt-NXXq" }], skip: /أسماء الفائزين/, strip: [/\s*_\s*مسابقة قصص من القرآن.*$/] },
  { id: "zadtv-hayawan", group: "kids", topic: "stories", ch: "zadtv", ar: "قصص الحيوان من القرآن", en: "Stories of the animals in the Quran", by: "أ. عبد الله عنتر مع مجموعة من الأطفال", byEn: "ʿAbdullah ʿAntar with a group of children",
    parts: [{ list: "PLXwTDEZdV1jrn0TSBywtm0htCaAEiyP8J" }], strip: [/\s*\|\|.*$/] },
  { ...SARHAN, id: "sarhan-kids-qasas", group: "kids", topic: "stories", ar: "هيا نتعلم قصص القرآن والسنة", en: "Let’s learn the stories of the Quran and the Sunnah",
    parts: [{ list: "PLBFEt29we81QmdLHO7JAaq9j5AqEiS7t-" }] },
  { ...SARHAN, id: "sarhan-kids-usool", group: "kids", topic: "iman", ar: "الأصول الثلاثة للطفل المسلم: سؤال وجواب", en: "The Three Fundamental Principles for the Muslim child: questions and answers",
    parts: [{ list: "PLBFEt29we81TQtAhGD8s0pkgQlhIR3NFe" }], strip: [/^.*للأطفال باللغة العربية\s*-\s*/, /\s*ـ\s*هيا بنا نتعلم العقيدة.*$/],
    name: { "uGJ-f2UPwQs": "الأصل الثالث", oBnsIwWUbQM: "الأصل الثالث", "uc3zl-Qje0A": "الأصل الثالث", xPLTyjYWg_g: "الأصل الثالث" } }, // «الأصل الأول», «الأصل الثاني», «الأصل الثالث (1…4)»
  { ...SARHAN, id: "sarhan-kids-aqeedah", group: "kids", topic: "iman", ar: "هيا نتعلم العقيدة", en: "Let’s learn our creed",
    parts: [{ list: "PLBFEt29we81Rdx43eShxGkXPezxzivD-6" }], strip: SARHAN_SIGN,
    // The playlist also holds answers for grown-ups and clips of the other children's series: those are left out.
    skip: /الميت|أولياء الله|الصدق في الإعداد|البصيرة|المصائب|الرؤى|سبعون ألف|المعاصي|وأصلح بالهم|العبودية|حرف ال[غع]ين|سحر|أعمالنا|التمائم|كتاب الله احيانا|زكاة الفطر|كتاب صوتي|طالب العلم|الأصول الثلاثة وأدلتها|سلسلة (?:هيا نتعلم|المسلم الصغير)|دلائل النبوة|المسلم الصغير، متن/ },
  { ...SARHAN, id: "sarhan-kids-saghir", group: "kids", topic: "iman", ar: "سلسلة المسلم الصغير", en: "The Little Muslim series",
    parts: [{ list: "PLBFEt29we81SoWjw9n0QyIc1Wqzo1SqwF" }], skip: /الأصول الثلاثة وأدلتها/, // a series of its own (above)
    strip: [/\s*-?\s*سلسلة (?:المسلم الصغير|هيا نتعلم للطفل المسلم)\s*-?\s*/, ...SARHAN_SIGN, /^11 (?=المسلم الصغير)/, /(?<=^(?:إيماني|صلاتي|أخلاقي))\s*\d+/] },
  { ...SARHAN, id: "sarhan-kids-salah", group: "kids", topic: "salah", ar: "هيا نتعلم الوضوء والصلاة", en: "Let’s learn wudu and the prayer",
    parts: [{ list: "PLBFEt29we81TRNVyhltZV2SSC75ivdX2I" }],
    strip: [/\s*-?\s*سلسلة هيا نتعلم للطفل المسلم\s*-?\s*/, ...SARHAN_SIGN, /\s*(?:برواية حفص(?: عن عاصم)?\s*)?من المصحف المعلم(?:\s*برواية حفص عن عاصم)?\s*للقارىء.*$/, /\s*برواية حفص\s*$/],
    // Rulings a child does not need yet (and questions of grown-ups) are left out.
    skip: /الوتر|الجمع والقصر|السفينة|ثنتان|الأغسال|الغُسْل|الخفين|تيسير العبادة|مرأة|يؤم الناس|الجنازة|المَهر|الطائرة|المأموم/ },
  { id: "zadtv-awan-salah", group: "kids", topic: "salah", ch: "zadtv", ar: "أوان الصلاة: مسابقات الأطفال في الوضوء والصلاة", en: "Time for prayer: a children’s contest on wudu and the prayer", by: "قناة زاد الفضائية", byEn: "Zad TV",
    parts: [{ list: "PLXwTDEZdV1jp-Rso9SX_mmvk16bPonek4" }], strip: [/^برنامج مسابقات الأطفال\s*:\s*أوان الصلاة\s*\|\s*الحلقة\s*\d+(?:\s*والأخيرة)?\s*\|\s*/] },
  { ...SARHAN, id: "sarhan-kids-adhkar", group: "kids", topic: "dhikr", ar: "هيا نتعلم الأذكار", en: "Let’s learn the adhkar",
    parts: [{ list: "PLBFEt29we81SjZA2Mof4fM5_XEj3MAJDZ" }] },
  { ...SARHAN, id: "sarhan-kids-arbaeen", group: "kids", topic: "dhikr", ar: "أحاديث للأطفال من الأربعين النووية ورياض الصالحين", en: "Hadith for children, from an-Nawawi’s Forty and Riyad as-Salihin",
    parts: [{ list: "PLBFEt29we81TJ26CAzu8Jwu5w2nW9eunH" }], strip: [/،\s*(?:الأربعين النووية|رياض الصالحين)\s*$/, /^(?:\d+\s+)+/] },
  { ...SARHAN, id: "sarhan-kids-seerah", group: "kids", topic: "seerah", ar: "السيرة النبوية في مئة مقطع قصير", en: "The Prophet’s biography in a hundred short clips",
    parts: [{ list: "PLBFEt29we81QFcY0cYVUSjsohmy4PvmE-" }], strip: [/\d+/g, /\s*رقم\s*$/, /^\s*الأخيره\s*/] }, // the clips' numbers are scattered in the titles
  { ...SARHAN, id: "sarhan-kids-sahaba", group: "kids", topic: "seerah", ar: "هيا نتعلم سير الصحابة رضي الله عنهم", en: "Let’s learn the lives of the Companions",
    parts: [{ list: "PLBFEt29we81RliAGyIKaMvrsuLL5YPdRp" }] },
  // The same channel's children's lessons in other languages («العب وتعلّم»), one playlist a language; each is shown
  // to the readers of that interface language. A playlist with too few lessons of its own is left out (see KIDS_LANGS).
  ...Object.entries(KIDS_LANGS).map(([lang, [arName, enName, list, ar, en]]) => ({ ...SARHAN, id: `sarhan-kids-${lang}`, group: "kids", topic: "lang", lang,
    ar: ar || `العب وتعلّم: للأطفال ب${arName}`, en: en || `Play and learn: for children (${enName})`, parts: [{ list }], strip: LANG_STRIP, skip: LANG_SKIP })),
];
// Reviewed videos of IslamHouse.com, played from its own MP4 files (no YouTube): the item's attachments, gathered into
// parts by the subject each file name carries (ar_03_alfiqh.mp4), in the number the file name gives.
const FILMS = [
  { id: "ih-kids-manhaj", ih: 2837399, group: "kids", topic: "manhaj", ch: "islamhouse", ar: "ما لا يسع أطفال المسلمين جهله (مرئي)", en: "What Muslim children must not be unaware of (videos)",
    by: "مشروع «ما لا يسع أطفال المسلمين جهله»", byEn: "The “What Muslim Children Must Know” project",
    parts: [["akidah", "العقيدة", "Creed"], ["alfiqh", "الفقه", "Fiqh"], ["sirah", "السيرة النبوية", "The Prophet’s biography"], ["altafseer", "التفسير", "Tafsir"], ["alhadith", "الحديث", "Hadith"],
      ["aladab", "الآداب الإسلامية", "Islamic manners"], ["alakhlaq", "الأخلاق", "Character"], ["alakzar", "الأدعية والأذكار", "Duʿaʾ and adhkar"], ["collection", "منوعات", "Miscellaneous"]] },
];
// Promotional clips the academy puts in its playlists.
const NOT_A_LESSON = /برومو|ما ?هو برنامج أكاديمية زاد|دعوة للتسجيل/;

// Live channels (Saudi Broadcasting Authority, the streams the mp3quran.net API lists under live-tv), and the lessons of
// the Two Holy Mosques, which their channels broadcast on YouTube while each lesson is given (yt: the channel in CHANNELS).
const LIVE = [
  { id: "makkah", ar: "قناة القرآن الكريم", en: "Holy Quran channel", at: "المسجد الحرام، مكة المكرمة", atEn: "The Sacred Mosque, Makkah", url: "https://win.holol.com/live/quran/playlist.m3u8" },
  { id: "madinah", ar: "قناة السنة النبوية", en: "Prophetic Sunnah channel", at: "المسجد النبوي، المدينة المنورة", atEn: "The Prophet’s Mosque, Madinah", url: "https://win.holol.com/live/sunnah/playlist.m3u8" },
  { id: "haram-lessons", yt: "haram", ar: "دروس المسجد الحرام", en: "Lessons at the Sacred Mosque", at: "مكة المكرمة", atEn: "Makkah" },
  { id: "nabawi-lessons", yt: "nabawi", ar: "دروس المسجد النبوي", en: "Lessons at the Prophet’s Mosque", at: "المدينة المنورة", atEn: "Madinah" },
];

// Audio series (IslamHouse item ids), each complete from its first lesson. src: the publisher (IslamHouse source id)
// the item must come from; by default the official foundation of Shaykh Ibn ʿUthaymin.
const UTHAYMEEN = { by: "الشيخ محمد بن صالح العثيمين", byEn: "Shaykh Muhammad ibn Salih al-ʿUthaymin",
  src: 9144, source: "مؤسسة الشيخ محمد بن صالح العثيمين الخيرية", sourceEn: "Shaykh Muhammad ibn Salih al-ʿUthaymin Charitable Foundation" };
const LESSONS = [
  // Ibn ʿUthaymin's own explanation of this book on IslamHouse lacks its first tape, so this one is al-Qasim's (30 lessons).
  { id: "usool-thalatha", ih: 285433, group: "aqeedah", ar: "تيسير الوصول إلى ثلاثة الأصول", en: "Taysir al-Wusul: the Three Fundamental Principles",
    by: "الشيخ عبد المحسن بن محمد القاسم", byEn: "Shaykh ʿAbd al-Muhsin ibn Muhammad al-Qasim", src: 204110, source: "موقع نداء الإسلام", sourceEn: "Nidaa al-Islam website" },
  { id: "kitab-tawheed", ih: 2829117, group: "aqeedah", ar: "شرح كتاب التوحيد", en: "Kitab at-Tawhid" },
  { id: "wasitiya", ih: 2829144, group: "aqeedah", ar: "شرح العقيدة الواسطية", en: "Al-ʿAqida al-Wasitiyya" },
  { id: "aqeedat-ahl-sunnah", ih: 2829146, group: "aqeedah", ar: "شرح عقيدة أهل السنة والجماعة", en: "The Creed of Ahl as-Sunnah wal-Jamaʿah" },
  { id: "qawaid-muthla", ih: 2829148, group: "aqeedah", ar: "شرح القواعد المثلى في صفات الله وأسمائه الحسنى", en: "Al-Qawaʿid al-Muthla: the names and attributes of Allah" },
  { id: "bulugh-mukhtasar", ih: 2829151, group: "sunnah", ar: "شرح بلوغ المرام (الشرح المختصر)", en: "Bulugh al-Maram (the short commentary)" },
  { id: "bayquniya", ih: 2830779, group: "sunnah", ar: "شرح المنظومة البيقونية في مصطلح الحديث", en: "Al-Manzuma al-Bayquniyya (hadith terminology)" },
  { id: "fiqh-ibadat", ih: 2831627, group: "fiqh", ar: "مختصر فقه العبادات", en: "A summary of the fiqh of worship" },
  { id: "mumti-tahara", ih: 2830890, group: "fiqh", ar: "الشرح الممتع على زاد المستقنع: كتاب الطهارة", en: "Ash-Sharh al-Mumtiʿ: Purification" },
].map(s => ({ ...UTHAYMEEN, ...s })).concat([
  // ---- Tajweed and the readings. IslamHouse has no Arabic audio commentary on the matns (only Somali and Kurdish ones),
  // so the explanations are the video series above; here the lessons of Tajweed, and the matns read aloud chapter by
  // chapter, to memorise them with the matn library (#/mutun).
  { id: "amer-tajweed", ih: 174077, group: "tajweed", ar: "كيف نتعلم قراءة القرآن الكريم: السلسلة الميسرة لتعليم التجويد", en: "How to learn to read the Quran: Tajweed made easy",
    by: "الشيخ أحمد عامر", byEn: "Shaykh Ahmad ʿAmir", src: 174055, source: "الشيخ أحمد عامر", sourceEn: "Shaykh Ahmad ʿAmir" },
  { id: "zour-tartil", ih: 5164, group: "tajweed", ar: "دروس في ترتيل القرآن الكريم", en: "Lessons in reciting the Quran",
    by: "الشيخ فائز عبد القادر شيخ الزور", byEn: "Shaykh Faʾiz ʿAbd al-Qadir Shaykh az-Zur", src: 8038, source: "الشيخ فائز عبد القادر شيخ الزور", sourceEn: "Shaykh Faʾiz ʿAbd al-Qadir Shaykh az-Zur" },
  { id: "matn-tuhfa", ih: 276698, group: "tajweed", ar: "متن تحفة الأطفال (قراءة بأبوابه)", en: "Tuhfat al-Atfal, read chapter by chapter",
    by: "القارئ ياسر سلامة", byEn: "Yasir Salamah", src: 8322, source: "القارئ ياسر سلامة", sourceEn: "Yasir Salamah" },
  { id: "matn-jazariyya", ih: 327602, group: "tajweed", ar: "متن المقدمة الجزرية (قراءة بأبوابه)", en: "Al-Muqaddimah al-Jazariyyah, read chapter by chapter",
    by: "القارئ عادل السنيد", byEn: "ʿAdil as-Sunayd", src: 204110, source: "موقع نداء الإسلام", sourceEn: "Nidaa al-Islam website" },
  { id: "matn-shatibiyya", ih: 289087, group: "tajweed", ar: "متن الشاطبية (قراءة بأبوابه)", en: "Ash-Shatibiyyah, read chapter by chapter",
    by: "الشيخ مشاري بن راشد العفاسي", byEn: "Shaykh Mishari ibn Rashid al-ʿAfasi", src: 204110, source: "موقع نداء الإسلام", sourceEn: "Nidaa al-Islam website" },
  { id: "matn-durrah", ih: 289096, group: "tajweed", ar: "متن الدرة المضية (قراءة بأبوابه)", en: "Ad-Durrah al-Mudiyyah, read chapter by chapter",
    by: "الشيخ مشاري بن راشد العفاسي", byEn: "Shaykh Mishari ibn Rashid al-ʿAfasi", src: 204110, source: "موقع نداء الإسلام", sourceEn: "Nidaa al-Islam website" },
  { id: "matn-tayyiba", ih: 289561, group: "tajweed", ar: "متن طيبة النشر (قراءة بأبوابه)", en: "Tayyibat an-Nashr, read chapter by chapter",
    by: "القارئ ياسر بن إبراهيم المزروعي", byEn: "Yasir ibn Ibrahim al-Mazruʿi", src: 204110, source: "موقع نداء الإسلام", sourceEn: "Nidaa al-Islam website" },
]);

// ---------- fetching (with a file cache) ----------
fs.mkdirSync(CACHE, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cached = async (name, fn) => {
  const f = path.join(CACHE, name);
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  const v = await fn(); fs.writeFileSync(f, JSON.stringify(v)); return v;
};
async function retry(fn, what) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) { if (i >= 3) throw new Error(`${what}: ${e.message}`); await sleep(1500 * (i + 1)); }
  }
}

// ---------- YouTube playlists ----------
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
const YT_HEADERS = { "User-Agent": UA, "Accept-Language": "ar,en;q=0.8", "Cookie": "CONSENT=YES+1; SOCS=CAI" };
const walk = (o, f) => { if (!o || typeof o !== "object") return; if (f(o) === false) return; for (const k in o) walk(o[k], f); };
const text = x => x?.simpleText ?? x?.runs?.map(r => r.text).join("") ?? x?.content ?? "";
const seconds = s => String(s || "").split(":").reduce((a, x) => a * 60 + Number(x), 0) || 0;

async function playlist(list) {
  const html = await fetch(`https://www.youtube.com/playlist?list=${list}&hl=ar`, { headers: YT_HEADERS }).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); });
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s); if (!m) throw new Error("no playlist data");
  const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1], ver = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1];
  const data = JSON.parse(m[1]);
  const vids = []; let token = null;
  // The first continuation in a response belongs to the list (a later one belongs to the page around it).
  const collect = d => walk(d, o => {
    if (o.lockupViewModel?.contentType === "LOCKUP_CONTENT_TYPE_VIDEO") {
      const l = o.lockupViewModel; let dur = "";
      walk(l.contentImage, x => { if (x.thumbnailBadgeViewModel) { dur = x.thumbnailBadgeViewModel.text; return false; } });
      vids.push({ id: l.contentId, title: text(l.metadata?.lockupMetadataViewModel?.title), sec: seconds(dur) }); return false;
    }
    if (o.continuationItemViewModel) { token ||= o.continuationItemViewModel.continuationCommand?.innertubeCommand?.continuationCommand?.token; return false; }
  });
  collect(data);
  while (token) {
    const t = token; token = null;
    collect(await fetch(`https://www.youtube.com/youtubei/v1/browse?key=${key}&prettyPrint=false`, { method: "POST", headers: { ...YT_HEADERS, "Content-Type": "application/json" },
      body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: ver, hl: "ar" } }, continuation: t }) }).then(r => r.json()));
  }
  let owner = "", title = data.metadata?.playlistMetadataRenderer?.title || "";
  walk(data.header, o => { if (o.browseEndpoint?.browseId?.startsWith("UC")) { owner = o.browseEndpoint.browseId; return false; } });
  if (!vids.length) throw new Error("empty playlist");
  return { title, owner, vids };
}
// When a video was published (YYYY-MM-DD…), from YouTube's player data (watch pages are rate-limited sooner); "" when unknown.
async function published(id) {
  const j = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", { method: "POST", headers: { ...YT_HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20261019.01.00", hl: "ar" } }, videoId: id }) })
    .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  return j.microformat?.playerMicroformatRenderer?.publishDate || j.microformat?.playerMicroformatRenderer?.uploadDate || "";
}
// 200: plays in other sites. 401: embedding turned off. 400/403/404: private, removed or blocked.
const embeddable = id => fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}&format=json`, { headers: { "User-Agent": UA } }).then(r => r.status);
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } })); return out; }

// Episode titles repeat the series, the teacher and the channel; the app keeps what tells the episodes apart
// (an episode with nothing of its own is shown by its number).
const digits = s => s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660));
const INVISIBLE = new RegExp("[" + String.fromCodePoint(0x200E, 0x200F, 0x200B) + "]", "g"); // direction marks and zero-width spaces
const LEAD_NUM = /^(?:م\.?\s*)?(\d+)\s*(?:من\s*\d+)?\s*(?:[-.)–:]|(?=\D))\s*/; // «01-», «1 من 220|», «م. 1 -», «٤.»
const SPLIT = /\s*(?:--|[|/])\s*|\s+[-–ـ]\s*|\s*[-–ـ]\s+|(?<!\d)-|-(?!\d)/; // a hyphen between two digits is a range
const JUNK = [
  /^(?:المحاضرة|الحلقة|الدرس|المقطع|م\.?)\s*\d+$/, /^\d+$/, /^(?:المستوى|الدورة)/,
  /^(?:د\.|أ\.\s?د|ش\.|الشيخ|فضيلة|معالي|سماحة|الأستاذ)/, // the teacher, already shown with the series
  /^(?:مشروع )?كبار العلماء$|^(?:برنامج )?أكاديمية زاد$|^(?:ال)?(?:عقيدة|فقه|تفسير|حديث)$|^السيرة(?: النبوية)?$/,
  /^بجودة عالية|^\[(?:HD|4K)\]$/,
];
// «#مباشر» and «#بث_مباشر» only say the lesson was broadcast live; any other hashtag is a word of the title («#ابن عثيمين»).
const hashtags = s => s.replace(/#(?:بث_)?مباشر/g, " ").replace(/#(\S+)/g, (m, w) => w.replace(/_/g, " "));
// A Hijri date, with its weekday and the prayer the lesson followed: «الاثنين 08-02-1446 بعد المغرب».
const LESSON_DATE = /(?:السبت|الأحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الخميس|الجمعة)?\s*\d{1,2}\s*-\s*\d{1,2}\s*-\s*\d{4}\s*(?:هـ)?(?:\s*(?:بعد\s*)?(?:صلاة\s*)?(?:الفجر|الظهر|العصر|المغرب|العشاء))?/g;
const numless = s => s.replace(/^\d+\s*/, "").replace(/\s*\d+(\s*\))?$/, "$1").trim(); // «… 12», «( … 02 )»
// A channel that signs its titles (tags: false): every hashtag goes, with the flag of the language and the number of the
// channel's own index («86/01 …», «… 65/04»).
const FLAGS = new RegExp("[" + String.fromCodePoint(0x1F1E6) + "-" + String.fromCodePoint(0x1F1FF) + "]", "gu");
const unsigned = s => s.replace(/#\S+/g, " ").replace(FLAGS, " ").replace(/\s+/g, " ").trim().replace(/^\d{2,3}\/\d{2}(?=\s)|\s\d{2,3}\/\d{2}$/g, " ");
function cleanTitles(titles, strip = [], tags = true) {
  const prep = titles.map(t => {
    let s = digits(t.replace(INVISIBLE, "").replace(/\s+/g, " ").trim());
    s = (tags ? hashtags(s) : unsigned(s)).replace(LESSON_DATE, " ");
    for (const re of strip) s = s.replace(re, " ");
    return s.replace(/\s+/g, " ").trim().replace(/^[\s|–-]+/, "").replace(LEAD_NUM, "").replace(/\s+/g, " ").trim();
  });
  const segs = prep.map(t => t.split(SPLIT).map(s => s.trim()).filter(Boolean));
  // «شرح صفة الصلاة 12» repeats the series name with the episode number: compare segments without their numbers.
  const freq = new Map(); segs.forEach(ss => new Set(ss.map(numless)).forEach(s => freq.set(s, (freq.get(s) || 0) + 1)));
  const common = s => titles.length >= 4 && numless(s).length >= 4 && freq.get(numless(s)) >= titles.length * 0.5;
  return segs.map(ss => ss.filter(s => !common(s) && !JUNK.some(re => re.test(s))).join(" – ")
    .replace(/^[\s\-–ـ.:|/]+|[\s\-–ـ.:|/]+$/g, "").replace(/\s+/g, " "));
}
// Some playlists were filled out of order (even newest first). When the titles number their episodes, the episodes go in
// that order: the first way of numbering that gives at least 9 in 10 titles a number of their own wins; titles without one
// keep their place after the numbered ones.
const NUMBERINGS = [
  t => t.match(LEAD_NUM)?.[1],                                   // «01- …», «1 من 220|…», «م. 3 - …»
  t => t.match(/(?:المحاضرة|الحلقة|الدرس|المقطع|اللقاء)\s*(\d+)/)?.[1],
  t => t.match(/\[(\d+)\]/)?.[1],                                // «السيرة النبوية [12] …»
  t => t.match(/\((\d+)\)/)?.[1],                                // «… (8) …»
  t => t.split("|")[0].trim().match(/(\d+)$/)?.[1],              // «… عمدة الأحكام 13», «… 81 | الشيخ …»
  t => t.match(/(\d+)\s*\)/)?.[1],                               // «( شرح رسالة في التوحيد 02 )»
];
function byNumber(vids) {
  const plain = t => hashtags(digits(t.replace(/\s+/g, " ").trim())).replace(LESSON_DATE, "").replace(/^[\s|–-]+/, "");
  for (const way of NUMBERINGS) {
    const n = vids.map(v => { const x = way(plain(v.title)); return x == null ? null : Number(x); });
    const numbered = n.filter(x => x != null);
    if (numbered.length < Math.max(2, vids.length * 0.9) || new Set(numbered).size !== numbered.length) continue;
    return vids.map((v, i) => [v, n[i] ?? Infinity, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([v]) => v);
  }
  return vids;
}

// The same clip uploaded twice: the same words (whatever the tags, spaces and marks around them) and the same length.
const same = v => unsigned(v.title).replace(/[^\p{L}\p{N}]+/gu, "") + "|" + v.sec;
// «فتح مكة», «فتح مكة», «فتح مكة» one after another → «فتح مكة (1)», «فتح مكة (2)», «فتح مكة (3)».
function counted(titles) {
  const out = titles.slice();
  for (let i = 0; i < out.length;) {
    let j = i; while (j + 1 < titles.length && titles[j + 1] && titles[j + 1] === titles[i]) j++;
    if (j > i) for (let k = i; k <= j; k++) out[k] = `${titles[k]} (${k - i + 1})`;
    i = j + 1;
  }
  return out;
}

async function buildVideos() {
  const oembed = fs.existsSync(path.join(CACHE, "oembed.json")) ? JSON.parse(fs.readFileSync(path.join(CACHE, "oembed.json"), "utf8")) : {};
  const dates = fs.existsSync(path.join(CACHE, "dates.json")) ? JSON.parse(fs.readFileSync(path.join(CACHE, "dates.json"), "utf8")) : {};
  const series = [];
  // --only: the series not asked for stay as the present file has them (their playlists are not read again).
  const file = path.join(ROOT, "www", "data", "videos.json");
  const old = ONLY ? new Map(JSON.parse(fs.readFileSync(file, "utf8")).series.map(s => [s.id, s])) : null;
  for (const s of VIDEOS) {
    if (ONLY && !wanted(s)) { if (old.has(s.id)) series.push(old.get(s.id)); else console.log(`- ${s.id}: not in the present file, and not asked for`); continue; }
    const ch = CHANNELS[s.ch]; const parts = [];
    for (const p of s.parts) {
      const pl = await cached(`yt-${p.list}.json`, () => retry(() => playlist(p.list), p.list));
      if (pl.owner !== ch.yt) throw new Error(`${s.id}: playlist ${p.list} belongs to ${pl.owner}, not ${s.ch} (${ch.yt})`);
      // A playlist may list a video twice; a channel that signs its titles also uploads some clips twice.
      const seen = new Set(), twice = v => { const keys = [v.id, ...(s.tags === false ? [same(v)] : [])]; const was = keys.some(k => seen.has(k)); keys.forEach(k => seen.add(k)); return was; };
      const vids = pl.vids.filter(v => !NOT_A_LESSON.test(v.title) && (!s.only || s.only.test(v.title)) && !(s.skip && s.skip.test(v.title)) && !twice(v));
      await pool(vids.filter(v => oembed[v.id] == null), 8, async v => { oembed[v.id] = await retry(() => embeddable(v.id), v.id); });
      let ok = vids.filter(v => oembed[v.id] === 200);
      if (ch.dated && ok.length > 1) {
        // Watch pages are rate-limited (HTTP 429), so only the first and last episode are dated: a playlist that runs
        // newest first is turned round. Numbered titles are then put in their exact order below.
        for (const v of [ok[0], ok[ok.length - 1]]) if (!dates[v.id]) {
          try { dates[v.id] = await retry(() => published(v.id), v.id); } catch (e) { console.log(`  ${e.message}`); }
          await sleep(700);
        }
        fs.writeFileSync(path.join(CACHE, "dates.json"), JSON.stringify(dates));
        const [a, b] = [dates[ok[0].id], dates[ok[ok.length - 1].id]];
        if (!a || !b) console.log(`  ${s.id} ${p.list}: no publish date, kept in the playlist's order`);
        else if (a > b) ok = ok.slice().reverse();
      }
      if (!s.keep) ok = byNumber(ok);
      const dropped = vids.length - ok.length;
      if (dropped) console.log(`  ${s.id} ${p.list}: ${dropped} video(s) cannot play inside the app, left out`);
      let titles = cleanTitles(ok.map(v => v.title), s.strip, s.tags !== false).map((t, i) => s.name?.[ok[i].id] ?? t);
      if (s.count) titles = counted(titles);
      parts.push({ ...(p.ar ? { ar: p.ar, en: p.en } : {}), list: p.list, eps: ok.map((v, i) => [v.id, titles[i], v.sec]) });
    }
    const n = parts.reduce((a, p) => a + p.eps.length, 0);
    if (s.lang && n < MIN_LANG_EPISODES) { console.log(`- ${s.group.padEnd(7)} ${s.id}: only ${n} episodes, left out`); continue; }
    console.log(`✓ ${s.group.padEnd(7)} ${s.id}: ${n} episodes`);
    series.push({ id: s.id, group: s.group, ...(s.topic ? { topic: s.topic } : {}), ...(s.lang ? { lang: s.lang } : {}), ch: s.ch, ar: s.ar, en: s.en, by: s.by, byEn: s.byEn, parts });
  }
  fs.writeFileSync(path.join(CACHE, "oembed.json"), JSON.stringify(oembed));
  fs.writeFileSync(path.join(CACHE, "dates.json"), JSON.stringify(dates));
  for (const s of FILMS) series.push(ONLY && !wanted(s) && old.has(s.id) ? old.get(s.id) : await film(s));
  const out = {
    built: new Date().toISOString().slice(0, 10),
    note: "Video lesson series from the scholars' own YouTube channels, in each playlist's order (scripts/build-series.js), reviewed videos of IslamHouse.com (mp4), and the live Quran and Sunnah channels. Rebuild with: npm run series",
    channels: Object.fromEntries(Object.entries(CHANNELS).map(([k, c]) => [k, { ar: c.ar, en: c.en, ...(c.yt ? { yt: c.yt } : { url: c.url }) }])),
    live: LIVE, series,
  };
  fs.writeFileSync(file, JSON.stringify(out) + "\n");
}

// ---------- IslamHouse video series (MP4 files) ----------
// How long an MP4 file plays, from the mvhd box at its start (these files are written «fast start»); 0 when not found.
async function mp4Seconds(url) {
  const r = await fetch(url, { headers: { Range: "bytes=0-262143" } }); if (r.status !== 206 && !r.ok) throw new Error("HTTP " + r.status);
  const buf = Buffer.from(await r.arrayBuffer()), i = buf.indexOf("mvhd"); if (i < 0 || i + 36 > buf.length) return 0;
  const [scale, length] = buf[i + 4] === 1 ? [buf.readUInt32BE(i + 24), Number(buf.readBigUInt64BE(i + 28))] : [buf.readUInt32BE(i + 16), buf.readUInt32BE(i + 20)];
  return scale ? Math.round(length / scale) : 0;
}
async function film(s) {
  const j = await cached(`ih-${s.ih}.json`, () => retry(() => fetch(`${IH}/main/get-item/${s.ih}/ar/json`).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }), "islamhouse " + s.ih));
  const files = (j.attachments || []).filter(a => a.extension_type === "MP4" && /^https:\/\/d1\.islamhouse\.com\/.+\.mp4$/.test(a.url));
  const secs = await cached(`ih-${s.ih}-seconds.json`, async () => Object.fromEntries(await pool(files, 4, async a => [a.url, await retry(() => mp4Seconds(a.url), a.url)])));
  const parts = s.parts.map(([key, ar, en]) => {
    // ar_03_alfiqh.mp4: the third film of the fiqh part (the site's own description numbers one of them wrongly).
    const mine = files.map(a => [a, /\/[a-z]+_(\d+)_([a-z]+)\.mp4$/.exec(a.url)]).filter(([, m]) => m && m[2] === key).sort((a, b) => a[1][1] - b[1][1]);
    if (!mine.length) throw new Error(`${s.id}: no films for ${key}`);
    return { ar, en, eps: mine.map(([a]) => [a.url, "", secs[a.url] || 0]) };
  });
  const n = parts.reduce((a, p) => a + p.eps.length, 0);
  if (n !== files.length) throw new Error(`${s.id}: ${files.length - n} film(s) of IslamHouse ${s.ih} belong to no part`);
  console.log(`✓ ${s.group.padEnd(7)} ${s.id}: ${n} films`);
  return { id: s.id, group: s.group, topic: s.topic, ch: s.ch, ar: s.ar, en: s.en, by: s.by, byEn: s.byEn, mp4: true, ih: s.ih, parts };
}

// ---------- IslamHouse audio series ----------
async function buildLessons() {
  const series = [];
  for (const s of LESSONS) {
    const j = await cached(`ih-${s.ih}.json`, () => retry(() => fetch(`${IH}/main/get-item/${s.ih}/ar/json`).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }), "islamhouse " + s.ih));
    if (!j.prepared_by?.some(p => p.id === s.src)) throw new Error(`${s.id}: IslamHouse ${s.ih} is not from source ${s.src} (${s.source})`);
    const files = j.attachments.filter(a => a.extension_type === "MP3").sort((a, b) => a.order - b.order);
    if (!files.length) throw new Error(`${s.id}: no MP3 files`);
    series.push({ id: s.id, group: s.group, ar: s.ar, en: s.en, by: s.by, byEn: s.byEn, source: s.source, sourceEn: s.sourceEn, ih: s.ih,
      tracks: files.map(a => [a.url, a.description.replace(/\s+/g, " ").trim()]) });
    console.log(`✓ ${s.group.padEnd(7)} ${s.id}: ${files.length} lessons`);
  }
  const out = {
    built: new Date().toISOString().slice(0, 10),
    note: "Recorded lesson series played one after another on the radio page: the MP3 files the scholars' foundations published on IslamHouse.com (scripts/build-series.js). Rebuild with: npm run series",
    series,
  };
  fs.writeFileSync(path.join(ROOT, "www", "data", "lessons.json"), JSON.stringify(out) + "\n");
}

// --only=kids,sarhan-anbiya: build just these series (ids, or a whole group by its name) and keep the rest of
// www/data/videos.json as it is; the audio series are then left alone too.
const ONLY = (list => list.length ? list : null)((process.argv.find(a => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean));
const wanted = s => ONLY.includes(s.id) || ONLY.includes(s.group);

module.exports = { VIDEOS, FILMS, LIVE, LESSONS, CHANNELS };
if (require.main === module) (async () => {
  if (!ONLY) await buildLessons();
  await buildVideos();
})().catch(e => { console.error("✗ " + e.message); process.exit(1); });
