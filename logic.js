/* Pure logic for merge-defuser. No DOM, no eval. Works in browsers and Node. */
(function (root) {
  "use strict";

  var CHOICES = ["ours", "theirs", "both", "none"];

  // Lines a hunk contributes for one choice.
  function hunkLines(hunk, choice) {
    if (choice === "ours") return hunk.ours.lines.slice();
    if (choice === "theirs") return hunk.theirs.lines.slice();
    if (choice === "both") return hunk.ours.lines.concat(hunk.theirs.lines);
    if (choice === "none") return [];
    throw new Error("unknown choice: " + choice);
  }

  function hunksOf(scenario) {
    return scenario.segments.filter(function (s) { return s.type === "hunk"; });
  }

  // The merged file as an array of lines. choices[i] is for the i-th hunk.
  function resolve(scenario, choices) {
    var out = [];
    var h = 0;
    scenario.segments.forEach(function (seg) {
      if (seg.type === "text") out = out.concat(seg.lines);
      else out = out.concat(hunkLines(seg, choices[h++]));
    });
    return out;
  }

  // A test is { name, pass: [[hunkIndex, [allowedChoices]], ...] }.
  // It passes when every listed hunk has one of its allowed choices.
  function testPasses(test, choices) {
    return test.pass.every(function (rule) {
      return rule[1].indexOf(choices[rule[0]]) !== -1;
    });
  }

  function evaluate(scenario, choices) {
    return scenario.tests.map(function (t) {
      return { name: t.name, ok: testPasses(t, choices) };
    });
  }

  function allPass(scenario, choices) {
    return evaluate(scenario, choices).every(function (r) { return r.ok; });
  }

  // Every combination of choices, as arrays.
  function combinations(n) {
    var combos = [[]];
    for (var i = 0; i < n; i++) {
      var next = [];
      combos.forEach(function (c) {
        CHOICES.forEach(function (ch) { next.push(c.concat([ch])); });
      });
      combos = next;
    }
    return combos;
  }

  function winningCombos(scenario) {
    return combinations(hunksOf(scenario).length).filter(function (c) {
      return allPass(scenario, c);
    });
  }

  // Render a scenario with conflict markers, as display lines.
  function withMarkers(scenario) {
    var out = [];
    scenario.segments.forEach(function (seg) {
      if (seg.type === "text") { out = out.concat(seg.lines); return; }
      out.push("<<<<<<< ours");
      out = out.concat(seg.ours.lines);
      out.push("=======");
      out = out.concat(seg.theirs.lines);
      out.push(">>>>>>> theirs");
    });
    return out;
  }

  var LABELS = {
    ours: "TAKE OURS", theirs: "TAKE THEIRS", both: "TAKE BOTH", none: "DROP BOTH"
  };

  // A fresh board: no hunk has been decided yet (null).
  function initialChoices(scenario) {
    return hunksOf(scenario).map(function () { return null; });
  }

  // Returns a new choices array with hunk `index` set. Ignores bad input.
  function applyChoice(choices, index, choice) {
    if (CHOICES.indexOf(choice) === -1 || index < 0 || index >= choices.length) {
      return choices.slice();
    }
    var next = choices.slice();
    next[index] = choice;
    return next;
  }

  // Key 1-4 to a choice, or null.
  function choiceForKey(key) {
    var i = parseInt(key, 10);
    return i >= 1 && i <= 4 ? CHOICES[i - 1] : null;
  }

  // Move focus between hunks, clamped at both ends.
  function moveFocus(current, delta, count) {
    return Math.min(count - 1, Math.max(0, current + delta));
  }

  // Display rows for the board. An undecided hunk shows its conflict markers
  // and each side's commit note; a decided hunk shows the lines that were kept.
  // Row: { kind: text|marker|ours|theirs|kept|empty, text, hunk }
  // `blamed` (optional) lists hunk indexes whose authors were revealed.
  function rows(scenario, choices, blamed) {
    var out = [];
    var h = 0;
    scenario.segments.forEach(function (seg) {
      if (seg.type === "text") {
        seg.lines.forEach(function (t) { out.push({ kind: "text", text: t, hunk: -1 }); });
        return;
      }
      var i = h++;
      var c = choices[i];
      if (c) {
        var kept = hunkLines(seg, c);
        if (!kept.length) out.push({ kind: "empty", text: "(nothing kept)", hunk: i });
        kept.forEach(function (t) { out.push({ kind: "kept", text: t, hunk: i }); });
        return;
      }
      var shown = blamed && blamed.indexOf(i) !== -1;
      out.push({ kind: "marker", text: "<<<<<<< ours",
        note: shown ? seg.ours.msg + " | blame: " + seg.ours.who : seg.ours.msg, hunk: i });
      seg.ours.lines.forEach(function (t) { out.push({ kind: "ours", text: t, hunk: i }); });
      out.push({ kind: "marker", text: "=======", hunk: i });
      seg.theirs.lines.forEach(function (t) { out.push({ kind: "theirs", text: t, hunk: i }); });
      out.push({ kind: "marker", text: ">>>>>>> theirs",
        note: shown ? seg.theirs.msg + " | blame: " + seg.theirs.who : seg.theirs.msg, hunk: i });
    });
    return out;
  }

  // The tests panel: one row per test plus counts.
  function panel(scenario, choices) {
    var results = evaluate(scenario, choices);
    var passed = results.filter(function (r) { return r.ok; }).length;
    return {
      results: results, passed: passed, total: results.length,
      undecided: choices.filter(function (c) { return !c; }).length
    };
  }

  // Deploying with conflict markers left in the file is refused; a red test
  // suite is a failed deploy; only an all-green board wins.
  function deploy(scenario, choices) {
    var p = panel(scenario, choices);
    if (p.undecided) return { status: "conflicts", panel: p };
    if (p.passed !== p.total) return { status: "red", panel: p };
    return { status: "win", panel: p };
  }

  function formatTime(seconds) {
    var s = Math.max(0, Math.ceil(seconds));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
  }

  // ---- Modes. "friday" is the hard one: Friday 17:00. ----
  var MODES = {
    normal: { id: "normal", name: "Normal", fuse: 1, tests: 3, blame: 2, multiplier: 1,
              blurb: "Full fuse, three test runs and two blames per level." },
    friday: { id: "friday", name: "Friday 17:00", fuse: 0.9, tests: 1, blame: 0, multiplier: 1.5,
              blurb: "90% of the fuse, one test run per level, no blame, score x1.5." }
  };
  function modeOf(id) { return MODES[id] || MODES.normal; }

  // Reads ?mode=friday from a location.search string. Anything else is normal.
  function modeFromSearch(search) {
    var m = /[?&]mode=([^&#]*)/.exec(search || "");
    return m && MODES.hasOwnProperty(m[1].toLowerCase()) ? m[1].toLowerCase() : "normal";
  }

  function modeTitle(id) {
    return "merge-defuser ~ release/" + (id === "friday" ? "friday-17-00 [FRIDAY 17:00 hard mode]" : "tuesday-10-00 [normal]");
  }

  // Best score per mode, kept under separate localStorage keys.
  // `storage` is anything with getItem/setItem (localStorage, or a fake).
  // `variant` is optional: "daily-2027-01-01" or "seed-42" keep their own best.
  function bestKey(id, variant) {
    return "merge-defuser.best." + modeOf(id).id + (variant ? "." + variant : "");
  }
  function loadBest(storage, id, variant) {
    try {
      var n = parseInt(storage.getItem(bestKey(id, variant)), 10);
      return n > 0 ? n : 0;
    } catch (e) { return 0; }
  }
  // Stores the score when it beats the best. Returns the best after the call.
  function saveBest(storage, id, score, variant) {
    var best = loadBest(storage, id, variant);
    if (score > best) {
      best = score;
      try { storage.setItem(bestKey(id, variant), String(score)); } catch (e) { /* private mode: fine */ }
    }
    return best;
  }

  // ---- The fuse. Pure: every function takes the time (ms) as an argument. ----
  var WRONG_DEPLOY_PENALTY = 10; // seconds lost per failed deploy
  var WARN_SECONDS = 10;         // the calm pulse starts here

  // ---- Human-like delay model, shared by the fuse and tools/solver.js ----
  // A careful human glances at the brief and test names, reads each hunk for a
  // few seconds (more for longer sides, more again for a trap), picks a side
  // with one key, runs the tests once, then deploys.
  var HUMAN = { glance: 2, hunkBase: 2, perLine: 0.6, trapExtra: 3, act: 1, readTests: 1, deploy: 1 };
  function humanSeconds(scenario) {
    var t = HUMAN.glance;
    hunksOf(scenario).forEach(function (h, i) {
      t += HUMAN.hunkBase + HUMAN.perLine * (h.ours.lines.length + h.theirs.lines.length) + HUMAN.act;
      if (scenario.trap && scenario.trap.hunk === i) t += HUMAN.trapExtra;
    });
    return t + RUN_TESTS_COST + HUMAN.readTests + HUMAN.deploy;
  }

  // Normal mode leaves the careful human about 22% spare on the first level,
  // shrinking by 0.4 points per level down to 12% (the heat). Friday 17:00
  // multiplies the fuse, which is what makes it tight.
  var SPARE_FIRST = 0.22, SPARE_STEP = 0.004, SPARE_LAST = 0.12;
  function spareTarget(levelIndex) {
    return Math.max(SPARE_LAST, SPARE_FIRST - SPARE_STEP * Math.max(0, levelIndex));
  }
  function fuseSeconds(scenario, levelIndex, mode) {
    var exact = humanSeconds(scenario) / (1 - spareTarget(levelIndex));
    return Math.max(10, Math.round(exact * modeOf(mode).fuse));
  }

  function newTimer(totalSeconds, nowMs) {
    return { total: totalSeconds, startedAt: nowMs, penalty: 0 };
  }

  function remaining(timer, nowMs) {
    var used = (nowMs - timer.startedAt) / 1000 + timer.penalty;
    return Math.max(0, timer.total - used);
  }

  function expired(timer, nowMs) { return remaining(timer, nowMs) <= 0; }

  // Returns a new timer that has lost `seconds`.
  function penalize(timer, seconds) {
    return { total: timer.total, startedAt: timer.startedAt,
             penalty: timer.penalty + (seconds === undefined ? WRONG_DEPLOY_PENALTY : seconds) };
  }

  // How the fuse looks: fraction left (0..1) and a stage name.
  function tension(timer, nowMs) {
    var left = remaining(timer, nowMs);
    var fraction = timer.total > 0 ? left / timer.total : 0;
    var stage = left <= 0 ? "out" : left <= WARN_SECONDS ? "critical" :
                fraction <= 0.4 ? "red" : "amber";
    return { left: left, fraction: fraction, stage: stage };
  }

  // A number that changes only when the screen reader should hear the time:
  // every 30 seconds, then at 10 and at 5. 0 when out of time. Quiet on purpose.
  function announceKey(left) {
    var s = Math.ceil(left);
    if (s <= 0) return 0;
    if (s <= 5) return 5;
    if (s <= 10) return 10;
    return Math.ceil(s / 30) * 30;
  }

  // ---- Colour contrast (WCAG 2.x relative luminance), for the palette test ----
  function luminance(hex) {
    var n = parseInt(hex.replace("#", ""), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (c) {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }).reduce(function (sum, v, i) { return sum + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
  }
  function contrastRatio(a, b) {
    var x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  function announceText(left) {
    var k = announceKey(left);
    if (k === 0) return "Time is up.";
    return k + " seconds left on the fuse.";
  }

  // ---- Levels, score, streak ----
  // All scenarios, fewest hunks first (ties keep their original order).
  function levelOrder(all) {
    return all.map(function (s, i) { return { s: s, i: i }; })
      .sort(function (a, b) {
        return hunksOf(a.s).length - hunksOf(b.s).length || a.i - b.i;
      }).map(function (x) { return x.s; });
  }

  var HUNK_POINTS = 100, SECOND_POINTS = 10, STREAK_POINTS = 25, STREAK_CAP = 5;

  // Score for a cleared level. `streak` counts clean levels before this one.
  function levelScore(hunkCount, secondsLeft, streak, mode) {
    var base = hunkCount * HUNK_POINTS + Math.floor(secondsLeft) * SECOND_POINTS +
      Math.min(streak, STREAK_CAP) * STREAK_POINTS;
    return Math.round(base * modeOf(mode).multiplier);
  }

  function newRun() { return { level: 0, score: 0, streak: 0, cleared: 0, hotfixes: 0, secondsLeft: 0 }; }

  // Returns { run, gained }. `clean` is true when no deploy failed on this level.
  function clearLevel(run, hunkCount, secondsLeft, clean, mode) {
    var gained = levelScore(hunkCount, secondsLeft, run.streak, mode);
    return {
      gained: gained,
      run: { level: run.level + 1, score: run.score + gained,
             streak: clean ? run.streak + 1 : 0, cleared: run.cleared + 1,
             hotfixes: run.hotfixes || 0,
             secondsLeft: (run.secondsLeft || 0) + Math.floor(secondsLeft) }
    };
  }

  // Losing keeps the score but ends the streak; the same level is retried.
  function loseLevel(run) {
    return { level: run.level, score: run.score, streak: 0, cleared: run.cleared,
             hotfixes: run.hotfixes || 0, secondsLeft: run.secondsLeft || 0 };
  }

  // A failed deploy is a hotfix. Returns a new run.
  function recordHotfix(run) {
    return { level: run.level, score: run.score, streak: run.streak, cleared: run.cleared,
             hotfixes: (run.hotfixes || 0) + 1, secondsLeft: run.secondsLeft || 0 };
  }

  function runFinished(run, levelCount) { return run.level >= levelCount; }

  // ---- Daily seed. The date is always passed in; nothing here reads a clock. ----
  // "YYYY-MM-DD" in UTC from a Date the caller made.
  function utcDateString(date) {
    function p(n, w) { var t = String(n); while (t.length < w) t = "0" + t; return t; }
    return p(date.getUTCFullYear(), 4) + "-" + p(date.getUTCMonth() + 1, 2) + "-" + p(date.getUTCDate(), 2);
  }

  // FNV-1a hash of a string, as an unsigned 32-bit number.
  function hashString(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  function seedForDate(dateString) { return hashString("merge-defuser:" + dateString); }

  // Small deterministic generator (mulberry32). Returns a function giving [0, 1).
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var DAILY_COUNT = 5;

  // Picks `count` distinct scenarios for a seed, then orders them like a normal run.
  function pickScenarios(all, seed, count) {
    var n = Math.min(count || DAILY_COUNT, all.length);
    var next = rng(seed);
    var idx = all.map(function (s, i) { return i; });
    for (var i = idx.length - 1; i > 0; i--) {
      var j = Math.floor(next() * (i + 1));
      var t = idx[i]; idx[i] = idx[j]; idx[j] = t;
    }
    return levelOrder(idx.slice(0, n).sort(function (a, b) { return a - b; })
      .map(function (k) { return all[k]; }));
  }

  function dailyScenarios(all, dateString) { return pickScenarios(all, seedForDate(dateString)); }

  // Reads ?seed=N. Returns a non-negative integer, or null when absent or not a number.
  function seedFromSearch(search) {
    var m = /[?&]seed=(\d{1,10})(?:&|#|$)/.exec(search || "");
    if (!m) return null;
    var n = parseInt(m[1], 10);
    return n <= 4294967295 ? n : null;
  }

  // ---- The share line: `merge-defuser: 5/5 resolved, 1m52s left, 0 hotfixes` ----
  function shareTime(seconds) {
    var s = Math.max(0, Math.floor(seconds));
    var m = Math.floor(s / 60), r = s % 60;
    return m > 0 ? m + "m" + (r < 10 ? "0" : "") + r + "s" : r + "s";
  }

  // `label` is optional, e.g. "daily 2027-01-01" or "seed 42".
  function shareLine(run, levelCount, label) {
    var hf = run.hotfixes || 0;
    return "merge-defuser: " + run.cleared + "/" + levelCount + " resolved, " +
      shareTime(run.secondsLeft || 0) + " left, " + hf + " hotfix" + (hf === 1 ? "" : "es") +
      (label ? " [" + label + "]" : "");
  }

  // Copies with navigator.clipboard when there is one; otherwise (or when it
  // refuses) calls `select()` so the player can copy by hand. Resolves to
  // "copied" or "selected".
  function copyShare(nav, text, select) {
    function fallback() { try { select(); } catch (e) { /* nothing more to try */ } return "selected"; }
    try {
      if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
        return Promise.resolve(nav.clipboard.writeText(text)).then(function () { return "copied"; }, fallback);
      }
    } catch (e) { /* fall through */ }
    return Promise.resolve(fallback());
  }

  // ---- The tests panel shows the LAST RUN only. Running costs fuse time. ----
  var RUN_TESTS_COST = 5; // seconds

  // Per-level power-up uses. Each is limited.
  var POWERUP_LIMITS = { rerere: 1, blame: 2, tests: 3 };

  function newPowerups(mode) {
    var m = modeOf(mode);
    return { rerere: POWERUP_LIMITS.rerere, blame: m.blame, tests: m.tests };
  }

  function usesLeft(powerups, name) { return powerups[name] > 0 ? powerups[name] : 0; }

  // Returns a new powerups object with one use spent, or null when none is left.
  function spendPowerup(powerups, name) {
    if (!(name in POWERUP_LIMITS) || !(powerups[name] > 0)) return null;
    var next = {};
    Object.keys(powerups).forEach(function (k) { next[k] = powerups[k]; });
    next[name] = powerups[name] - 1;
    return next;
  }

  // Runs the tests on the current choices and costs RUN_TESTS_COST seconds.
  // Returns { run, timer }. The run remembers the choices it was made with.
  function runTests(scenario, choices, timer) {
    var p = panel(scenario, choices);
    return {
      run: { choices: choices.slice(), results: p.results, passed: p.passed, total: p.total },
      timer: penalize(timer, RUN_TESTS_COST)
    };
  }

  // What the tests panel shows. `lastRun` is null until the player runs tests.
  // Rows: { name, state: unknown|pass|fail }. status: unrun | fresh | stale.
  function testsView(scenario, lastRun, choices) {
    if (!lastRun) {
      return {
        status: "unrun",
        rows: scenario.tests.map(function (t) { return { name: t.name, state: "unknown" }; }),
        summary: "Tests not run yet. Run them (t) for " + RUN_TESTS_COST + " seconds."
      };
    }
    var stale = JSON.stringify(lastRun.choices) !== JSON.stringify(choices);
    return {
      status: stale ? "stale" : "fresh",
      rows: lastRun.results.map(function (r) { return { name: r.name, state: r.ok ? "pass" : "fail" }; }),
      summary: lastRun.passed + " of " + lastRun.total + " tests passing in the last run" +
        (stale ? " (you changed things since; this may be out of date)" : "")
    };
  }

  // ---- rerere: remembers how a conflict was resolved and reuses it ----
  // Two hunks are the same conflict when both sides have identical lines.
  function hunkSignature(hunk) {
    return hunk.ours.lines.join("\n") + "\u0001" + hunk.theirs.lines.join("\n");
  }

  // Records the choices of a won level. Returns a new memory object.
  function remember(memory, scenario, choices) {
    var next = {};
    Object.keys(memory).forEach(function (k) { next[k] = memory[k]; });
    hunksOf(scenario).forEach(function (h, i) { next[hunkSignature(h)] = choices[i]; });
    return next;
  }

  // Finds a hunk to auto-solve from memory: the focused one first, then the
  // first other. Returns { index, choice } or null when nothing is remembered
  // (or everything remembered is already applied).
  function rerere(scenario, choices, focus, memory) {
    var hs = hunksOf(scenario);
    var order = [focus].concat(hs.map(function (h, i) { return i; }).filter(function (i) { return i !== focus; }));
    for (var n = 0; n < order.length; n++) {
      var i = order[n];
      if (i < 0 || i >= hs.length) continue;
      var c = memory[hunkSignature(hs[i])];
      if (c && choices[i] !== c) return { index: i, choice: c };
    }
    return null;
  }

  // Who wrote each side of a hunk.
  function blame(scenario, index) {
    var h = hunksOf(scenario)[index];
    return h ? { ours: h.ours.who, theirs: h.theirs.who } : null;
  }

  function failingTests(scenario, choices) {
    return evaluate(scenario, choices).filter(function (r) { return !r.ok; })
      .map(function (r) { return r.name; });
  }

  var api = {
    MODES: MODES, modeOf: modeOf, modeFromSearch: modeFromSearch, modeTitle: modeTitle,
    bestKey: bestKey, loadBest: loadBest, saveBest: saveBest,
    CHOICES: CHOICES, hunkLines: hunkLines, hunksOf: hunksOf, resolve: resolve,
    testPasses: testPasses, evaluate: evaluate, allPass: allPass,
    combinations: combinations, winningCombos: winningCombos,
    withMarkers: withMarkers, LABELS: LABELS, initialChoices: initialChoices,
    applyChoice: applyChoice, choiceForKey: choiceForKey, moveFocus: moveFocus, rows: rows, panel: panel, deploy: deploy, formatTime: formatTime,
    WRONG_DEPLOY_PENALTY: WRONG_DEPLOY_PENALTY, WARN_SECONDS: WARN_SECONDS, fuseSeconds: fuseSeconds, humanSeconds: humanSeconds, spareTarget: spareTarget, HUMAN: HUMAN,
    newTimer: newTimer, remaining: remaining, expired: expired, penalize: penalize, tension: tension,
    announceKey: announceKey, contrastRatio: contrastRatio, announceText: announceText, levelOrder: levelOrder, levelScore: levelScore,
    newRun: newRun, clearLevel: clearLevel, loseLevel: loseLevel, recordHotfix: recordHotfix,
    utcDateString: utcDateString, hashString: hashString, seedForDate: seedForDate, rng: rng, DAILY_COUNT: DAILY_COUNT,
    pickScenarios: pickScenarios, dailyScenarios: dailyScenarios, seedFromSearch: seedFromSearch,
    shareTime: shareTime, shareLine: shareLine, copyShare: copyShare, runFinished: runFinished,
    hunkSignature: hunkSignature, remember: remember, rerere: rerere, blame: blame,
    RUN_TESTS_COST: RUN_TESTS_COST, POWERUP_LIMITS: POWERUP_LIMITS, newPowerups: newPowerups, usesLeft: usesLeft,
    spendPowerup: spendPowerup, runTests: runTests, testsView: testsView, failingTests: failingTests
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MDLogic = api;
})(typeof window !== "undefined" ? window : this);
