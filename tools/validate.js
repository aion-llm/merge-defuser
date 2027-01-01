"use strict";
// Checks every scenario in scenarios.js. Run: node tools/validate.js
// Exit code 1 and one line per problem when anything is wrong.
// No eval: tests are declarative rules, checked by logic.js.
var L = require("../logic.js");

var MIN_TRAPS = 8;

function nonEmpty(s) { return typeof s === "string" && s.trim().length > 0; }

// Returns a list of problem strings for a list of scenarios.
function validate(scenarios, options) {
  var minTraps = options && options.minTraps !== undefined ? options.minTraps : MIN_TRAPS;
  var problems = [];
  var ids = {};
  var traps = 0;
  scenarios.forEach(function (s, n) {
    var id = (s && s.id) || "scenario #" + n;
    function bad(msg) { problems.push(id + ": " + msg); }
    if (!nonEmpty(s.id)) bad("missing id");
    if (ids[s.id]) bad("duplicate id");
    ids[s.id] = 1;
    if (!nonEmpty(s.title)) bad("missing title");
    if (!nonEmpty(s.brief)) bad("missing brief");
    if (!(s.difficulty >= 1 && s.difficulty <= 3)) bad("difficulty must be 1, 2 or 3");
    if (!Array.isArray(s.segments) || !Array.isArray(s.tests) || !Array.isArray(s.solution)) {
      bad("needs segments, tests and solution"); return;
    }
    var hunks = L.hunksOf(s);
    if (hunks.length === 0) bad("has no conflict hunk");
    // Text: every side has a commit note, a blame line and a lines array.
    hunks.forEach(function (h, i) {
      ["ours", "theirs"].forEach(function (side) {
        var x = h[side] || {};
        if (!nonEmpty(x.msg)) bad("hunk " + i + " " + side + " has no commit note");
        if (!nonEmpty(x.who)) bad("hunk " + i + " " + side + " has no blame line");
        if (!Array.isArray(x.lines)) bad("hunk " + i + " " + side + " has no lines array (empty is fine for a deletion)");
      });
      // Clue: the two commit notes must differ, or there is nothing to read.
      if (h.ours && h.theirs && h.ours.msg === h.theirs.msg) bad("hunk " + i + " has identical commit notes on both sides (no clue)");
    });
    if (s.tests.length === 0) bad("has no tests (no clue)");
    s.tests.forEach(function (t, i) {
      if (!nonEmpty(t.name)) bad("test " + i + " has no name (no clue)");
      if (!Array.isArray(t.pass) || t.pass.length === 0) bad("test " + i + " has no rules");
    });
    // Every hunk must be mentioned by some test, otherwise it cannot be judged.
    hunks.forEach(function (h, i) {
      var seen = s.tests.some(function (t) {
        return (t.pass || []).some(function (r) { return r[0] === i; });
      });
      if (!seen) bad("hunk " + i + " is not covered by any test (no clue)");
    });
    // Exactly one winning combination over all 4^n choices.
    if (hunks.length > 0 && hunks.length <= 8) {
      var wins = L.winningCombos(s);
      if (wins.length === 0) bad("no winning combination");
      else if (wins.length > 1) bad(wins.length + " winning combinations (need exactly 1): " + JSON.stringify(wins));
      else if (JSON.stringify(wins[0]) !== JSON.stringify(s.solution)) {
        bad("declared solution " + JSON.stringify(s.solution) + " is not the winner " + JSON.stringify(wins[0]));
      }
    }
    // Trap: when declared, the tempting choice must really lose.
    if (s.trap) {
      traps++;
      var t = s.trap;
      if (!(t.hunk >= 0 && t.hunk < hunks.length) || L.CHOICES.indexOf(t.choice) === -1) bad("trap points at a missing hunk or choice");
      else if (s.solution[t.hunk] === t.choice) bad("trap choice is the solution, so it is no trap");
      else {
        var c = s.solution.slice(); c[t.hunk] = t.choice;
        if (L.allPass(s, c)) bad("trap choice still passes every test");
      }
    }
  });
  if (traps < minTraps) problems.push("set: only " + traps + " trap scenarios, need at least " + minTraps);
  return problems;
}

if (require.main === module) {
  var scenarios = require("../scenarios.js");
  var problems = validate(scenarios);
  if (problems.length) {
    console.log("validate: " + problems.length + " problem" + (problems.length === 1 ? "" : "s") + ":");
    problems.forEach(function (p) { console.log("  - " + p); });
    process.exit(1);
  }
  console.log("validate: " + scenarios.length + " scenarios ok (one solution each, clues and text present)");
}
module.exports = { validate: validate, MIN_TRAPS: MIN_TRAPS };
