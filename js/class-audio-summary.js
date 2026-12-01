/**
 * Class audio summary — setup → consent → capture → processing → result.
 *
 * Consent stays in this tab's memory only. A refresh always returns to
 * setup and consent must be confirmed again. Language and template may
 * be prefilled from sessionStorage. Audio, transcripts and results are
 * never written to localStorage, sessionStorage or IndexedDB.
 * The page hash is not used for progress.
 *
 * Audio is uploaded only after「開始整理」, and only to CAS_CONFIG.apiBase.
 * An empty apiBase disables that control and does not start a request.
 * Recording and upload behaviour follows the interface spec §7.
 */
(function (root) {
  "use strict";

  var LIMITS = {
    maxDurationSec: 45 * 60,
    maxBytes: 50 * 1024 * 1024,
    maxQuestions: 8,
    timeoutMs: 5 * 60 * 1000,
    warnRemainingSec: 2 * 60,
    timesliceMs: 1000,
    pollMs: 2500
  };

  var CHOICE_LANG = "cas.audioLang";
  var CHOICE_TPL = "cas.audioTemplate";

  var EXTS = { webm: 1, mp3: 1, mp4: 1, m4a: 1, wav: 1, aac: 1 };
  var AUDIO_MIMES = {
    "audio/webm": 1,
    "audio/mpeg": 1,
    "audio/mp3": 1,
    "audio/mp4": 1,
    "audio/wav": 1,
    "audio/wave": 1,
    "audio/x-wav": 1,
    "audio/vnd.wave": 1,
    "audio/x-m4a": 1,
    "audio/aac": 1,
    "audio/mp4a-latm": 1,
    "audio/m4a": 1,
    "audio/x-aac": 1,
    "video/mp4": 1
  };

  var OUTLINES = {
    lesson: ["cas.out.lesson.1", "cas.out.lesson.2", "cas.out.lesson.3", "cas.out.lesson.4"],
    parents: ["cas.out.parents.1", "cas.out.parents.2", "cas.out.parents.3", "cas.out.parents.4"],
    staff: ["cas.out.staff.1", "cas.out.staff.2", "cas.out.staff.3"]
  };

  var PRESET_KEYS = {
    lesson: ["cas.ask.q.lesson.1", "cas.ask.q.lesson.2", "cas.ask.q.lesson.3"],
    parents: ["cas.ask.q.parents.1", "cas.ask.q.parents.2", "cas.ask.q.parents.3"],
    staff: ["cas.ask.q.staff.1", "cas.ask.q.staff.2", "cas.ask.q.staff.3"]
  };

  var CODES = {
    unsupported_type: "badType",
    too_long: "tooLong",
    too_large: "tooLarge",
    transcribe_failed: "transcribe",
    summarise_failed: "summarise",
    summarize_failed: "summarise",
    ask_failed: "ask",
    quota: "quota",
    unauthorized: "generic",
    noBackend: "noBackend",
    network: "network",
    timeout: "timeout",
    generic: "generic"
  };

  var ERROR_I18N = {
    badType: "cas.err.badType",
    tooLong: "cas.err.tooLong",
    tooLarge: "cas.err.tooLarge",
    empty: "cas.err.emptyAudio",
    transcribe: "cas.err.transcribe",
    summarise: "cas.err.summarise",
    ask: "cas.err.ask",
    quota: "cas.err.quota",
    noBackend: "cas.err.noBackend",
    network: "cas.err.network",
    timeout: "cas.err.timeout",
    generic: "cas.err.generic",
    needChoice: "cas.err.needChoice",
    needConsent: "cas.err.needConsent",
    micDenied: "cas.err.micDenied",
    micMissing: "cas.err.micMissing",
    micUnsupported: "cas.err.micUnsupported",
    background: "cas.err.background"
  };

  var MIME_CANDIDATES = [
    "audio/mp4",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/webm;codecs=opus",
    "audio/webm"
  ];

  function fileAllowed(name, mime) {
    var base = String(name || "");
    var dot = base.lastIndexOf(".");
    var ext = dot >= 0 ? base.slice(dot + 1).toLowerCase() : "";
    if (EXTS[ext]) return true;
    var type = String(mime || "").toLowerCase().split(";")[0].trim();
    return !!AUDIO_MIMES[type];
  }

  function assessAudio(audio) {
    var errors = [];
    function add(code) {
      if (errors.indexOf(code) === -1) errors.push(code);
    }
    if (!audio || !audio.size) {
      add("empty");
      return { ok: false, errors: errors };
    }
    if (audio.size > LIMITS.maxBytes) add("tooLarge");
    if (audio.durationState === "known") {
      if (audio.durationSec === 0) add("empty");
      else if (audio.durationSec > LIMITS.maxDurationSec) add("tooLong");
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function gateKeys(assessment) {
    var keys = [];
    (assessment && assessment.errors ? assessment.errors : []).forEach(function (err) {
      if (ERROR_I18N[err]) keys.push(ERROR_I18N[err]);
    });
    return keys;
  }

  function canStart(input) {
    if (!input || !input.consentAccepted) return false;
    if (!input.language || !input.template) return false;
    if (!input.audio) return false;
    if (input.busy || input.recording) return false;
    if (input.durationPending) return false;
    if (!String(input.apiBase || "").trim()) return false;
    return assessAudio(input.audio).ok;
  }

  function formatClock(ms) {
    var total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    var minutes = Math.floor(total / 60);
    var seconds = total % 60;
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    return pad(minutes) + ":" + pad(seconds);
  }

  function formatMinutes(seconds) {
    if (seconds == null || !isFinite(seconds) || seconds < 0) return "";
    var minutes = seconds / 60;
    if (minutes >= 10) return String(Math.round(minutes));
    var rounded = Math.round(minutes * 10) / 10;
    if (rounded === 0 && seconds > 0) rounded = 0.1;
    return String(rounded).replace(/\.0$/, "");
  }

  function formatSize(bytes) {
    var n = Number(bytes) || 0;
    if (n >= 1024 * 1024) {
      var mb = n / (1024 * 1024);
      var text = mb >= 10 ? String(Math.round(mb)) : String(Math.round(mb * 10) / 10).replace(/\.0$/, "");
      return text + " MB";
    }
    if (n === 0) return "0 KB";
    return Math.max(1, Math.round(n / 1024)) + " KB";
  }

  function asPoints(value) {
    if (value == null) return [];
    if (Array.isArray(value)) {
      return value.map(function (item) {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") return String(item.text || item.title || item.label || "").trim();
        return "";
      }).filter(Boolean);
    }
    if (typeof value === "string") {
      return value.split(/\n+/).map(function (line) {
        return line.replace(/^\s*[-•*]\s*/, "").trim();
      }).filter(Boolean);
    }
    if (typeof value === "object") {
      if (Array.isArray(value.points)) return asPoints(value.points);
      if (Array.isArray(value.items)) return asPoints(value.items);
      if (typeof value.text === "string") return asPoints(value.text);
    }
    return [];
  }

  function extractPoints(summary, index, headingKey) {
    if (summary == null) return [];
    if (Array.isArray(summary)) return asPoints(summary[index]);
    if (typeof summary === "string") return index === 0 ? asPoints(summary) : [];
    if (typeof summary !== "object") return [];
    var numeral = String(index + 1);
    if (summary[numeral] != null) return asPoints(summary[numeral]);
    if (summary[headingKey] != null) return asPoints(summary[headingKey]);
    var tail = headingKey.replace(/^cas\.out\./, "");
    if (summary[tail] != null) return asPoints(summary[tail]);
    if (Array.isArray(summary.sections)) return asPoints(summary.sections[index]);
    return [];
  }

  function normalizeSummary(summary, template) {
    var keys = OUTLINES[template] || OUTLINES.lesson;
    return keys.map(function (headingKey, index) {
      var emptyKey = headingKey === "cas.out.parents.4" ? "cas.out.parents.4.empty" : "cas.emptySection";
      return {
        headingKey: headingKey,
        emptyKey: emptyKey,
        points: extractPoints(summary, index, headingKey)
      };
    });
  }

  function normalizeMap(map) {
    if (!map || typeof map !== "object") return { title: "", branches: [] };
    var title = typeof map.title === "string" ? map.title : (typeof map.center === "string" ? map.center : "");
    var raw = map.branches || map.children || map.nodes || [];
    if (!Array.isArray(raw)) raw = [];
    var branches = raw.map(function (branch) {
      if (typeof branch === "string") return { title: branch, points: [] };
      if (!branch || typeof branch !== "object") return { title: "", points: [] };
      var points = branch.points || branch.children || branch.items || [];
      return {
        title: String(branch.title || branch.label || branch.text || ""),
        points: asPoints(points)
      };
    }).filter(function (branch) { return branch.title || branch.points.length; });
    return { title: title, branches: branches };
  }

  function summaryPlain(sections, translate) {
    return (sections || []).map(function (section) {
      var lines = [translate(section.headingKey)];
      if (!section.points.length) lines.push(translate(section.emptyKey));
      else section.points.forEach(function (point) { lines.push("- " + point); });
      return lines.join("\n");
    }).join("\n\n");
  }

  function mapPlain(map) {
    var norm = normalizeMap(map);
    var lines = [];
    if (norm.title) lines.push(norm.title);
    norm.branches.forEach(function (branch) {
      lines.push("- " + branch.title);
      branch.points.forEach(function (point) { lines.push("  - " + point); });
    });
    return lines.join("\n");
  }

  function joinUrl(base, path) {
    return String(base || "").replace(/\/+$/, "") + path;
  }

  function phaseFromStep(step) {
    var value = String(step || "").toLowerCase();
    if (value === "upload" || value === "uploading") return "upload";
    if (value === "transcribe" || value === "transcribing") return "transcribe";
    if (value === "summarise" || value === "summarize" || value === "summarizing" || value === "summary") return "summarise";
    if (value === "done") return "done";
    if (value === "failed" || value === "fail") return "fail";
    return "";
  }

  function interpretPrepare(httpStatus, body) {
    if (httpStatus === 413) return { error: "tooLarge" };
    if (httpStatus === 415) return { error: "badType" };
    if (httpStatus === 429) return { error: "quota" };
    if (!body || typeof body !== "object") return { error: "generic" };
    var raw = String(body.error || body.code || body.reason || "");
    var code = CODES[raw] || "";
    var step = phaseFromStep(body.step || body.status || body.state || "");
    if (raw === "summarise_failed" || raw === "summarize_failed" || code === "summarise") {
      return {
        partial: true,
        error: "summarise",
        transcript: body.transcript || "",
        summary: body.summary || null,
        map: body.map || null,
        step: "summarise"
      };
    }
    var failed = !!raw || body.status === "failed" || body.state === "failed";
    if (failed) {
      return {
        error: code || "generic",
        transcript: body.transcript || "",
        summary: body.summary,
        map: body.map,
        step: step
      };
    }
    var hasTranscript = typeof body.transcript === "string" && body.transcript.length > 0;
    var hasSummary = body.summary != null && body.summary !== "";
    var doneFlag = body.status === "done" || body.state === "done" || body.done === true;
    if (doneFlag && (hasTranscript || hasSummary || body.transcript === "")) {
      return { done: true, transcript: body.transcript || "", summary: body.summary || null, map: body.map || null, step: "done" };
    }
    if ((hasTranscript || hasSummary) && !body.jobId && body.status == null && body.state == null) {
      return { done: true, transcript: body.transcript || "", summary: body.summary || null, map: body.map || null, step: "done" };
    }
    if (body.jobId || step === "upload" || step === "transcribe" || step === "summarise") {
      return { pending: true, jobId: body.jobId || "", step: step || "transcribe" };
    }
    if (httpStatus >= 200 && httpStatus < 300 && (hasTranscript || hasSummary)) {
      return { done: true, transcript: body.transcript || "", summary: body.summary || null, map: body.map || null, step: "done" };
    }
    return { error: "generic" };
  }

  function interpretAsk(httpStatus, body) {
    if (httpStatus === 429) return { error: "quota" };
    if (!body || typeof body !== "object") return { error: httpStatus >= 400 ? "generic" : "ask" };
    var raw = String(body.error || body.code || body.reason || "");
    if (raw) return { error: CODES[raw] || "ask" };
    if (typeof body.answer === "string") return { ok: true, answer: body.answer };
    return { error: "ask" };
  }

  function readJsonResponse(res) {
    var status = res && typeof res.status === "number" ? res.status : 0;
    if (!res || typeof res.json !== "function") return Promise.resolve({ status: status, body: null });
    return res.json().catch(function () { return null; }).then(function (body) {
      return { status: status, body: body };
    });
  }

  function runPrepare(opts) {
    opts = opts || {};
    if (!String(opts.apiBase || "").trim()) {
      return {
        cancel: function () {},
        promise: Promise.resolve({ ok: false, error: "noBackend", audioKept: true, reached: false, sent: false })
      };
    }
    var fetchImpl = opts.fetch;
    var timeoutMs = opts.timeoutMs == null ? LIMITS.timeoutMs : opts.timeoutMs;
    var pollMs = opts.pollIntervalMs == null ? LIMITS.pollMs : opts.pollIntervalMs;
    var controller = new AbortController();
    var settled = false;
    var userCancelled = false;
    var timedOut = false;
    var timer = null;
    var pollTimer = null;
    var resolvePromise;
    var promise = new Promise(function (resolve) { resolvePromise = resolve; });

    function finish(result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(pollTimer);
      resolvePromise(result);
    }

    function fail(error, extra) {
      var result = { ok: false, error: error, audioKept: true, reached: true };
      if (extra) {
        if (extra.reached != null) result.reached = extra.reached;
        if (extra.transcript != null) result.transcript = extra.transcript;
        if (extra.summary !== undefined) result.summary = extra.summary;
        if (extra.map !== undefined) result.map = extra.map;
        if (extra.partial) result.partial = true;
      }
      finish(result);
    }

    timer = setTimeout(function () {
      timedOut = true;
      clearTimeout(pollTimer);
      try { controller.abort(); } catch (e) {}
      fail("timeout", { reached: true });
    }, timeoutMs);

    function succeed(parsed) {
      finish({
        ok: true,
        transcript: parsed.transcript || "",
        summary: parsed.summary || null,
        map: parsed.map || null,
        audioKept: true,
        reached: true
      });
    }

    function applyParsed(parsed, jobFallback) {
      if (settled) return;
      if (opts.onStep && parsed.step) opts.onStep(parsed.step);
      if (parsed.done) { succeed(parsed); return; }
      if (parsed.partial || parsed.error === "summarise") {
        fail("summarise", {
          partial: true,
          transcript: parsed.transcript || "",
          summary: parsed.summary,
          map: parsed.map,
          reached: true
        });
        return;
      }
      if (parsed.error) {
        fail(parsed.error, { transcript: parsed.transcript, reached: true });
        return;
      }
      var jobId = parsed.jobId || jobFallback;
      if (parsed.pending && jobId) {
        if (opts.onStep) opts.onStep(parsed.step || "transcribe");
        pollTimer = setTimeout(function () { poll(jobId); }, pollMs);
        return;
      }
      fail("generic", { reached: true });
    }

    function poll(jobId) {
      if (settled) return;
      fetchImpl(joinUrl(opts.apiBase, "/jobs/" + encodeURIComponent(jobId)), {
        method: "GET",
        signal: controller.signal
      }).then(readJsonResponse).then(function (packed) {
        if (settled) return;
        applyParsed(interpretPrepare(packed.status, packed.body), jobId);
      }).catch(function (err) {
        if (settled) return;
        if (userCancelled) finish({ ok: false, error: "cancelled", audioKept: true, reached: true });
        else if (timedOut || (err && err.name === "AbortError")) fail("timeout", { reached: true });
        else fail("network", { reached: false });
      });
    }

    var form = new FormData();
    form.append("audio", opts.file, opts.filename || "audio");
    form.append("language", opts.language);
    form.append("template", opts.template);
    if (opts.onStep) opts.onStep("upload");
    fetchImpl(joinUrl(opts.apiBase, "/prepare"), {
      method: "POST",
      body: form,
      signal: controller.signal
    }).then(readJsonResponse).then(function (packed) {
      if (settled) return;
      applyParsed(interpretPrepare(packed.status, packed.body), "");
    }).catch(function (err) {
      if (settled) return;
      if (userCancelled) finish({ ok: false, error: "cancelled", audioKept: true, reached: true });
      else if (timedOut || (err && err.name === "AbortError")) fail("timeout", { reached: true });
      else fail("network", { reached: false });
    });

    return {
      promise: promise,
      cancel: function () {
        if (settled) return;
        userCancelled = true;
        clearTimeout(pollTimer);
        try { controller.abort(); } catch (e) {}
        finish({ ok: false, error: "cancelled", audioKept: true, reached: true });
      }
    };
  }

  function runAsk(opts) {
    opts = opts || {};
    if (!String(opts.apiBase || "").trim()) {
      return {
        cancel: function () {},
        promise: Promise.resolve({ ok: false, error: "noBackend", reached: false, sent: false })
      };
    }
    var fetchImpl = opts.fetch;
    var timeoutMs = opts.timeoutMs == null ? LIMITS.timeoutMs : opts.timeoutMs;
    var controller = new AbortController();
    var settled = false;
    var userCancelled = false;
    var timedOut = false;
    var resolvePromise;
    var promise = new Promise(function (resolve) { resolvePromise = resolve; });
    function finish(result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise(result);
    }
    var timer = setTimeout(function () {
      timedOut = true;
      try { controller.abort(); } catch (e) {}
      finish({ ok: false, error: "timeout", reached: true });
    }, timeoutMs);
    fetchImpl(joinUrl(opts.apiBase, "/ask"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcript: opts.transcript || "",
        summary: opts.summary || null,
        template: opts.template,
        question: opts.question,
        language: opts.language
      }),
      signal: controller.signal
    }).then(readJsonResponse).then(function (packed) {
      var parsed = interpretAsk(packed.status, packed.body);
      if (parsed.ok) finish({ ok: true, answer: parsed.answer, reached: true });
      else finish({ ok: false, error: parsed.error || "ask", reached: true });
    }).catch(function (err) {
      if (userCancelled) finish({ ok: false, error: "cancelled", reached: false });
      else if (timedOut || (err && err.name === "AbortError")) finish({ ok: false, error: "timeout", reached: true });
      else finish({ ok: false, error: "network", reached: false });
    });
    return {
      promise: promise,
      cancel: function () {
        if (settled) return;
        userCancelled = true;
        try { controller.abort(); } catch (e) {}
        finish({ ok: false, error: "cancelled", reached: false });
      }
    };
  }

  function errorKey(code) {
    return ERROR_I18N[code] || "cas.err.generic";
  }

  var api = {
    LIMITS: LIMITS,
    CHOICE_LANG: CHOICE_LANG,
    CHOICE_TPL: CHOICE_TPL,
    OUTLINES: OUTLINES,
    PRESET_KEYS: PRESET_KEYS,
    fileAllowed: fileAllowed,
    assessAudio: assessAudio,
    gateKeys: gateKeys,
    canStart: canStart,
    formatClock: formatClock,
    formatMinutes: formatMinutes,
    formatSize: formatSize,
    normalizeSummary: normalizeSummary,
    normalizeMap: normalizeMap,
    summaryPlain: summaryPlain,
    mapPlain: mapPlain,
    interpretPrepare: interpretPrepare,
    interpretAsk: interpretAsk,
    runPrepare: runPrepare,
    runAsk: runAsk,
    phaseFromStep: phaseFromStep,
    errorKey: errorKey
  };

  root.TeacherLiClassAudio = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (typeof document === "undefined") return;

  var state = {
    screen: "setup",
    language: "",
    template: "",
    consentAccepted: false,
    tab: "record",
    record: null,
    upload: null,
    recStatus: "idle",
    pauseSupported: false,
    discardRec: false,
    recorder: null,
    stream: null,
    chunks: [],
    mime: "",
    accumulatedMs: 0,
    segmentStart: 0,
    timerId: null,
    warned2: false,
    autoStop: false,
    busy: false,
    epoch: 0,
    prepareJob: null,
    askJob: null,
    phase: "upload",
    phaseFailed: false,
    submitted: null,
    result: null,
    qa: [],
    askCount: 0,
    asking: false,
    lastQuestion: "",
    askFailed: false,
    messages: {
      setup: "",
      consent: "",
      record: "",
      upload: "",
      capture: "",
      result: "",
      ask: ""
    },
    previewOk: "",
    micRetry: false,
    unsupported: false,
    copyTimer: null,
    copyButton: null,
    copyKey: ""
  };

  function $(id) { return document.getElementById(id); }

  function tf(key, vars) {
    var text = root.TeacherLiI18n ? root.TeacherLiI18n.t(key) : key;
    if (!vars) return text;
    return String(text).replace(/\{(\w+)\}/g, function (_, name) {
      return vars[name] != null ? String(vars[name]) : "";
    });
  }

  function currentApiBase() {
    var cfg = root.CAS_CONFIG;
    if (!cfg || cfg.apiBase == null) return "";
    return String(cfg.apiBase).trim();
  }

  function recordingSupported() {
    return !!(navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function" &&
      typeof root.MediaRecorder !== "undefined");
  }

  function activeAudio() {
    return state.tab === "upload" ? state.upload : state.record;
  }

  function setMsg(node, key) {
    if (!node) return;
    if (!key) {
      node.hidden = true;
      node.textContent = "";
      return;
    }
    node.hidden = false;
    node.textContent = tf(key);
  }

  function renderMessages() {
    setMsg($("cas-setup-error"), state.messages.setup);
    setMsg($("cas-consent-error"), state.messages.consent);
    setMsg($("cas-record-error"), state.messages.record);
    setMsg($("cas-rec-unsupported"), state.unsupported ? "cas.err.micUnsupported" : "");
    setMsg($("cas-upload-error"), state.messages.upload);
    setMsg($("cas-capture-error"), state.messages.capture);
    setMsg($("cas-result-error"), state.messages.result);
    setMsg($("cas-ask-error"), state.messages.ask);
    setMsg($("cas-preview-ok"), state.previewOk);
    var warn = $("cas-rec-warn");
    if (warn) {
      var showWarn = state.warned2 && (state.recStatus === "recording" || state.recStatus === "paused");
      warn.hidden = !showWarn;
      warn.textContent = showWarn ? tf("cas.record.warn2min") : "";
    }
  }

  function saveChoices() {
    try {
      if (state.language === "yue" || state.language === "en" || state.language === "zh") {
        sessionStorage.setItem(CHOICE_LANG, state.language);
      }
      if (state.template === "lesson" || state.template === "parents" || state.template === "staff") {
        sessionStorage.setItem(CHOICE_TPL, state.template);
      }
    } catch (e) {}
  }

  function loadChoices() {
    try {
      var lang = sessionStorage.getItem(CHOICE_LANG);
      var tpl = sessionStorage.getItem(CHOICE_TPL);
      if (lang === "yue" || lang === "en" || lang === "zh") state.language = lang;
      if (tpl === "lesson" || tpl === "parents" || tpl === "staff") state.template = tpl;
    } catch (e) {}
  }

  function syncSetup() {
    ["yue", "en", "zh"].forEach(function (code) {
      var button = $("cas-opt-" + code);
      var on = state.language === code;
      button.setAttribute("aria-checked", on ? "true" : "false");
      button.classList.toggle("is-selected", on);
    });
    ["lesson", "parents", "staff"].forEach(function (code) {
      var button = $("cas-tpl-" + code);
      var on = state.template === code;
      button.setAttribute("aria-checked", on ? "true" : "false");
      button.classList.toggle("is-selected", on);
    });
    $("cas-continue").disabled = !(state.language && state.template);
    var langSelect = $("cas-capture-lang");
    var tplSelect = $("cas-capture-tpl");
    if (langSelect && state.language) langSelect.value = state.language;
    if (tplSelect && state.template) tplSelect.value = state.template;
  }

  function choiceLine() {
    var parts = [];
    if (state.language) parts.push(tf("cas.lang." + state.language));
    if (state.template) parts.push(tf("cas.tpl." + state.template));
    return parts.join(" · ");
  }

  function audioFact(audio) {
    if (!audio) return "";
    if (audio.durationState === "known" && audio.durationSec != null) {
      return formatMinutes(audio.durationSec) + (root.TeacherLiI18n && root.TeacherLiI18n.getLang() === "en" ? " min" : " 分鐘") + " · " + formatSize(audio.size);
    }
    if (audio.durationState === "unknown") return formatSize(audio.size);
    return formatSize(audio.size);
  }

  function updateMeta() {
    var line = choiceLine();
    var meta = $("cas-meta");
    if (state.screen === "capture") {
      var audio = activeAudio();
      var recording = state.recStatus === "recording" || state.recStatus === "paused";
      if (audio && !recording) {
        var fact = audioFact(audio);
        if (fact) line = line ? line + " · " + fact : fact;
      }
    }
    if (meta) {
      meta.textContent = line;
      meta.hidden = state.screen === "setup" || state.screen === "result" || !line;
    }
    var badges = $("cas-result-badges");
    if (badges) badges.textContent = choiceLine();
  }

  function showScreen(name) {
    state.screen = name;
    ["setup", "consent", "capture", "processing", "result"].forEach(function (id) {
      $("cas-" + id).hidden = id !== name;
    });
    if (name === "capture") syncCapture();
    if (name === "processing") {
      renderEta();
      setPhase(state.phase || "upload", state.phaseFailed);
    }
    if (name === "result") renderResult();
    updateMeta();
    renderMessages();
    var title = name === "capture"
      ? document.querySelector("#cas-panel-" + state.tab + " h2")
      : $("cas-" + name).querySelector("h2");
    if (title) title.focus();
    var rootEl = $("cas-root");
    rootEl.setAttribute("data-state", name);
    rootEl.setAttribute("aria-busy", name === "processing" ? "true" : "false");
  }

  function elapsedMs() {
    var extra = state.recStatus === "recording" ? Date.now() - state.segmentStart : 0;
    return state.accumulatedMs + Math.max(0, extra);
  }

  function updateTimer() {
    var capped = Math.min(elapsedMs(), LIMITS.maxDurationSec * 1000);
    $("cas-timer").textContent = formatClock(capped);
  }

  function stopTicks() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTicks() {
    stopTicks();
    state.timerId = setInterval(onTick, 200);
  }

  function onTick() {
    if (state.recStatus !== "recording") return;
    var ms = elapsedMs();
    var maxMs = LIMITS.maxDurationSec * 1000;
    var warnAt = maxMs - LIMITS.warnRemainingSec * 1000;
    if (!state.warned2 && ms >= warnAt) state.warned2 = true;
    if (ms >= maxMs) {
      state.accumulatedMs = maxMs;
      state.segmentStart = Date.now();
      state.autoStop = true;
      state.previewOk = "cas.record.autoStop";
      updateTimer();
      stopRecorder(false);
      return;
    }
    updateTimer();
    renderMessages();
  }

  function releaseStream() {
    if (state.stream) {
      state.stream.getTracks().forEach(function (track) { track.stop(); });
      state.stream = null;
    }
  }

  function chooseMime() {
    if (typeof root.MediaRecorder === "undefined" || typeof root.MediaRecorder.isTypeSupported !== "function") return "";
    for (var i = 0; i < MIME_CANDIDATES.length; i++) {
      try {
        if (root.MediaRecorder.isTypeSupported(MIME_CANDIDATES[i])) return MIME_CANDIDATES[i];
      } catch (e) {}
    }
    return "";
  }

  function extensionForMime(mime) {
    var type = String(mime || "").toLowerCase();
    if (type.indexOf("mp4") !== -1 || type.indexOf("aac") !== -1 || type.indexOf("m4a") !== -1) return "m4a";
    if (type.indexOf("webm") !== -1) return "webm";
    if (type.indexOf("wav") !== -1) return "wav";
    if (type.indexOf("mpeg") !== -1 || type.indexOf("mp3") !== -1) return "mp3";
    return "audio";
  }

  function stopRecorder(discard) {
    state.discardRec = !!discard;
    if (state.recStatus === "recording") {
      state.accumulatedMs += Date.now() - state.segmentStart;
    }
    if (state.accumulatedMs > LIMITS.maxDurationSec * 1000) {
      state.accumulatedMs = LIMITS.maxDurationSec * 1000;
    }
    stopTicks();
    var recorder = state.recorder;
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); } catch (e) { finishRecording(); }
    } else {
      finishRecording();
    }
  }

  function finishRecording() {
    releaseStream();
    var discarded = state.discardRec;
    state.discardRec = false;
    state.recorder = null;
    if (discarded) {
      state.chunks = [];
      state.record = null;
      state.recStatus = state.unsupported ? "unsupported" : "idle";
      state.accumulatedMs = 0;
      state.warned2 = false;
      state.autoStop = false;
      updateTimer();
      syncCapture();
      return;
    }
    var chunks = state.chunks.slice();
    state.chunks = [];
    if (!chunks.length) {
      state.record = null;
      state.recStatus = "idle";
      state.messages.record = "cas.err.emptyAudio";
      updateTimer();
      syncCapture();
      return;
    }
    var type = state.mime || (chunks[0] && chunks[0].type) || "";
    var blob = new Blob(chunks, type ? { type: type } : undefined);
    var seconds = state.accumulatedMs > 0 ? state.accumulatedMs / 1000 : 0;
    if (seconds === 0 && blob.size > 0) seconds = 0.1;
    state.record = {
      blob: blob,
      filename: "browser-recording." + extensionForMime(type),
      mime: type,
      size: blob.size,
      durationSec: seconds,
      durationState: "known",
      source: "record"
    };
    state.recStatus = "stopped";
    state.messages.record = "";
    updateTimer();
    syncCapture();
  }

  function onRecordStart() {
    if (state.busy || state.micOpening || state.recStatus === "recording" || state.recStatus === "paused") return;
    if (!state.consentAccepted) {
      state.messages.record = "cas.err.needConsent";
      syncCapture();
      return;
    }
    if (!recordingSupported()) {
      state.unsupported = true;
      syncCapture();
      return;
    }
    state.micRetry = false;
    state.micOpening = true;
    state.messages.record = "";
    state.previewOk = "";
    state.autoStop = false;
    syncCapture();
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      state.micOpening = false;
      state.stream = stream;
      state.chunks = [];
      state.accumulatedMs = 0;
      state.warned2 = false;
      state.mime = chooseMime();
      var options = state.mime ? { mimeType: state.mime } : undefined;
      var recorder;
      try {
        recorder = options ? new root.MediaRecorder(stream, options) : new root.MediaRecorder(stream);
      } catch (e) {
        try { recorder = new root.MediaRecorder(stream); state.mime = ""; }
        catch (e2) {
          releaseStream();
          state.unsupported = true;
          syncCapture();
          return;
        }
      }
      state.recorder = recorder;
      state.pauseSupported = typeof root.MediaRecorder.prototype.pause === "function" && typeof recorder.pause === "function";
      recorder.ondataavailable = function (event) {
        if (event.data && event.data.size > 0) state.chunks.push(event.data);
      };
      recorder.onstop = function () { finishRecording(); };
      recorder.onerror = function () {
        state.messages.record = "cas.err.generic";
        stopRecorder(true);
      };
      try { recorder.start(LIMITS.timesliceMs); }
      catch (e) {
        try { recorder.start(); }
        catch (e2) {
          releaseStream();
          state.recorder = null;
          state.messages.record = "cas.err.micUnsupported";
          state.micRetry = true;
          syncCapture();
          return;
        }
      }
      state.recStatus = "recording";
      state.segmentStart = Date.now();
      state.record = null;
      startTicks();
      updateTimer();
      syncCapture();
    }).catch(function (err) {
      state.micOpening = false;
      releaseStream();
      state.recStatus = "idle";
      state.micRetry = true;
      var name = err && err.name;
      if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
        state.messages.record = "cas.err.micMissing";
      } else if (name === "NotSupportedError") {
        state.messages.record = "cas.err.micUnsupported";
      } else {
        state.messages.record = "cas.err.micDenied";
      }
      syncCapture();
    });
  }

  function onPause() {
    var recorder = state.recorder;
    if (!recorder || state.recStatus !== "recording" || !state.pauseSupported) return;
    try {
      recorder.pause();
    } catch (e) {
      state.pauseSupported = false;
      syncCapture();
      return;
    }
    state.accumulatedMs += Date.now() - state.segmentStart;
    state.recStatus = "paused";
    stopTicks();
    updateTimer();
    syncCapture();
  }

  function onResume() {
    var recorder = state.recorder;
    if (!recorder || state.recStatus !== "paused") return;
    try { recorder.resume(); }
    catch (e) {
      state.pauseSupported = false;
      state.recStatus = "recording";
      state.segmentStart = Date.now();
      startTicks();
      syncCapture();
      return;
    }
    state.recStatus = "recording";
    state.segmentStart = Date.now();
    startTicks();
    syncCapture();
  }

  function onStopClick() {
    if (state.recStatus !== "recording" && state.recStatus !== "paused") return;
    stopRecorder(false);
  }

  function onRerecord() {
    if (state.busy) return;
    if (state.recStatus === "recording" || state.recStatus === "paused") {
      if (!root.confirm(tf("cas.confirm.leaveRecord"))) return;
      stopRecorder(true);
      return;
    }
    state.record = null;
    state.recStatus = state.unsupported ? "unsupported" : "idle";
    state.accumulatedMs = 0;
    state.warned2 = false;
    state.autoStop = false;
    state.previewOk = "";
    state.messages.record = "";
    state.messages.capture = "";
    updateTimer();
    syncCapture();
  }

  function readDuration(blob) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(blob);
      var audio = document.createElement("audio");
      var done = false;
      function finish(value) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        audio.onloadedmetadata = null;
        audio.ontimeupdate = null;
        audio.onerror = null;
        audio.removeAttribute("src");
        try { audio.load(); } catch (e) {}
        URL.revokeObjectURL(url);
        resolve(value);
      }
      var timer = setTimeout(function () { finish(null); }, 4000);
      audio.preload = "metadata";
      audio.onerror = function () { finish(null); };
      audio.onloadedmetadata = function () {
        if (audio.duration === Infinity) {
          audio.ontimeupdate = function () {
            audio.ontimeupdate = null;
            if (!isFinite(audio.duration)) { finish(null); return; }
            var duration = audio.duration;
            try { audio.currentTime = 0; } catch (e) {}
            finish(duration > 0 ? duration : 0);
          };
          try { audio.currentTime = 1e101; }
          catch (e) { finish(null); }
          return;
        }
        if (!isFinite(audio.duration)) { finish(null); return; }
        finish(audio.duration > 0 ? audio.duration : 0);
      };
      audio.src = url;
    });
  }

  function onFileChosen(file) {
    if (!file || state.busy) return;
    if (!fileAllowed(file.name, file.type)) {
      state.upload = null;
      state.messages.upload = "cas.err.badType";
      state.messages.capture = "";
      syncCapture();
      return;
    }
    var audio = {
      blob: file,
      filename: file.name || "audio",
      name: file.name || "",
      mime: file.type || "",
      size: file.size || 0,
      durationSec: null,
      durationState: "pending",
      source: "upload"
    };
    state.upload = audio;
    state.messages.upload = "";
    state.messages.capture = "";
    state.previewOk = "";
    syncCapture();
    readDuration(file).then(function (seconds) {
      if (state.upload !== audio) return;
      if (seconds == null) {
        audio.durationState = "unknown";
        audio.durationSec = null;
      } else {
        audio.durationState = "known";
        audio.durationSec = seconds;
      }
      syncCapture();
    });
  }

  function onChangeFile() {
    if (state.busy) return;
    state.upload = null;
    state.messages.upload = "";
    state.messages.capture = "";
    state.previewOk = "";
    var input = $("cas-file");
    if (input) input.value = "";
    syncCapture();
  }

  function previewSentence(audio) {
    if (!audio || audio.durationState === "pending") return formatSize(audio ? audio.size : 0);
    if (audio.durationState === "known") {
      return tf("cas.preview.meta", { minutes: formatMinutes(audio.durationSec), size: formatSize(audio.size) });
    }
    return tf("cas.preview.noDuration", { size: formatSize(audio.size) });
  }

  function syncCapture() {
    var recording = state.recStatus === "recording" || state.recStatus === "paused";
    var supported = !state.unsupported && recordingSupported();
    $("cas-tab-record").setAttribute("aria-selected", state.tab === "record" ? "true" : "false");
    $("cas-tab-upload").setAttribute("aria-selected", state.tab === "upload" ? "true" : "false");
    $("cas-panel-record").hidden = state.tab !== "record";
    $("cas-panel-upload").hidden = state.tab !== "upload";
    $("cas-rec-start").hidden = !supported || state.recStatus === "recording" || state.recStatus === "paused" || state.recStatus === "stopped";
    $("cas-rec-pause").hidden = !(state.recStatus === "recording" && state.pauseSupported);
    $("cas-rec-resume").hidden = state.recStatus !== "paused";
    $("cas-rec-stop").hidden = !recording;
    $("cas-rec-retry").hidden = !state.micRetry;
    var live = $("cas-rec-live");
    live.hidden = !recording;
    live.classList.toggle("is-recording", state.recStatus === "recording");
    live.classList.toggle("is-paused", state.recStatus === "paused");
    $("cas-rec-label").textContent = state.recStatus === "paused" ? tf("cas.record.paused") : (recording ? tf("cas.record.rec") : "");
    $("cas-rerecord").hidden = !(state.tab === "record" && (state.record || state.recStatus === "stopped"));
    $("cas-change").hidden = !(state.tab === "upload" && state.upload);
    var lock = state.busy;
    $("cas-capture-lang").disabled = lock;
    $("cas-capture-tpl").disabled = lock;
    $("cas-file").disabled = lock;
    $("cas-rec-start").disabled = lock || !state.consentAccepted || state.micOpening;
    $("cas-tab-record").disabled = lock;
    $("cas-tab-upload").disabled = lock;
    var audio = activeAudio();
    var showPreview = !!(audio && !recording);
    $("cas-preview").hidden = !showPreview;
    if (showPreview) {
      var name = audio.source === "record" ? tf("cas.record.liveName") : (audio.name || audio.filename);
      $("cas-preview-name").textContent = name;
      $("cas-preview-format").textContent = audio.mime || extensionForMime(audio.filename);
      $("cas-preview-meta").textContent = previewSentence(audio);
      var assessment = assessAudio(audio);
      var keys = gateKeys(assessment);
      var gateNode = $("cas-preview-error");
      if (keys.length) {
        gateNode.hidden = false;
        gateNode.textContent = keys.map(function (key) { return tf(key); }).join(" ");
      } else {
        gateNode.hidden = true;
        gateNode.textContent = "";
      }
    } else {
      $("cas-preview-error").hidden = true;
    }
    var base = currentApiBase();
    var pending = !!(audio && audio.durationState === "pending" && assessAudio(audio).ok);
    $("cas-start").disabled = !canStart({
      consentAccepted: state.consentAccepted,
      language: state.language,
      template: state.template,
      audio: recording ? null : audio,
      busy: state.busy,
      recording: recording,
      durationPending: pending,
      apiBase: base
    });
    var backend = $("cas-no-backend");
    if (!base) {
      backend.hidden = false;
      backend.textContent = tf("cas.err.noBackend");
    } else {
      backend.hidden = true;
      backend.textContent = "";
    }
    var retryable = !!state.messages.capture && !!base && !state.busy;
    $("cas-retry-prepare").hidden = !retryable;
    renderMessages();
    updateMeta();
    updateTimer();
  }

  function setPhase(active, failed) {
    state.phase = active || "upload";
    state.phaseFailed = !!failed;
    var order = ["upload", "transcribe", "summarise"];
    var idx = order.indexOf(state.phase === "done" ? "summarise" : state.phase);
    if (state.phase === "done") idx = 3;
    order.forEach(function (name, i) {
      var item = $("cas-step-" + name);
      var status = $("cas-step-status-" + name);
      var st = "wait";
      if (state.phase === "done" || i < idx) st = "done";
      else if (i === idx && failed) st = "fail";
      else if (i === idx) st = "active";
      item.setAttribute("data-state", st);
      var key = st === "wait" ? "cas.step.wait" : st === "active" ? "cas.step.active" : st === "done" ? "cas.step.done" : "cas.step.fail";
      status.textContent = tf(key);
    });
    var width = { upload: "33%", transcribe: "66%", summarise: "90%", done: "100%" };
    $("cas-progress-fill").style.width = failed ? "90%" : (width[state.phase] || "33%");
    var now = state.phase === "transcribe" ? 2 : (state.phase === "summarise" || state.phase === "done" ? 3 : 1);
    var bar = $("cas-progress");
    bar.setAttribute("aria-valuenow", String(now));
    var stepKey = state.phase === "transcribe" ? "cas.step.transcribe" : (state.phase === "summarise" || state.phase === "done" ? "cas.step.summarise" : "cas.step.upload");
    bar.setAttribute("aria-valuetext", tf(stepKey));
  }

  function renderEta() {
    var node = $("cas-eta");
    var audio = state.submitted;
    if (audio && audio.durationState === "known" && audio.durationSec != null) {
      node.hidden = false;
      node.textContent = tf("cas.processing.eta", { minutes: formatMinutes(audio.durationSec) });
    } else {
      node.hidden = true;
      node.textContent = "";
    }
  }

  function onStart() {
    if (state.busy) return;
    if (!state.consentAccepted) {
      state.messages.capture = "cas.err.needConsent";
      syncCapture();
      return;
    }
    if (!state.language || !state.template) {
      state.messages.capture = "cas.err.needChoice";
      syncCapture();
      return;
    }
    var recording = state.recStatus === "recording" || state.recStatus === "paused";
    if (recording) return;
    var audio = activeAudio();
    if (!audio) {
      state.messages.capture = "cas.err.emptyAudio";
      syncCapture();
      return;
    }
    var assessment = assessAudio(audio);
    if (!assessment.ok || audio.durationState === "pending") {
      syncCapture();
      return;
    }
    var base = currentApiBase();
    if (!base) {
      syncCapture();
      return;
    }
    state.busy = true;
    state.messages.capture = "";
    state.phase = "upload";
    state.phaseFailed = false;
    state.submitted = audio;
    var epoch = ++state.epoch;
    syncCapture();
    showScreen("processing");
    var job = runPrepare({
      apiBase: base,
      file: audio.blob,
      filename: audio.filename,
      language: state.language,
      template: state.template,
      fetch: root.fetch.bind(root),
      onStep: function (step) {
        if (state.epoch !== epoch) return;
        var phase = phaseFromStep(step) || step;
        if (phase === "upload" || phase === "transcribe" || phase === "summarise" || phase === "done") {
          setPhase(phase === "done" ? "done" : phase, false);
        }
      }
    });
    state.prepareJob = job;
    job.promise.then(function (result) {
      if (state.epoch !== epoch) return;
      state.busy = false;
      state.prepareJob = null;
      if (result.ok) {
        state.result = {
          transcript: result.transcript || "",
          rawSummary: result.summary,
          map: result.map,
          partial: false
        };
        state.messages.result = "";
        state.qa = [];
        state.askCount = 0;
        showScreen("result");
        return;
      }
      if (result.error === "cancelled") {
        showScreen("capture");
        return;
      }
      if (result.partial || result.error === "summarise" || (result.transcript && result.error === "summarise")) {
        keepPartial(result);
        return;
      }
      if (state.result && state.result.transcript) {
        state.messages.result = errorKey(result.error);
        showScreen("result");
        return;
      }
      state.messages.capture = errorKey(result.error);
      showScreen("capture");
    });
  }

  function keepPartial(result) {
    state.result = {
      transcript: (result && result.transcript) || (state.result && state.result.transcript) || "",
      rawSummary: result && result.summary ? result.summary : null,
      map: result && result.map ? result.map : null,
      partial: true
    };
    state.messages.result = "cas.err.summarise";
    showScreen("result");
  }

  function onCancel() {
    if (state.prepareJob) state.prepareJob.cancel();
    state.busy = false;
    state.epoch += 1;
    state.prepareJob = null;
    if (state.result && state.result.transcript) showScreen("result");
    else showScreen("capture");
  }

  function fillSummary(container, template, summary) {
    container.textContent = "";
    normalizeSummary(summary, template).forEach(function (section) {
      var heading = document.createElement("h4");
      heading.textContent = tf(section.headingKey);
      container.appendChild(heading);
      if (!section.points.length) {
        var paragraph = document.createElement("p");
        paragraph.textContent = tf(section.emptyKey);
        container.appendChild(paragraph);
        return;
      }
      var list = document.createElement("ul");
      section.points.forEach(function (point) {
        var item = document.createElement("li");
        item.textContent = point;
        list.appendChild(item);
      });
      container.appendChild(list);
    });
  }

  function fillMap(container, map) {
    container.textContent = "";
    var norm = normalizeMap(map);
    if (!norm.title && !norm.branches.length) {
      var empty = document.createElement("p");
      empty.textContent = tf("cas.emptySection");
      container.appendChild(empty);
      return;
    }
    if (norm.title) {
      var title = document.createElement("p");
      title.className = "cas-map-title";
      title.textContent = norm.title;
      container.appendChild(title);
    }
    var list = document.createElement("ul");
    norm.branches.forEach(function (branch) {
      var item = document.createElement("li");
      item.className = "cas-map-branch";
      item.appendChild(document.createTextNode(branch.title));
      if (branch.points.length) {
        var points = document.createElement("ul");
        branch.points.forEach(function (point) {
          var li = document.createElement("li");
          li.className = "cas-map-point";
          li.textContent = point;
          points.appendChild(li);
        });
        item.appendChild(points);
      }
      list.appendChild(item);
    });
    container.appendChild(list);
  }

  function renderTranscriptToggle() {
    var open = $("cas-transcript-details").open;
    $("cas-transcript-toggle").textContent = tf(open ? "cas.result.hideTranscript" : "cas.result.showTranscript");
  }

  function renderAsk() {
    var partial = !!(state.result && state.result.partial);
    var base = currentApiBase();
    var left = LIMITS.maxQuestions - state.askCount;
    var blocked = partial || !base || left <= 0 || state.asking;
    var log = $("cas-ask-log");
    log.textContent = "";
    state.qa.forEach(function (entry) {
      var bubble = document.createElement("div");
      bubble.className = "cas-bubble " + (entry.who === "you" ? "cas-bubble-you" : "cas-bubble-reply");
      var who = document.createElement("span");
      who.className = "cas-bubble-who";
      who.textContent = entry.who === "you" ? tf("cas.ask.you") : (entry.who === "pending" ? tf("cas.ask.pending") : tf("cas.ask.reply"));
      var body = document.createElement("p");
      body.textContent = entry.who === "pending" ? tf("cas.ask.pending") : entry.text;
      bubble.appendChild(who);
      if (entry.who !== "pending") bubble.appendChild(body);
      log.appendChild(bubble);
    });
    if (state.asking) {
      var pending = document.createElement("div");
      pending.className = "cas-bubble cas-bubble-reply";
      var label = document.createElement("span");
      label.className = "cas-bubble-who";
      label.textContent = tf("cas.ask.pending");
      pending.appendChild(label);
      log.appendChild(pending);
    }
    var presets = $("cas-ask-presets");
    presets.textContent = "";
    var keys = PRESET_KEYS[state.template] || PRESET_KEYS.lesson;
    keys.forEach(function (key) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "btn-ghost";
      button.textContent = tf(key);
      button.disabled = blocked;
      button.addEventListener("click", function () { sendQuestion(tf(key)); });
      presets.appendChild(button);
    });
    var remaining = $("cas-ask-remaining");
    remaining.hidden = partial;
    remaining.textContent = tf("cas.ask.remaining", { n: Math.max(0, left) });
    var exhausted = $("cas-ask-exhausted");
    if (left <= 0 && !partial) {
      exhausted.hidden = false;
      exhausted.textContent = tf("cas.ask.exhausted");
    } else {
      exhausted.hidden = true;
      exhausted.textContent = "";
    }
    var input = $("cas-ask-input");
    input.disabled = blocked;
    var text = input.value.replace(/\s+/g, " ").trim();
    $("cas-ask-send").disabled = blocked || !text;
    $("cas-ask-retry").hidden = !(state.askFailed && !blocked);
    $("cas-ask").classList.toggle("cas-ask-empty", state.qa.length === 0 && !state.asking);
    $("cas-ask").classList.toggle("is-disabled", partial || !base);
  }

  function renderResult() {
    if (!state.result) return;
    fillSummary($("cas-summary"), state.template, state.result.rawSummary);
    fillMap($("cas-map"), state.result.map);
    $("cas-transcript").textContent = state.result.transcript || "";
    renderTranscriptToggle();
    $("cas-retry-summary").hidden = !state.result.partial;
    renderAsk();
    renderMessages();
    updateMeta();
  }

  function copyText(text, button, labelKey) {
    function done() {
      state.copyButton = button;
      state.copyKey = labelKey;
      button.textContent = tf("cas.copy.done");
      clearTimeout(state.copyTimer);
      state.copyTimer = setTimeout(function () {
        button.textContent = tf(labelKey);
        state.copyButton = null;
        state.copyKey = "";
      }, 2000);
    }
    function fallback() {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      document.body.removeChild(area);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else {
      fallback();
    }
  }

  function sendQuestion(text) {
    var question = String(text || "").trim();
    if (!question || state.asking || state.busy) return;
    if (!state.result || state.result.partial) return;
    if (!currentApiBase()) return;
    if (state.askCount >= LIMITS.maxQuestions) return;
    state.askFailed = false;
    state.messages.ask = "";
    state.lastQuestion = question;
    state.qa.push({ who: "you", text: question });
    state.asking = true;
    $("cas-ask-input").value = "";
    renderAsk();
    var epoch = state.epoch;
    var job = runAsk({
      apiBase: currentApiBase(),
      transcript: state.result.transcript || "",
      summary: state.result.rawSummary,
      template: state.template,
      question: question,
      language: state.language,
      fetch: root.fetch.bind(root)
    });
    state.askJob = job;
    job.promise.then(function (result) {
      if (state.epoch !== epoch || !state.result) return;
      state.asking = false;
      state.askJob = null;
      if (result.reached) state.askCount += 1;
      if (result.ok) {
        state.qa.push({ who: "reply", text: result.answer || "" });
        state.askFailed = false;
        $("cas-ask-input").value = "";
      } else if (result.error !== "cancelled") {
        state.askFailed = true;
        state.messages.ask = result.error === "quota" ? "cas.err.quota" : "cas.err.ask";
      }
      renderAsk();
      renderMessages();
    });
  }

  function onAnother() {
    state.epoch += 1;
    if (state.prepareJob) state.prepareJob.cancel();
    if (state.askJob) state.askJob.cancel();
    if (state.recStatus === "recording" || state.recStatus === "paused") stopRecorder(true);
    releaseStream();
    state.busy = false;
    state.prepareJob = null;
    state.askJob = null;
    state.record = null;
    state.upload = null;
    state.result = null;
    state.submitted = null;
    state.qa = [];
    state.askCount = 0;
    state.asking = false;
    state.askFailed = false;
    state.consentAccepted = false;
    state.recStatus = state.unsupported ? "unsupported" : "idle";
    state.accumulatedMs = 0;
    state.warned2 = false;
    state.autoStop = false;
    state.previewOk = "";
    state.messages = { setup: "", consent: "", record: "", upload: "", capture: "", result: "", ask: "" };
    var box = $("cas-consent-check");
    box.checked = false;
    $("cas-consent-go").disabled = true;
    var details = $("cas-transcript-details");
    if (details) details.open = false;
    var input = $("cas-ask-input");
    if (input) input.value = "";
    var file = $("cas-file");
    if (file) file.value = "";
    updateTimer();
    syncSetup();
    showScreen("setup");
  }

  function confirmDiscardRecording() {
    if (state.recStatus !== "recording" && state.recStatus !== "paused") return true;
    if (!root.confirm(tf("cas.confirm.leaveRecord"))) return false;
    stopRecorder(true);
    return true;
  }

  function onTab(next) {
    if (next === state.tab || state.busy) return;
    if (!confirmDiscardRecording()) return;
    state.tab = next;
    state.messages.capture = "";
    syncCapture();
    var title = document.querySelector("#cas-panel-" + next + " h2");
    if (title) title.focus();
  }

  function onCaptureBack() {
    if (state.busy) return;
    var recording = state.recStatus === "recording" || state.recStatus === "paused";
    if (recording) {
      if (!confirmDiscardRecording()) return;
    } else if (state.record || state.upload) {
      if (!root.confirm(tf("cas.confirm.backCapture"))) return;
    }
    state.record = null;
    state.upload = null;
    state.messages.capture = "";
    state.messages.record = "";
    state.messages.upload = "";
    state.previewOk = "";
    state.recStatus = state.unsupported ? "unsupported" : "idle";
    state.accumulatedMs = 0;
    updateTimer();
    var file = $("cas-file");
    if (file) file.value = "";
    showScreen("setup");
  }

  function onContinue() {
    if (!state.language || !state.template) {
      state.messages.setup = "cas.err.needChoice";
      renderMessages();
      return;
    }
    state.messages.setup = "";
    saveChoices();
    if (state.consentAccepted) showScreen("capture");
    else {
      $("cas-consent-check").checked = false;
      $("cas-consent-go").disabled = true;
      showScreen("consent");
    }
  }

  function onConsentGo() {
    if (!$("cas-consent-check").checked) {
      state.messages.consent = "cas.err.needConsent";
      renderMessages();
      return;
    }
    state.messages.consent = "";
    state.consentAccepted = true;
    showScreen("capture");
  }

  function bind() {
    ["yue", "en", "zh"].forEach(function (code) {
      $("cas-opt-" + code).addEventListener("click", function () {
        state.language = code;
        state.messages.setup = "";
        saveChoices();
        syncSetup();
        renderMessages();
      });
    });
    ["lesson", "parents", "staff"].forEach(function (code) {
      $("cas-tpl-" + code).addEventListener("click", function () {
        state.template = code;
        state.messages.setup = "";
        saveChoices();
        syncSetup();
        renderMessages();
      });
    });
    $("cas-continue").addEventListener("click", onContinue);
    $("cas-consent-check").addEventListener("change", function () {
      $("cas-consent-go").disabled = !$("cas-consent-check").checked;
      if ($("cas-consent-check").checked) state.messages.consent = "";
      renderMessages();
    });
    $("cas-consent-go").addEventListener("click", onConsentGo);
    $("cas-consent-back").addEventListener("click", function () {
      $("cas-consent-check").checked = false;
      $("cas-consent-go").disabled = true;
      state.messages.consent = "";
      showScreen("setup");
    });
    $("cas-capture-lang").addEventListener("change", function () {
      if (state.busy) return;
      state.language = $("cas-capture-lang").value;
      saveChoices();
      syncSetup();
      syncCapture();
    });
    $("cas-capture-tpl").addEventListener("change", function () {
      if (state.busy) return;
      state.template = $("cas-capture-tpl").value;
      saveChoices();
      syncSetup();
      syncCapture();
    });
    $("cas-tab-record").addEventListener("click", function () { onTab("record"); });
    $("cas-tab-upload").addEventListener("click", function () { onTab("upload"); });
    $("cas-tablist").addEventListener("keydown", function (event) {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      var next = state.tab === "record" ? "upload" : "record";
      onTab(next);
      $(next === "record" ? "cas-tab-record" : "cas-tab-upload").focus();
    });
    $("cas-rec-start").addEventListener("click", onRecordStart);
    $("cas-rec-pause").addEventListener("click", onPause);
    $("cas-rec-resume").addEventListener("click", onResume);
    $("cas-rec-stop").addEventListener("click", onStopClick);
    $("cas-rec-retry").addEventListener("click", onRecordStart);
    $("cas-rerecord").addEventListener("click", onRerecord);
    $("cas-file").addEventListener("change", function () {
      var file = $("cas-file").files && $("cas-file").files[0];
      $("cas-file").value = "";
      if (file) onFileChosen(file);
    });
    $("cas-change").addEventListener("click", onChangeFile);
    $("cas-start").addEventListener("click", onStart);
    $("cas-retry-prepare").addEventListener("click", onStart);
    $("cas-capture-back").addEventListener("click", onCaptureBack);
    $("cas-cancel").addEventListener("click", onCancel);
    $("cas-copy-summary").addEventListener("click", function () {
      var text = summaryPlain(normalizeSummary(state.result && state.result.rawSummary, state.template), tf);
      copyText(text, $("cas-copy-summary"), "cas.copy.summary");
    });
    $("cas-copy-map").addEventListener("click", function () {
      var text = mapPlain(state.result && state.result.map);
      if (!text) text = tf("cas.emptySection");
      copyText(text, $("cas-copy-map"), "cas.copy.map");
    });
    $("cas-copy-transcript").addEventListener("click", function () {
      copyText((state.result && state.result.transcript) || "", $("cas-copy-transcript"), "cas.copy.transcript");
    });
    $("cas-transcript-details").addEventListener("toggle", renderTranscriptToggle);
    $("cas-ask-input").addEventListener("input", renderAsk);
    $("cas-ask-input").addEventListener("keydown", function (event) {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      sendQuestion($("cas-ask-input").value);
    });
    $("cas-ask-send").addEventListener("click", function () {
      sendQuestion($("cas-ask-input").value);
    });
    $("cas-ask-retry").addEventListener("click", function () {
      if (!state.lastQuestion) return;
      var last = state.qa[state.qa.length - 1];
      if (last && last.who === "you" && last.text === state.lastQuestion) state.qa.pop();
      sendQuestion(state.lastQuestion);
    });
    $("cas-print").addEventListener("click", function () { root.print(); });
    $("cas-another").addEventListener("click", onAnother);
    $("cas-retry-summary").addEventListener("click", onStart);
    document.addEventListener("langchange", function () {
      syncSetup();
      renderMessages();
      updateMeta();
      if (state.screen === "capture") syncCapture();
      if (state.screen === "processing") {
        setPhase(state.phase || "upload", state.phaseFailed);
        renderEta();
      }
      if (state.screen === "result") renderResult();
      if (state.copyButton && state.copyKey) state.copyButton.textContent = tf("cas.copy.done");
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "hidden") return;
      if (state.recStatus !== "recording" && state.recStatus !== "paused") return;
      state.messages.record = "cas.err.background";
      renderMessages();
    });
    root.addEventListener("beforeunload", function (event) {
      var dirty = state.recStatus === "recording" || state.recStatus === "paused" || state.busy || state.result || state.record || state.upload;
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
    document.addEventListener("click", function (event) {
      if (state.recStatus !== "recording" && state.recStatus !== "paused") return;
      var link = event.target.closest ? event.target.closest("a[href]") : null;
      if (!link) return;
      if (!root.confirm(tf("cas.confirm.leaveRecord"))) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      stopRecorder(true);
    }, true);
  }

  function maybeLayoutFixture() {
    var params;
    try { params = new URLSearchParams(root.location.search); }
    catch (e) { return; }
    if (params.get("casLayout") !== "1") return;
    // Temporary layout fixture. Off unless this exact query is present.
    // The default empty-apiBase path never shows these notes.
    state.language = state.language || "yue";
    state.template = state.template || "lesson";
    state.result = {
      transcript: "Layout fixture transcript.",
      rawSummary: { "1": ["Layout point."], "2": [], "3": ["Another layout point."], "4": [] },
      map: { title: "Layout fixture", branches: [{ title: "Branch", points: ["Leaf"] }] },
      partial: false
    };
    syncSetup();
    showScreen("result");
  }

  function init() {
    state.unsupported = !recordingSupported();
    if (state.unsupported) state.recStatus = "unsupported";
    loadChoices();
    bind();
    syncSetup();
    updateTimer();
    showScreen("setup");
    maybeLayoutFixture();
  }

  document.addEventListener("DOMContentLoaded", init);
})(typeof window !== "undefined" ? window : global);
