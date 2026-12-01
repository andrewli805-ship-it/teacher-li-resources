/**
 * Gates, i18n keys, and the empty-apiBase client for class audio summary.
 * Run: node js/class-audio-summary.test.js
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const cas = require("./class-audio-summary.js");

const root = path.join(__dirname, "..");
const i18n = fs.readFileSync(path.join(__dirname, "i18n.js"), "utf8");
const source = fs.readFileSync(path.join(__dirname, "class-audio-summary.js"), "utf8");
const config = fs.readFileSync(path.join(__dirname, "class-audio-summary-config.js"), "utf8");
const html = fs.readFileSync(path.join(root, "apps/class-audio-summary.html"), "utf8");
const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
const apps = fs.readFileSync(path.join(root, "apps/index.html"), "utf8");

const KEYS = [
  "card.classAudioSummary.title",
  "card.classAudioSummary.sub",
  "page.app.classAudioSummary",
  "page.lead.classAudioSummary",
  "cas.setup.title",
  "cas.setup.lead",
  "cas.lang.legend",
  "cas.lang.yue",
  "cas.lang.yue.sub",
  "cas.lang.en",
  "cas.lang.en.sub",
  "cas.lang.zh",
  "cas.lang.zh.sub",
  "cas.tpl.legend",
  "cas.tpl.lesson",
  "cas.tpl.lesson.sub",
  "cas.tpl.parents",
  "cas.tpl.parents.sub",
  "cas.tpl.staff",
  "cas.tpl.staff.sub",
  "cas.continue",
  "cas.back",
  "cas.consent.title",
  "cas.consent.intro",
  "cas.consent.p1",
  "cas.consent.p2",
  "cas.consent.p3",
  "cas.consent.p4",
  "cas.consent.p5",
  "cas.consent.check",
  "cas.consent.confirm",
  "cas.capture.reminder",
  "cas.capture.oneAtATime",
  "cas.tab.record",
  "cas.tab.upload",
  "cas.record.start",
  "cas.record.pause",
  "cas.record.resume",
  "cas.record.stop",
  "cas.record.rec",
  "cas.record.paused",
  "cas.record.rerecord",
  "cas.record.warn2min",
  "cas.record.autoStop",
  "cas.record.liveName",
  "cas.upload.pick",
  "cas.upload.change",
  "cas.upload.hint",
  "cas.preview.meta",
  "cas.preview.noDuration",
  "cas.startPrepare",
  "cas.processing.title",
  "cas.processing.stay",
  "cas.processing.eta",
  "cas.processing.lock",
  "cas.step.upload",
  "cas.step.transcribe",
  "cas.step.summarise",
  "cas.step.wait",
  "cas.step.active",
  "cas.step.done",
  "cas.step.fail",
  "cas.cancel",
  "cas.result.title",
  "cas.result.keepHint",
  "cas.result.summary",
  "cas.result.map",
  "cas.result.transcript",
  "cas.result.showTranscript",
  "cas.result.hideTranscript",
  "cas.copy.summary",
  "cas.copy.map",
  "cas.copy.transcript",
  "cas.copy.done",
  "cas.print",
  "cas.another",
  "cas.backApps",
  "cas.emptySection",
  "cas.ask.title",
  "cas.ask.lead",
  "cas.ask.send",
  "cas.ask.placeholder",
  "cas.ask.pending",
  "cas.ask.you",
  "cas.ask.reply",
  "cas.ask.remaining",
  "cas.ask.exhausted",
  "cas.ask.q.lesson.1",
  "cas.ask.q.lesson.2",
  "cas.ask.q.lesson.3",
  "cas.ask.q.parents.1",
  "cas.ask.q.parents.2",
  "cas.ask.q.parents.3",
  "cas.ask.q.staff.1",
  "cas.ask.q.staff.2",
  "cas.ask.q.staff.3",
  "cas.confirm.leaveRecord",
  "cas.confirm.backCapture",
  "cas.err.micDenied",
  "cas.err.micMissing",
  "cas.err.micUnsupported",
  "cas.err.background",
  "cas.err.badType",
  "cas.err.tooLong",
  "cas.err.tooLarge",
  "cas.err.emptyAudio",
  "cas.err.needChoice",
  "cas.err.needConsent",
  "cas.err.noBackend",
  "cas.err.network",
  "cas.err.timeout",
  "cas.err.transcribe",
  "cas.err.summarise",
  "cas.retrySummary",
  "cas.err.ask",
  "cas.err.quota",
  "cas.err.generic",
  "cas.retry",
  "cas.out.lesson.1",
  "cas.out.lesson.2",
  "cas.out.lesson.3",
  "cas.out.lesson.4",
  "cas.out.parents.1",
  "cas.out.parents.2",
  "cas.out.parents.3",
  "cas.out.parents.4",
  "cas.out.parents.4.empty",
  "cas.out.staff.1",
  "cas.out.staff.2",
  "cas.out.staff.3",
];

KEYS.forEach(function (key) {
  const needle = '"' + key + '":';
  const count = i18n.split(needle).length - 1;
  assert.strictEqual(count, 2, key + " should exist in zh and en");
});

assert.ok(i18n.includes("這個工具的整理服務尚未接上，暫時不能送出音檔。請稍後再試。"));
assert.ok(i18n.includes("The preparing service is not connected yet, so audio cannot be sent. Please try again later."));
assert.ok(i18n.includes("音檔超過 45 分鐘上限。請改用較短的錄音，或先剪輯後再上載。"));
assert.ok(i18n.includes("檔案超過 50 MB 上限。請改用較小或已壓縮的音檔（例如 m4a、mp3 或 webm）。"));
assert.ok(i18n.includes("未能讀取時長，將以檔案大小檢查上限。大小 {size}。"));

assert.ok(/apiBase:\s*""/.test(config));
assert.ok(!/https?:\/\//.test(config));
assert.ok(!/localStorage|sessionStorage|indexedDB/i.test(config));
assert.ok(!/\bsk-[A-Za-z0-9]{8,}/.test(config + source));
assert.ok(!/authorization\s*:/i.test(source));
assert.ok(!/api[_-]?key\s*[:=]/i.test(config + source));

assert.ok(!/\.click\s*\(/.test(source));
assert.ok(!/localStorage\s*\./.test(source));
assert.ok(!/indexedDB\s*\.\s*[A-Za-z]/i.test(source));
assert.ok(!/location\.hash/.test(source));
assert.ok(/params\.get\("casLayout"\) !== "1"/.test(source));
const sets = source.match(/sessionStorage\.setItem\([^;]+;/g) || [];
assert.deepStrictEqual(sets.sort(), [
  "sessionStorage.setItem(CHOICE_LANG, state.language);",
  "sessionStorage.setItem(CHOICE_TPL, state.template);",
].sort());

assert.ok(html.includes("cas-file-label"));
assert.ok(html.includes('id="cas-file"'));
assert.ok(html.includes("audio/x-m4a"));
assert.ok(html.includes(".m4a"));
assert.ok(!/\.click\s*\(/.test(html));
assert.ok(html.includes('data-nav="apps"'));
assert.ok(html.includes('class="cas-page"'));
assert.ok(html.includes("class-audio-summary-config.js"));

function cardAfterCampus(page, href) {
  const campus = page.indexOf("card.campusChat.title");
  const card = page.indexOf("card.classAudioSummary.title");
  assert.ok(campus !== -1 && card > campus);
  assert.strictEqual(page.split("card.classAudioSummary.title").length - 1, 1);
  assert.ok(page.includes('href="' + href + '"'));
  assert.ok(!page.includes("class-audio-summary.html#"));
}
cardAfterCampus(home, "apps/class-audio-summary.html");
cardAfterCampus(apps, "class-audio-summary.html");

["gallery/index.html", "homework/index.html", "homework/portal.html"].forEach(function (file) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  assert.ok(!text.includes("class-audio-summary"), file);
});

assert.strictEqual(cas.LIMITS.maxDurationSec, 45 * 60);
assert.strictEqual(cas.LIMITS.maxBytes, 50 * 1024 * 1024);
assert.strictEqual(cas.LIMITS.maxQuestions, 8);

function audio(extra) {
  return Object.assign({ size: 1000, durationSec: 60, durationState: "known" }, extra);
}

assert.strictEqual(cas.assessAudio(audio({ durationSec: 45 * 60, size: cas.LIMITS.maxBytes })).ok, true);
assert.deepStrictEqual(cas.assessAudio(audio({ durationSec: 45 * 60 + 1 })).errors, ["tooLong"]);
assert.deepStrictEqual(cas.assessAudio(audio({ size: cas.LIMITS.maxBytes + 1 })).errors, ["tooLarge"]);
assert.deepStrictEqual(
  cas.assessAudio(audio({ durationSec: 46 * 60, size: cas.LIMITS.maxBytes + 1 })).errors,
  ["tooLarge", "tooLong"]
);
assert.deepStrictEqual(cas.assessAudio(audio({ durationSec: null, durationState: "unknown" })).errors, []);
assert.deepStrictEqual(cas.assessAudio(audio({ size: 0, durationSec: 0 })).errors, ["empty"]);
assert.deepStrictEqual(cas.assessAudio(audio({ durationSec: 0 })).errors, ["empty"]);

assert.strictEqual(cas.canStart({
  consentAccepted: true,
  language: "yue",
  template: "lesson",
  audio: audio(),
  apiBase: "",
}), false);
assert.strictEqual(cas.canStart({
  consentAccepted: false,
  language: "yue",
  template: "lesson",
  audio: audio(),
  apiBase: "https://example.test",
}), false);
assert.strictEqual(cas.canStart({
  consentAccepted: true,
  language: "yue",
  template: "lesson",
  audio: audio(),
  busy: true,
  apiBase: "https://example.test",
}), false);
assert.strictEqual(cas.canStart({
  consentAccepted: true,
  language: "yue",
  template: "lesson",
  audio: audio(),
  durationPending: true,
  apiBase: "https://example.test",
}), false);
assert.strictEqual(cas.canStart({
  consentAccepted: true,
  language: "yue",
  template: "lesson",
  audio: audio(),
  apiBase: "https://example.test",
}), true);

assert.strictEqual(cas.fileAllowed("lesson.m4a", ""), true);
assert.strictEqual(cas.fileAllowed("lesson.mp4", "video/mp4"), true);
assert.strictEqual(cas.fileAllowed("lesson.webm", "audio/webm"), true);
assert.strictEqual(cas.fileAllowed("lesson.mp3", "audio/mpeg"), true);
assert.strictEqual(cas.fileAllowed("lesson.wav", "audio/wav"), true);
assert.strictEqual(cas.fileAllowed("lesson.aac", ""), true);
assert.strictEqual(cas.fileAllowed("clip", "audio/mp4"), true);
assert.strictEqual(cas.fileAllowed("notes.txt", "text/plain"), false);
assert.strictEqual(cas.fileAllowed("song.ogg", "audio/ogg"), false);

assert.strictEqual(cas.formatClock(0), "00:00");
assert.strictEqual(cas.formatClock(65000), "01:05");
assert.strictEqual(cas.formatClock(45 * 60 * 1000), "45:00");
assert.strictEqual(cas.formatMinutes(38 * 60), "38");
assert.strictEqual(cas.formatMinutes(90), "1.5");
assert.strictEqual(cas.formatSize(21 * 1024 * 1024), "21 MB");

const parents = cas.normalizeSummary({ "1": ["更新"], "4": [] }, "parents");
assert.strictEqual(parents[3].headingKey, "cas.out.parents.4");
assert.strictEqual(parents[3].emptyKey, "cas.out.parents.4.empty");
assert.deepStrictEqual(parents[3].points, []);
assert.strictEqual(cas.normalizeSummary(null, "staff").length, 3);
assert.strictEqual(cas.normalizeSummary({ sections: [{ points: ["甲"] }] }, "lesson")[0].points[0], "甲");

const map = cas.normalizeMap({
  title: "課題",
  branches: [{ title: "重點", points: ["一句"] }],
});
assert.strictEqual(map.title, "課題");
assert.strictEqual(map.branches[0].points[0], "一句");

assert.strictEqual(cas.interpretPrepare(200, {
  transcript: "hello",
  summary: { "1": ["a"] },
  map: { title: "T", branches: [] },
}).done, true);
assert.strictEqual(cas.interpretPrepare(200, {
  error: "summarise_failed",
  transcript: "kept",
}).partial, true);
assert.strictEqual(cas.interpretPrepare(200, { error: "transcribe_failed" }).error, "transcribe");
assert.strictEqual(cas.interpretPrepare(200, { error: "unauthorized" }).error, "generic");
assert.strictEqual(cas.interpretPrepare(413, null).error, "tooLarge");
assert.strictEqual(cas.interpretPrepare(200, { jobId: "job-1", status: "upload" }).pending, true);

function jsonResponse(status, body) {
  return {
    status: status,
    json: function () { return Promise.resolve(body); },
  };
}

function blob() {
  return new Blob(["abc"], { type: "audio/wav" });
}

async function testClient() {
  let calls = 0;
  const empty = cas.runPrepare({
    apiBase: "  ",
    file: blob(),
    filename: "a.wav",
    language: "yue",
    template: "lesson",
    fetch: function () { calls += 1; return Promise.reject(new Error("should not send")); },
  });
  const emptyResult = await empty.promise;
  assert.strictEqual(emptyResult.error, "noBackend");
  assert.strictEqual(emptyResult.sent, false);
  assert.strictEqual(emptyResult.audioKept, true);
  assert.strictEqual(calls, 0);

  const network = await cas.runPrepare({
    apiBase: "https://example.test",
    file: blob(),
    filename: "a.wav",
    language: "yue",
    template: "lesson",
    fetch: function () { return Promise.reject(new TypeError("Failed to fetch")); },
  }).promise;
  assert.strictEqual(network.error, "network");
  assert.strictEqual(network.reached, false);
  assert.strictEqual(network.audioKept, true);

  const hung = cas.runPrepare({
    apiBase: "https://example.test",
    file: blob(),
    filename: "a.wav",
    language: "en",
    template: "staff",
    timeoutMs: 1000,
    fetch: function (_url, options) {
      return new Promise(function (_resolve, reject) {
        options.signal.addEventListener("abort", function () {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    },
  });
  hung.cancel();
  const cancelled = await hung.promise;
  assert.strictEqual(cancelled.error, "cancelled");
  assert.strictEqual(cancelled.audioKept, true);

  const timed = await cas.runPrepare({
    apiBase: "https://example.test",
    file: blob(),
    filename: "a.wav",
    language: "zh",
    template: "parents",
    timeoutMs: 20,
    fetch: function () { return new Promise(function () {}); },
  }).promise;
  assert.strictEqual(timed.error, "timeout");
  assert.strictEqual(timed.audioKept, true);

  let askBody = null;
  let askHeaders = null;
  const asked = await cas.runAsk({
    apiBase: "https://example.test",
    transcript: "notes",
    summary: { "1": ["point"] },
    template: "lesson",
    question: "作業呢？",
    language: "yue",
    fetch: function (url, options) {
      assert.strictEqual(url, "https://example.test/ask");
      askHeaders = options.headers;
      askBody = JSON.parse(options.body);
      return Promise.resolve(jsonResponse(200, { answer: "有提到練習。" }));
    },
  }).promise;
  assert.strictEqual(asked.ok, true);
  assert.strictEqual(asked.answer, "有提到練習。");
  assert.strictEqual(asked.reached, true);
  assert.deepStrictEqual(Object.keys(askBody).sort(), ["language", "question", "summary", "template", "transcript"]);
  assert.strictEqual(askBody.audio, undefined);
  assert.strictEqual(askHeaders.Authorization, undefined);
  assert.strictEqual(askHeaders["Content-Type"], "application/json");

  const missed = await cas.runAsk({
    apiBase: "https://example.test",
    transcript: "notes",
    summary: {},
    template: "lesson",
    question: "再試",
    language: "yue",
    fetch: function () { return Promise.reject(new TypeError("offline")); },
  }).promise;
  assert.strictEqual(missed.error, "network");
  assert.strictEqual(missed.reached, false);

  let polls = 0;
  const prepared = await cas.runPrepare({
    apiBase: "https://example.test/",
    file: blob(),
    filename: "clip.m4a",
    language: "yue",
    template: "lesson",
    pollIntervalMs: 0,
    fetch: function (url) {
      if (url.endsWith("/prepare")) {
        return Promise.resolve(jsonResponse(200, { jobId: "job 1", status: "upload" }));
      }
      polls += 1;
      if (polls === 1) return Promise.resolve(jsonResponse(200, { status: "transcribing" }));
      return Promise.resolve(jsonResponse(200, {
        status: "done",
        transcript: "逐字",
        summary: { "1": ["重點"] },
        map: { title: "課題", branches: [{ title: "重點", points: ["一句"] }] },
      }));
    },
  }).promise;
  assert.strictEqual(prepared.ok, true);
  assert.strictEqual(prepared.transcript, "逐字");
  assert.ok(polls >= 2);

  const partial = await cas.runPrepare({
    apiBase: "https://example.test",
    file: blob(),
    filename: "a.wav",
    language: "yue",
    template: "lesson",
    fetch: function () {
      return Promise.resolve(jsonResponse(200, { error: "summarise_failed", transcript: "仍在" }));
    },
  }).promise;
  assert.strictEqual(partial.ok, false);
  assert.strictEqual(partial.partial, true);
  assert.strictEqual(partial.transcript, "仍在");
  assert.strictEqual(partial.audioKept, true);
}

testClient().then(function () {
  console.log("class-audio-summary.test.js ok");
}).catch(function (err) {
  console.error(err);
  process.exit(1);
});
