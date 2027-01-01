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
  function rows(scenario, choices) {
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
      out.push({ kind: "marker", text: "<<<<<<< ours", note: seg.ours.msg, hunk: i });
      seg.ours.lines.forEach(function (t) { out.push({ kind: "ours", text: t, hunk: i }); });
      out.push({ kind: "marker", text: "=======", hunk: i });
      seg.theirs.lines.forEach(function (t) { out.push({ kind: "theirs", text: t, hunk: i }); });
      out.push({ kind: "marker", text: ">>>>>>> theirs", note: seg.theirs.msg, hunk: i });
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

  // ---- The fuse. Pure: every function takes the time (ms) as an argument. ----
  var WRONG_DEPLOY_PENALTY = 10; // seconds lost per failed deploy
  var WARN_SECONDS = 10;         // the calm pulse starts here

  // Seconds on the fuse for a scenario at a position in the run.
  function fuseSeconds(hunkCount, levelIndex) {
    return Math.max(30, 25 + 20 * hunkCount - 3 * levelIndex);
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
  // every 10 seconds, and every second in the last 5. Null when out of time.
  function announceKey(left) {
    var s = Math.ceil(left);
    if (s <= 0) return 0;
    return s <= 5 ? s : Math.ceil(s / 10) * 10;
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
  function levelScore(hunkCount, secondsLeft, streak) {
    return hunkCount * HUNK_POINTS + Math.floor(secondsLeft) * SECOND_POINTS +
      Math.min(streak, STREAK_CAP) * STREAK_POINTS;
  }

  function newRun() { return { level: 0, score: 0, streak: 0, cleared: 0 }; }

  // Returns { run, gained }. `clean` is true when no deploy failed on this level.
  function clearLevel(run, hunkCount, secondsLeft, clean) {
    var gained = levelScore(hunkCount, secondsLeft, run.streak);
    return {
      gained: gained,
      run: { level: run.level + 1, score: run.score + gained,
             streak: clean ? run.streak + 1 : 0, cleared: run.cleared + 1 }
    };
  }

  // Losing keeps the score but ends the streak; the same level is retried.
  function loseLevel(run) {
    return { level: run.level, score: run.score, streak: 0, cleared: run.cleared };
  }

  function runFinished(run, levelCount) { return run.level >= levelCount; }

  function failingTests(scenario, choices) {
    return evaluate(scenario, choices).filter(function (r) { return !r.ok; })
      .map(function (r) { return r.name; });
  }

  var api = {
    CHOICES: CHOICES, hunkLines: hunkLines, hunksOf: hunksOf, resolve: resolve,
    testPasses: testPasses, evaluate: evaluate, allPass: allPass,
    combinations: combinations, winningCombos: winningCombos,
    withMarkers: withMarkers, LABELS: LABELS, initialChoices: initialChoices,
    applyChoice: applyChoice, choiceForKey: choiceForKey, moveFocus: moveFocus, rows: rows, panel: panel, deploy: deploy, formatTime: formatTime,
    WRONG_DEPLOY_PENALTY: WRONG_DEPLOY_PENALTY, WARN_SECONDS: WARN_SECONDS, fuseSeconds: fuseSeconds,
    newTimer: newTimer, remaining: remaining, expired: expired, penalize: penalize, tension: tension,
    announceKey: announceKey, announceText: announceText, levelOrder: levelOrder, levelScore: levelScore,
    newRun: newRun, clearLevel: clearLevel, loseLevel: loseLevel, runFinished: runFinished, failingTests: failingTests
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MDLogic = api;
})(typeof window !== "undefined" ? window : this);
