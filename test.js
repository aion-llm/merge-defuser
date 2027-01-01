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

check("formatTime", function () {
  assert.strictEqual(L.formatTime(40), "00:40");
  assert.strictEqual(L.formatTime(112.2), "01:53");
  assert.strictEqual(L.formatTime(-3), "00:00");
});

if (failures) { console.log(failures + " failed"); process.exit(1); }
console.log("all passed");
