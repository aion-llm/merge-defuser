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

  var api = {
    CHOICES: CHOICES, hunkLines: hunkLines, hunksOf: hunksOf, resolve: resolve,
    testPasses: testPasses, evaluate: evaluate, allPass: allPass,
    combinations: combinations, winningCombos: winningCombos,
    withMarkers: withMarkers, LABELS: LABELS, initialChoices: initialChoices,
    applyChoice: applyChoice, choiceForKey: choiceForKey, moveFocus: moveFocus, rows: rows, panel: panel, deploy: deploy, formatTime: formatTime
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MDLogic = api;
})(typeof window !== "undefined" ? window : this);
