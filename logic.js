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
    withMarkers: withMarkers, formatTime: formatTime
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MDLogic = api;
})(typeof window !== "undefined" ? window : this);
