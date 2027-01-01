"use strict";
var assert = require("assert");
var L = require("./logic.js");
var scenarios = require("./scenarios.js");

var failures = 0;
function check(name, fn) {
  try { fn(); console.log("ok   " + name); }
  catch (e) { failures++; console.log("FAIL " + name + "\n     " + e.message); }
}

check("eight scenarios with unique ids", function () {
  assert.strictEqual(scenarios.length, 8);
  var ids = {};
  scenarios.forEach(function (s) { assert(!ids[s.id]); ids[s.id] = 1; });
});

check("scenarios are 5-15 lines with 1-6 hunks", function () {
  scenarios.forEach(function (s) {
    var n = L.hunksOf(s).length;
    assert(n >= 1 && n <= 6, s.id + " hunks " + n);
    var lines = L.resolve(s, s.solution).length;
    assert(lines >= 3 && lines <= 15, s.id + " lines " + lines);
  });
});

scenarios.forEach(function (s) {
  check(s.id + ": exactly one winning combination, the declared one", function () {
    var wins = L.winningCombos(s);
    assert.strictEqual(wins.length, 1, "winners: " + JSON.stringify(wins));
    assert.deepStrictEqual(wins[0], s.solution);
  });
  check(s.id + ": hunks have both commit notes and a blame line", function () {
    L.hunksOf(s).forEach(function (h) {
      [h.ours, h.theirs].forEach(function (side) {
        assert(side.msg && side.who && Array.isArray(side.lines));
      });
    });
  });
});

check("resolve joins text and chosen sides", function () {
  var s = scenarios[0];
  assert.deepStrictEqual(L.resolve(s, ["theirs"]).slice(-2), ["  return sum;", "}"]);
  assert.strictEqual(L.resolve(s, ["both"]).length, L.resolve(s, ["none"]).length + 2);
});

check("withMarkers shows conflict markers", function () {
  var out = L.withMarkers(scenarios[0]);
  assert(out.indexOf("<<<<<<< ours") !== -1);
  assert(out.indexOf("=======") !== -1);
  assert(out.indexOf(">>>>>>> theirs") !== -1);
});

check("rows: undecided hunk shows markers and both commit notes", function () {
  var s = scenarios[0];
  var r = L.rows(s, L.initialChoices(s));
  var markers = r.filter(function (x) { return x.kind === "marker"; });
  assert.deepStrictEqual(markers.map(function (m) { return m.text; }),
    ["<<<<<<< ours", "=======", ">>>>>>> theirs"]);
  assert.strictEqual(markers[0].note, "fix: round half up");
  assert.strictEqual(markers[2].note, "perf: skip rounding");
});

check("rows: a decided hunk shows only the kept lines", function () {
  var s = scenarios[0];
  var r = L.rows(s, ["theirs"]);
  assert(!r.some(function (x) { return x.kind === "marker"; }));
  assert.deepStrictEqual(r.filter(function (x) { return x.kind === "kept"; })
    .map(function (x) { return x.text; }), ["  return sum;"]);
  assert.strictEqual(L.rows(s, ["none"]).filter(function (x) { return x.kind === "empty"; }).length, 1);
  assert.strictEqual(L.rows(s, ["both"]).filter(function (x) { return x.kind === "kept"; }).length, 2);
});

check("applyChoice is pure and ignores bad input", function () {
  var c = [null, null];
  var n = L.applyChoice(c, 1, "both");
  assert.deepStrictEqual(c, [null, null]);
  assert.deepStrictEqual(n, [null, "both"]);
  assert.deepStrictEqual(L.applyChoice(n, 5, "ours"), n);
  assert.deepStrictEqual(L.applyChoice(n, 0, "rm -rf"), n);
});

check("keys 1-4 map to the four choices; focus is clamped", function () {
  assert.deepStrictEqual(["1", "2", "3", "4", "5", "x"].map(L.choiceForKey),
    ["ours", "theirs", "both", "none", null, null]);
  assert.strictEqual(L.moveFocus(0, -1, 3), 0);
  assert.strictEqual(L.moveFocus(2, 1, 3), 2);
  assert.strictEqual(L.moveFocus(1, 1, 3), 2);
});

check("panel reports pass/fail per test name for a set of choices", function () {
  var s = scenarios[0];
  var p = L.panel(s, ["theirs"]);
  assert.deepStrictEqual(p.results, [
    { name: "rounds 19.995 to 20.00", ok: false },
    { name: "returns a number", ok: true }
  ]);
  assert.strictEqual(p.passed, 1);
  assert.strictEqual(p.total, 2);
  assert.strictEqual(L.panel(s, [null]).passed, 0);
  assert.strictEqual(L.panel(s, [null]).undecided, 1);
});

check("deploy: conflicts, red, and win", function () {
  scenarios.forEach(function (s) {
    assert.strictEqual(L.deploy(s, L.initialChoices(s)).status, "conflicts");
    assert.strictEqual(L.deploy(s, s.solution).status, "win");
  });
  assert.strictEqual(L.deploy(scenarios[0], ["theirs"]).status, "red");
  // Every wrong combination of every scenario is refused.
  scenarios.forEach(function (s) {
    L.combinations(L.hunksOf(s).length).forEach(function (c) {
      var win = JSON.stringify(c) === JSON.stringify(s.solution);
      assert.strictEqual(L.deploy(s, c).status === "win", win, s.id + " " + c);
    });
  });
});

check("formatTime", function () {
  assert.strictEqual(L.formatTime(40), "00:40");
  assert.strictEqual(L.formatTime(112.2), "01:53");
  assert.strictEqual(L.formatTime(-3), "00:00");
});

if (failures) { console.log(failures + " failed"); process.exit(1); }
console.log("all passed");
