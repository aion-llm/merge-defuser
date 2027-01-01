"use strict";
var assert = require("assert");
var L = require("./logic.js");
var scenarios = require("./scenarios.js");

var TRAPS_EXPECTED = 8;
var failures = 0;
var pending = [];
function check(name, fn) {
  function bad(e) { failures++; console.log("FAIL " + name + "\n     " + e.message); }
  try {
    var r = fn();
    if (r && typeof r.then === "function") {
      pending.push(r.then(function () { console.log("ok   " + name); }, bad));
    } else console.log("ok   " + name);
  } catch (e) { bad(e); }
}

check("scenarios have unique ids", function () {
  assert(scenarios.length >= 8);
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

check("trap scenarios: the tempting choice on the trap hunk loses", function () {
  var traps = scenarios.filter(function (s) { return s.trap; });
  assert(traps.length >= TRAPS_EXPECTED, "trap scenarios: " + traps.length);
  traps.forEach(function (s) {
    assert.notStrictEqual(s.solution[s.trap.hunk], s.trap.choice, s.id);
    var c = s.solution.slice();
    c[s.trap.hunk] = s.trap.choice;
    assert.strictEqual(L.deploy(s, c).status, "red", s.id);
  });
});

check("rerere finds hunks that repeat across scenarios after the earlier one is won", function () {
  var byId = {};
  scenarios.forEach(function (s) { byId[s.id] = s; });
  var rl = byId["rate-limit"], ff = byId["final-final"];
  var mem = L.remember({}, rl, rl.solution);
  var later = scenarios.filter(function (s) {
    return s !== rl && L.hunksOf(s).some(function (h, i) {
      var hit = L.rerere(s, L.initialChoices(s), i, mem);
      return hit && hit.index === i;
    });
  });
  assert(later.length >= 1, "no scenario repeats a rate-limit hunk");
  later.forEach(function (s) {
    var hit, choices = L.initialChoices(s);
    while ((hit = L.rerere(s, choices, 0, mem))) {
      assert.strictEqual(hit.choice, s.solution[hit.index], s.id + " hunk " + hit.index);
      choices = L.applyChoice(choices, hit.index, hit.choice);
    }
  });
  var mem2 = L.remember(mem, ff, ff.solution);
  assert(scenarios.some(function (s) {
    var h = L.rerere(s, L.initialChoices(s), 0, mem2);
    return s !== ff && s !== rl && h && h.choice === s.solution[h.index];
  }));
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

check("timer ticks with an injected clock and expires", function () {
  var t = L.newTimer(60, 1000);
  assert.strictEqual(L.remaining(t, 1000), 60);
  assert.strictEqual(L.remaining(t, 31000), 30);
  assert.strictEqual(L.expired(t, 60999), false);
  assert.strictEqual(L.expired(t, 61000), true);
  assert.strictEqual(L.remaining(t, 999999), 0);
});

check("a wrong deploy costs time and does not change the old timer", function () {
  var t = L.newTimer(60, 0);
  var u = L.penalize(t, undefined);
  assert.strictEqual(L.remaining(u, 20000), 60 - 20 - L.WRONG_DEPLOY_PENALTY);
  assert.strictEqual(L.remaining(t, 20000), 40);
  assert.strictEqual(L.expired(L.penalize(t, 70), 0), true);
});

check("tension stages and coarse announcements", function () {
  var t = L.newTimer(100, 0);
  assert.strictEqual(L.tension(t, 0).stage, "amber");
  assert.strictEqual(L.tension(t, 70000).stage, "red");
  assert.strictEqual(L.tension(t, 95000).stage, "critical");
  assert.strictEqual(L.tension(t, 100000).stage, "out");
  assert.strictEqual(L.tension(t, 25000).fraction, 0.75);
  assert.strictEqual(L.announceKey(43.2), 60);
  assert.strictEqual(L.announceKey(60), 60);
  assert.strictEqual(L.announceKey(30.5), 60);
  assert.strictEqual(L.announceKey(11), 30);
  assert.strictEqual(L.announceKey(9.5), 10);
  assert.strictEqual(L.announceKey(5), 5);
  assert.strictEqual(L.announceKey(4.1), 5);
  assert.strictEqual(L.announceKey(0.2), 5);
  assert.strictEqual(L.announceKey(0), 0);
  assert.strictEqual(L.announceText(0), "Time is up.");
});

check("levels run from fewest hunks to most, using all scenarios", function () {
  var order = L.levelOrder(scenarios);
  assert.strictEqual(order.length, scenarios.length);
  for (var i = 1; i < order.length; i++) {
    assert.ok(L.hunksOf(order[i - 1]).length <= L.hunksOf(order[i]).length);
  }
  order.forEach(function (s) {
    assert.ok(L.fuseSeconds(s, 0) >= 10);
  });
});

check("score from hunks, time left and streak", function () {
  assert.strictEqual(L.levelScore(2, 30.9, 0), 200 + 300);
  assert.strictEqual(L.levelScore(2, 30, 2), 200 + 300 + 50);
  assert.strictEqual(L.levelScore(1, 0, 99), 100 + 5 * 25);
});

check("clearing advances the level and streak; a dirty clear or a loss resets it", function () {
  var r = L.newRun();
  var a = L.clearLevel(r, 1, 20, true);
  assert.strictEqual(a.run.level, 1);
  assert.strictEqual(a.run.streak, 1);
  assert.strictEqual(a.gained, 100 + 200);
  var b = L.clearLevel(a.run, 1, 20, true);
  assert.strictEqual(b.gained, 100 + 200 + 25);
  assert.strictEqual(b.run.streak, 2);
  var c = L.clearLevel(b.run, 1, 20, false);
  assert.strictEqual(c.run.streak, 0);
  assert.strictEqual(c.run.score, a.gained + b.gained + c.gained);
  var lost = L.loseLevel(b.run);
  assert.strictEqual(lost.streak, 0);
  assert.strictEqual(lost.level, b.run.level);
  assert.strictEqual(lost.score, b.run.score);
  assert.strictEqual(L.runFinished(c.run, 4), false);
  assert.strictEqual(L.runFinished(c.run, 3), true);
});

check("failing tests are listed by name", function () {
  var s = scenarios[0];
  assert.deepStrictEqual(L.failingTests(s, ["theirs"]), ["rounds 19.995 to 20.00"]);
  assert.deepStrictEqual(L.failingTests(s, s.solution), []);
});

check("tests panel shows nothing until a run; running costs 5s on the injected clock", function () {
  var s = scenarios[0];
  var v0 = L.testsView(s, null, [null]);
  assert.strictEqual(v0.status, "unrun");
  assert(v0.rows.every(function (r) { return r.state === "unknown"; }));
  assert(/not run yet/.test(v0.summary));
  var t = L.newTimer(60, 0);
  var res = L.runTests(s, ["theirs"], t);
  assert.strictEqual(L.remaining(res.timer, 10000), 60 - 10 - L.RUN_TESTS_COST);
  assert.strictEqual(L.remaining(t, 10000), 50);
  assert.strictEqual(L.RUN_TESTS_COST, 5);
  var v1 = L.testsView(s, res.run, ["theirs"]);
  assert.strictEqual(v1.status, "fresh");
  assert.deepStrictEqual(v1.rows.map(function (r) { return r.state; }), ["fail", "pass"]);
  var v2 = L.testsView(s, res.run, ["ours"]);
  assert.strictEqual(v2.status, "stale");
  assert.deepStrictEqual(v2.rows.map(function (r) { return r.state; }), ["fail", "pass"]);
});

check("a wrong deploy still costs 10s while a test run costs 5s", function () {
  assert.strictEqual(L.WRONG_DEPLOY_PENALTY, 10);
  var t = L.runTests(scenarios[0], [null], L.newTimer(60, 0)).timer;
  assert.strictEqual(L.remaining(L.penalize(t, L.WRONG_DEPLOY_PENALTY), 0), 45);
});

check("power-up uses are limited and spending is pure", function () {
  var p = L.newPowerups();
  assert.strictEqual(L.usesLeft(p, "tests"), L.POWERUP_LIMITS.tests);
  var q = p, n = 0;
  while ((q = L.spendPowerup(q, "tests")) !== null) { n++; p = q; }
  assert.strictEqual(n, L.POWERUP_LIMITS.tests);
  assert.strictEqual(L.usesLeft(p, "tests"), 0);
  assert.strictEqual(L.usesLeft(L.newPowerups(), "tests"), L.POWERUP_LIMITS.tests);
  assert.strictEqual(L.spendPowerup(L.newPowerups(), "nonsense"), null);
  assert.strictEqual(L.usesLeft(p, "rerere"), L.POWERUP_LIMITS.rerere);
});

check("rerere only solves a hunk pattern that was solved before", function () {
  var s = scenarios[0];
  assert.strictEqual(L.rerere(s, [null], 0, {}), null);
  var mem = L.remember({}, s, s.solution);
  assert.strictEqual(mem[L.hunkSignature(L.hunksOf(s)[0])], "ours");
  assert.deepStrictEqual(L.rerere(s, [null], 0, mem), { index: 0, choice: "ours" });
  // already applied: nothing to do
  assert.strictEqual(L.rerere(s, ["ours"], 0, mem), null);
  // a different conflict is not remembered
  assert.strictEqual(L.rerere(scenarios[1], [null], 0, mem), null);
  // remember is pure
  assert.deepStrictEqual(L.remember({}, s, s.solution) !== mem, true);
});

check("rerere prefers the focused hunk and spends one limited use", function () {
  var s = scenarios[2]; // two hunks
  var mem = L.remember({}, s, s.solution);
  assert.strictEqual(L.rerere(s, [null, null], 1, mem).index, 1);
  assert.strictEqual(L.rerere(s, [null, null], 0, mem).index, 0);
  var p = L.spendPowerup(L.newPowerups(), "rerere");
  assert.strictEqual(L.usesLeft(p, "rerere"), L.POWERUP_LIMITS.rerere - 1);
  assert.strictEqual(L.spendPowerup(p, "rerere"), null);
});

check("blame names both authors and only marks revealed hunks", function () {
  var s = scenarios[0];
  assert.deepStrictEqual(L.blame(s, 0), { ours: "written after a long lunch", theirs: "written at 2am" });
  assert.strictEqual(L.blame(s, 5), null);
  var plain = L.rows(s, [null]).filter(function (r) { return r.note; }).map(function (r) { return r.note; });
  assert(plain.every(function (n) { return n.indexOf("blame") === -1; }));
  var shown = L.rows(s, [null], [0]).filter(function (r) { return r.note; }).map(function (r) { return r.note; });
  assert(shown[1].indexOf("blame: written at 2am") !== -1);
  assert.strictEqual(L.usesLeft(L.newPowerups(), "blame"), L.POWERUP_LIMITS.blame);
  var p = L.spendPowerup(L.spendPowerup(L.newPowerups(), "blame"), "blame");
  assert.strictEqual(L.spendPowerup(p, "blame"), null);
});

check("friday mode: fuse is 90 percent of normal, never below its floor", function () {
  scenarios.forEach(function (s) {
    var n = L.fuseSeconds(s, 0, "normal"), f = L.fuseSeconds(s, 0, "friday");
    assert(Math.abs(f / n - 0.9) < 0.05, s.id + ": " + f + " vs " + n);
  });
  assert.strictEqual(L.fuseSeconds(scenarios[0], 3), L.fuseSeconds(scenarios[0], 3, "normal"));
  assert(L.fuseSeconds(scenarios[0], 40, "friday") >= 10);
});

check("fuse: a careful human keeps 10-25 percent spare in normal mode, little on Friday", function () {
  scenarios.forEach(function (s, i) {
    var need = L.humanSeconds(s), normal = L.fuseSeconds(s, i), fri = L.fuseSeconds(s, i, "friday");
    var spare = 1 - need / normal, tight = 1 - need / fri;
    assert(spare >= 0.10 && spare <= 0.25, s.id + " normal spare " + spare.toFixed(3));
    assert(tight >= 0 && tight <= 0.14, s.id + " friday spare " + tight.toFixed(3));
  });
  var tr = JSON.parse(JSON.stringify(scenarios.filter(function (s) { return s.trap; })[0]));
  var plain = JSON.parse(JSON.stringify(tr)); delete plain.trap;
  assert(L.humanSeconds(tr) > L.humanSeconds(plain), "a trap takes longer to read");
  assert(L.spareTarget(0) > L.spareTarget(20) && L.spareTarget(99) >= 0.12);
});

check("friday mode: one test run, no blame, rerere kept", function () {
  var p = L.newPowerups("friday");
  assert.strictEqual(L.usesLeft(p, "tests"), 1);
  assert.strictEqual(L.usesLeft(p, "blame"), 0);
  assert.strictEqual(L.spendPowerup(p, "blame"), null);
  assert.strictEqual(L.usesLeft(p, "rerere"), 1);
  assert.strictEqual(L.spendPowerup(L.spendPowerup(p, "tests"), "tests"), null);
  assert.strictEqual(L.usesLeft(L.newPowerups(), "blame"), 2);
  assert.strictEqual(L.usesLeft(L.newPowerups("normal"), "tests"), 3);
});
check("friday mode: score multiplier is 1.5 and normal is unchanged", function () {
  var base = L.levelScore(2, 30, 1);
  assert.strictEqual(L.levelScore(2, 30, 1, "normal"), base);
  assert.strictEqual(L.levelScore(2, 30, 1, "friday"), Math.round(base * 1.5));
  var r = L.clearLevel(L.newRun(), 2, 30, true, "friday");
  assert.strictEqual(r.gained, Math.round(L.levelScore(2, 30, 0) * 1.5));
  assert.strictEqual(r.run.score, r.gained);
});
check("mode comes from ?mode=friday; title bar names the mode", function () {
  assert.strictEqual(L.modeFromSearch("?mode=friday"), "friday");
  assert.strictEqual(L.modeFromSearch("?x=1&mode=FRIDAY"), "friday");
  assert.strictEqual(L.modeFromSearch("?mode=bogus"), "normal");
  assert.strictEqual(L.modeFromSearch(""), "normal");
  assert(/FRIDAY 17:00/.test(L.modeTitle("friday")));
  assert(/normal/.test(L.modeTitle("normal")));
});
check("best score is stored under a separate key per mode", function () {
  var store = {}, fake = {
    getItem: function (k) { return k in store ? store[k] : null; },
    setItem: function (k, v) { store[k] = v; }
  };
  assert.notStrictEqual(L.bestKey("normal"), L.bestKey("friday"));
  assert.strictEqual(L.saveBest(fake, "normal", 500), 500);
  assert.strictEqual(L.saveBest(fake, "friday", 300), 300);
  assert.strictEqual(L.saveBest(fake, "normal", 200), 500);
  assert.strictEqual(L.loadBest(fake, "friday"), 300);
  assert.strictEqual(Object.keys(store).length, 2);
  var broken = { getItem: function () { throw new Error("no"); }, setItem: function () { throw new Error("no"); } };
  assert.strictEqual(L.loadBest(broken, "normal"), 0);
  assert.strictEqual(L.saveBest(broken, "normal", 9), 9);
});

check("daily pick: deterministic for a date, five distinct scenarios", function () {
  var a = L.dailyScenarios(scenarios, "2027-01-01").map(function (s) { return s.id; });
  var b = L.dailyScenarios(scenarios, "2027-01-01").map(function (s) { return s.id; });
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a.length, 5);
  assert.strictEqual(new Set(a).size, 5);
  a.forEach(function (id) { assert(scenarios.some(function (s) { return s.id === id; })); });
  var picked = L.dailyScenarios(scenarios, "2027-01-01");
  for (var i = 1; i < picked.length; i++) assert(L.hunksOf(picked[i - 1]).length <= L.hunksOf(picked[i]).length);
});
check("daily pick: differs across dates and always has five distinct", function () {
  var seen = {};
  for (var d = 1; d <= 28; d++) {
    var date = "2027-02-" + (d < 10 ? "0" : "") + d;
    var ids = L.dailyScenarios(scenarios, date).map(function (s) { return s.id; });
    assert.strictEqual(new Set(ids).size, 5, date);
    seen[ids.slice().sort().join(",")] = 1;
  }
  assert(Object.keys(seen).length >= 20, "distinct daily sets: " + Object.keys(seen).length);
  assert.notDeepStrictEqual(L.dailyScenarios(scenarios, "2027-01-01").map(function (s) { return s.id; }),
                            L.dailyScenarios(scenarios, "2027-01-02").map(function (s) { return s.id; }));
});
check("the date comes in as an argument and is read in UTC", function () {
  assert.strictEqual(L.utcDateString(new Date(Date.UTC(2027, 0, 1, 23, 59, 59))), "2027-01-01");
  assert.strictEqual(L.utcDateString(new Date(Date.UTC(2027, 11, 9, 0, 0, 0))), "2027-12-09");
  assert.strictEqual(L.seedForDate("2027-01-01"), L.seedForDate("2027-01-01"));
  assert.notStrictEqual(L.seedForDate("2027-01-01"), L.seedForDate("2027-01-02"));
});
check("?seed=N picks the same five every time; junk is ignored", function () {
  assert.strictEqual(L.seedFromSearch("?seed=42"), 42);
  assert.strictEqual(L.seedFromSearch("?mode=friday&seed=7&x=1"), 7);
  assert.strictEqual(L.seedFromSearch("?seed=abc"), null);
  assert.strictEqual(L.seedFromSearch("?seed=99999999999"), null);
  assert.strictEqual(L.seedFromSearch(""), null);
  var a = L.pickScenarios(scenarios, 42).map(function (s) { return s.id; });
  assert.deepStrictEqual(a, L.pickScenarios(scenarios, 42).map(function (s) { return s.id; }));
  assert.strictEqual(new Set(a).size, 5);
  assert.strictEqual(L.pickScenarios(scenarios.slice(0, 3), 1).length, 3);
});
check("hotfixes and seconds left are counted across a run", function () {
  var r = L.recordHotfix(L.recordHotfix(L.newRun()));
  assert.strictEqual(r.hotfixes, 2);
  var a = L.clearLevel(r, 1, 50.9, false);
  var b = L.clearLevel(a.run, 1, 62, true);
  assert.strictEqual(b.run.secondsLeft, 112);
  assert.strictEqual(b.run.hotfixes, 2);
  assert.strictEqual(L.loseLevel(b.run).secondsLeft, 112);
  assert.strictEqual(L.recordHotfix(b.run).cleared, 2);
});
check("share line format", function () {
  var run = { level: 5, score: 900, streak: 5, cleared: 5, hotfixes: 0, secondsLeft: 112 };
  assert.strictEqual(L.shareLine(run, 5), "merge-defuser: 5/5 resolved, 1m52s left, 0 hotfixes");
  run.hotfixes = 1; run.secondsLeft = 45;
  assert.strictEqual(L.shareLine(run, 5), "merge-defuser: 5/5 resolved, 45s left, 1 hotfix");
  run.secondsLeft = 61;
  assert.strictEqual(L.shareLine(run, 5, "daily 2027-01-01"), "merge-defuser: 5/5 resolved, 1m01s left, 1 hotfix [daily 2027-01-01]");
  assert.strictEqual(L.shareTime(0), "0s");
});
check("copy: clipboard when it works, selection when it does not", function () {
  var copied = null, selected = 0;
  var good = { clipboard: { writeText: function (t) { copied = t; return Promise.resolve(); } } };
  var bad = { clipboard: { writeText: function () { return Promise.reject(new Error("denied")); } } };
  var none = {};
  var throws = { clipboard: { writeText: function () { throw new Error("sync"); } } };
  function sel() { selected++; }
  return Promise.all([
    L.copyShare(good, "hello", sel), L.copyShare(bad, "hello", sel),
    L.copyShare(none, "hello", sel), L.copyShare(throws, "hello", sel), L.copyShare(undefined, "hello", sel)
  ]).then(function (r) {
    assert.deepStrictEqual(r, ["copied", "selected", "selected", "selected", "selected"]);
    assert.strictEqual(copied, "hello");
    assert.strictEqual(selected, 4);
  });
});
check("best score keeps daily and seeded runs apart", function () {
  var store = {}, fake = {
    getItem: function (k) { return k in store ? store[k] : null; },
    setItem: function (k, v) { store[k] = v; }
  };
  L.saveBest(fake, "normal", 400);
  L.saveBest(fake, "normal", 900, "daily-2027-01-01");
  L.saveBest(fake, "normal", 100, "daily-2027-01-01");
  assert.strictEqual(L.loadBest(fake, "normal"), 400);
  assert.strictEqual(L.loadBest(fake, "normal", "daily-2027-01-01"), 900);
  assert.strictEqual(L.loadBest(fake, "normal", "seed-42"), 0);
});

var V = require("./tools/validate.js");
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function problemsFor(mutate) {
  var list = clone(scenarios);
  mutate(list[0]);
  return V.validate(list).join("\n");
}

check("scenario set: every difficulty band is populated and ids are unique", function () {
  [1, 2, 3].forEach(function (d) {
    assert(scenarios.filter(function (s) { return s.difficulty === d; }).length >= 4, "band " + d);
  });
  assert(scenarios.length >= 28, "scenarios: " + scenarios.length);
  var ids = {};
  scenarios.forEach(function (s) { assert(!ids[s.id], s.id); ids[s.id] = 1; });
});
check("validator: the real scenarios have no problems", function () {
  assert.deepStrictEqual(V.validate(scenarios), []);
});
check("validator: catches zero winning combinations", function () {
  assert(/no winning combination/.test(problemsFor(function (s) {
    s.tests.push({ name: "impossible", pass: [[0, []]] });
  })));
});
check("validator: catches more than one winning combination", function () {
  assert(/winning combinations/.test(problemsFor(function (s) {
    s.tests = [{ name: "anything goes", pass: [[0, ["ours", "theirs", "both", "none"]]] }];
  })));
});
check("validator: catches a missing clue (same commit note, no test names)", function () {
  assert(/no clue/.test(problemsFor(function (s) {
    var h = L.hunksOf(s)[0]; h.theirs.msg = h.ours.msg;
  })));
  assert(/no name/.test(problemsFor(function (s) { s.tests[0].name = " "; })));
});
check("validator: catches missing text and a fake trap", function () {
  assert(/no commit note/.test(problemsFor(function (s) { L.hunksOf(s)[0].ours.msg = ""; })));
  assert(/missing title/.test(problemsFor(function (s) { s.title = ""; })));
  assert(/is the solution/.test(problemsFor(function (s) { s.trap = { hunk: 0, choice: s.solution[0] }; })));
});
check("validator: too few trap scenarios fails the set", function () {
  assert(/trap scenarios/.test(V.validate(scenarios, { minTraps: 99 }).join("\n")));
});

check("contrast: the palette meets 4.5:1 for every text and background pair", function () {
  assert(Math.abs(L.contrastRatio("#000000", "#ffffff") - 21) < 0.01);
  var css = require("fs").readFileSync(__dirname + "/style.css", "utf8");
  var v = {};
  css.replace(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g, function (m, k, c) { v[k] = c; });
  ["bg", "panel", "text", "dim", "amber", "red", "sunk", "raised", "deep", "on-amber"].forEach(function (k) {
    assert(v[k], "style.css lacks --" + k);
  });
  var surfaces = ["bg", "panel", "deep", "raised", "sunk"];
  ["text", "dim", "amber", "red"].forEach(function (f) {
    surfaces.forEach(function (b) {
      var r = L.contrastRatio(v[f], v[b]);
      assert(r >= 4.5, f + " on " + b + " is " + r.toFixed(2));
    });
  });
  // Buttons: dark text on amber, and on red when hovered.
  assert(L.contrastRatio(v["on-amber"], v.amber) >= 4.5);
  assert(L.contrastRatio(v["on-amber"], v.red) >= 4.5);
});

check("README: scenario count, band counts and screenshots match the repo", function () {
  var fs = require("fs"), readme = fs.readFileSync(__dirname + "/README.md", "utf8");
  assert(readme.indexOf("## Scenarios (" + scenarios.length + ")") !== -1, "scenario count in README");
  var bands = [1, 2, 3].map(function (b) { return scenarios.filter(function (s) { return s.difficulty === b; }).length; });
  assert(readme.indexOf("(" + bands.join(", ").replace(/, (\d+)$/, " and $1") + ")") !== -1, "band counts " + bands);
  var traps = scenarios.filter(function (s) { return s.trap; }).length;
  var m = readme.match(/(\d+)\s+of\s+them with a trap/);
  assert(m && +m[1] === traps, "trap count " + traps);
  (readme.match(/media\/[a-z0-9-]+\.png/g) || []).forEach(function (f) {
    var st = fs.statSync(__dirname + "/" + f);
    assert(st.size < 200 * 1024, f + " is " + st.size + " bytes");
  });
});

check("solver: the declared solution clears every scenario in both modes", function () {
  var S = require("./tools/solver.js");
  ["normal", "friday"].forEach(function (mode) {
    scenarios.forEach(function (s, i) {
      var r = S.play(s, i, mode);
      assert(r.cleared, s.id + " not cleared in " + mode + ": " + r.needed.toFixed(1) + "s of " + r.fuse + "s");
      assert(Math.abs(r.needed - L.humanSeconds(s)) < 0.01 || r.needed <= r.fuse);
    });
  });
});

check("sound: known events have tones, unknown ones none, the fuse ticks once per last-ten second", function () {
  var S = require("./sound.js");
  ["choose", "refused", "failed", "win", "lose", "tick"].forEach(function (e) {
    var t = S.tones(e);
    assert(t.length >= 1, e);
    t.forEach(function (x) { assert(x[0] >= 100 && x[0] <= 2000 && x[1] > 0 && x[1] < 1 && x[2] >= 0, e); });
  });
  assert.deepStrictEqual(S.tones("nope"), []);
  S.tones("win")[0][0] = 1; assert.notStrictEqual(S.tones("win")[0][0], 1, "tones() hands out copies");
  assert.strictEqual(S.shouldTick(30, null), null);
  assert.strictEqual(S.shouldTick(10, null), 10);
  assert.strictEqual(S.shouldTick(9.2, 10), null, "same second, no second tick");
  assert.strictEqual(S.shouldTick(8.9, 10), 9);
  assert.strictEqual(S.shouldTick(0, 1), null);
});
check("sound: the script and the mute button are in the page, and M is documented", function () {
  var fs = require("fs"), html = fs.readFileSync(__dirname + "/index.html", "utf8"), readme = fs.readFileSync(__dirname + "/README.md", "utf8");
  assert(/<script src="sound.js"><\/script>/.test(html));
  assert(/id="mute"[^>]*aria-pressed/.test(html));
  assert(/\| `m` \|/.test(readme), "README controls table lists m");
});

Promise.all(pending).then(function () {
  if (failures) { console.log(failures + " failed"); process.exit(1); }
  console.log("all passed");
});
