/**
 * Locks the student bank to the pre-adult snapshot and checks the adult
 * bank against the confirmed 2026-11-29 spec (poles, Q14, blurbs).
 * Run: node js/mbti.test.js
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const mbti = require("./mbti.js");

const snap = JSON.parse(
  fs.readFileSync(path.join(__dirname, "mbti-student-snapshot.json"), "utf8")
);
const expected = JSON.parse(
  fs.readFileSync(path.join(__dirname, "mbti-adult-expected.json"), "utf8")
);

assert.deepStrictEqual(mbti.questions.student, snap.questions);
assert.deepStrictEqual(mbti.types, snap.types);

const source = fs.readFileSync(path.join(__dirname, "mbti.js"), "utf8");
assert.ok(
  !/\blocalStorage\s*\.\s*(getItem|setItem|removeItem|clear)\b/.test(source),
  "version and answers must not touch localStorage"
);

assert.strictEqual(mbti.questions.adult.length, 32);
assert.deepStrictEqual(mbti.questions.adult, expected.questions);

const poles = [
  "EI", "IE", "EI", "IE", "EI", "IE", "EI", "IE",
  "SN", "NS", "SN", "NS", "SN", "NS", "SN", "NS",
  "TF", "FT", "TF", "FT", "TF", "FT", "TF", "FT",
  "JP", "PJ", "JP", "PJ", "JP", "PJ", "JP", "PJ",
];
const dims = { EI: "EI", SN: "SN", TF: "TF", JP: "JP" };
const counts = { EI: 0, SN: 0, TF: 0, JP: 0 };
mbti.questions.adult.forEach(function (q, i) {
  assert.strictEqual(q.id, i + 1);
  assert.deepStrictEqual(q.options.map(function (opt) { return opt.key; }), ["A", "B"]);
  assert.strictEqual(q.options[0].pole + q.options[1].pole, poles[i]);
  assert.ok(dims[q.dim], "unknown dim " + q.dim);
  counts[q.dim] += 1;
  assert.notStrictEqual(q.zh, mbti.questions.student[i].zh);
});
assert.deepStrictEqual(counts, { EI: 8, SN: 8, TF: 8, JP: 8 });

const q14 = mbti.questions.adult[13];
assert.strictEqual(q14.dim, "SN");
assert.strictEqual(q14.zh, "處理新資料時，你較先看？");
assert.strictEqual(q14.en, "When working with new information, you first look at:");
assert.strictEqual(q14.options[0].pole, "N");
assert.strictEqual(q14.options[0].zh, "整體趨勢和可能性");
assert.strictEqual(q14.options[0].en, "Overall trends and possibilities");
assert.strictEqual(q14.options[1].pole, "S");
assert.strictEqual(q14.options[1].zh, "具體數字和例子");
assert.strictEqual(q14.options[1].en, "Specific numbers and examples");

const banned = ["同學", "課堂", "老師", "功課", "書包", "校園", "點名", "組長", "classmate", "classroom", "homework"];
const adultText = JSON.stringify(mbti.questions.adult) + JSON.stringify(mbti.adultBlurbs);
banned.forEach(function (word) {
  assert.ok(!adultText.includes(word), "adult copy contains " + word);
});

const codes = Object.keys(snap.types);
assert.strictEqual(codes.length, 16);
codes.forEach(function (code) {
  const spec = expected.blurbs[code];
  assert.ok(spec, "missing spec blurb " + code);
  assert.deepStrictEqual(mbti.adultBlurbs[code], { zh: spec.zh, en: spec.en });
  assert.strictEqual(mbti.types[code].name.zh, spec.name_zh);
  assert.strictEqual(mbti.types[code].name.en, spec.name_en);
  assert.notStrictEqual(mbti.adultBlurbs[code].zh, mbti.types[code].blurb.zh);
  assert.notStrictEqual(mbti.adultBlurbs[code].en, mbti.types[code].blurb.en);
  const zhSentences = spec.zh.split("。").filter(Boolean).length;
  const enSentences = spec.en.split(/[.!?]+/).filter(function (part) { return part.trim(); }).length;
  assert.ok(zhSentences >= 3 && zhSentences <= 5, code + " zh sentences " + zhSentences);
  assert.ok(enSentences >= 3 && enSentences <= 5, code + " en sentences " + enSentences);
});

function tieAnswers(bank) {
  const tally = {};
  return bank.map(function (q) {
    const pair = q.options.map(function (opt) { return opt.pole; });
    tally[pair[0]] = tally[pair[0]] || 0;
    tally[pair[1]] = tally[pair[1]] || 0;
    const pick = tally[pair[0]] <= tally[pair[1]] ? pair[0] : pair[1];
    tally[pick] += 1;
    return pick;
  });
}

function answersFor(bank, want) {
  return bank.map(function (q) {
    const hit = q.options.find(function (opt) { return opt.pole === want[q.dim]; });
    assert.ok(hit, "no option for " + want[q.dim]);
    return hit.pole;
  });
}

assert.deepStrictEqual(mbti.tiePole, { EI: "I", SN: "N", TF: "F", JP: "P" });
assert.strictEqual(
  mbti.scoreAnswers(tieAnswers(mbti.questions.student), mbti.questions.student).code,
  "INFP"
);
assert.strictEqual(
  mbti.scoreAnswers(tieAnswers(mbti.questions.adult), mbti.questions.adult).code,
  "INFP"
);
assert.strictEqual(
  mbti.scoreAnswers(
    answersFor(mbti.questions.adult, { EI: "E", SN: "N", TF: "T", JP: "J" }),
    mbti.questions.adult
  ).code,
  "ENTJ"
);
assert.strictEqual(
  mbti.scoreAnswers(
    answersFor(mbti.questions.student, { EI: "I", SN: "S", TF: "F", JP: "P" }),
    mbti.questions.student
  ).code,
  "ISFP"
);
assert.strictEqual(mbti.scoreAnswers([], mbti.questions.student).code, "INFP");

console.log("mbti tests passed");
