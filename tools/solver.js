"use strict";
// Plays every scenario with the declared solution and a human-like delay model
// (logic.js humanSeconds: reads each hunk for a few seconds, runs the tests
// once), on the real timer, then prints time needed vs fuse length.
// Run: node tools/solver.js   (exit 1 if a scenario cannot be cleared in time)
var L = require("../logic.js");
var scenarios = require("../scenarios.js");

function pad(s, n) { s = String(s); while (s.length < n) s += " "; return s; }

// Plays one scenario; returns { needed, fuse, cleared }. Time is simulated:
// `clock` advances by the delay model, and the game's own timer decides.
function play(s, levelIndex, mode) {
  var fuse = L.fuseSeconds(s, levelIndex, mode);
  var clock = 0;
  var timer = L.newTimer(fuse, 0);
  var choices = L.initialChoices(s);
  var hunks = L.hunksOf(s);
  var H = L.HUMAN;
  clock += H.glance * 1000;
  hunks.forEach(function (h, i) {
    var read = H.hunkBase + H.perLine * (h.ours.lines.length + h.theirs.lines.length) +
      (s.trap && s.trap.hunk === i ? H.trapExtra : 0);
    clock += (read + H.act) * 1000;
    choices = L.applyChoice(choices, i, s.solution[i]);
  });
  timer = L.runTests(s, choices, timer).timer;   // one run, costs fuse time
  clock += H.readTests * 1000;
  clock += H.deploy * 1000;
  var left = L.remaining(timer, clock);
  var won = L.deploy(s, choices).status === "win" && left > 0;
  return { needed: fuse - left, fuse: fuse, cleared: won };
}

function table(mode) {
  var rows = scenarios.map(function (s, i) {
    var r = play(s, i, mode);
    return { id: s.id, hunks: L.hunksOf(s).length, band: s.difficulty, needed: r.needed, fuse: r.fuse, cleared: r.cleared };
  });
  console.log("\n" + L.modeOf(mode).name + " mode (scenarios in play order, one run per scenario)");
  console.log(pad("scenario", 26) + pad("hunks", 6) + pad("band", 5) + pad("need", 7) + pad("fuse", 6) + "spare");
  var sum = { needed: 0, fuse: 0 }, bad = 0, min = 1, max = -1;
  rows.forEach(function (r) {
    var spare = 1 - r.needed / r.fuse;
    min = Math.min(min, spare); max = Math.max(max, spare);
    sum.needed += r.needed; sum.fuse += r.fuse;
    if (!r.cleared) bad++;
    console.log(pad(r.id, 26) + pad(r.hunks, 6) + pad(r.band, 5) + pad(r.needed.toFixed(1) + "s", 7) +
      pad(r.fuse + "s", 6) + (spare * 100).toFixed(1) + "%" + (r.cleared ? "" : "  NOT CLEARED"));
  });
  [1, 2, 3].forEach(function (b) {
    var of = rows.filter(function (r) { return r.band === b; });
    if (!of.length) return;
    var n = 0, f = 0; of.forEach(function (r) { n += r.needed; f += r.fuse; });
    console.log("band " + b + ": " + of.length + " scenarios, need " + n.toFixed(0) + "s of " + f + "s, spare " + ((1 - n / f) * 100).toFixed(1) + "%");
  });
  console.log("mode total: need " + sum.needed.toFixed(0) + "s of " + sum.fuse + "s, spare " +
    ((1 - sum.needed / sum.fuse) * 100).toFixed(1) + "% (range " + (min * 100).toFixed(1) + "% to " + (max * 100).toFixed(1) + "%)");
  return { bad: bad, min: min, max: max };
}

if (require.main === module) {
  var n = table("normal"), f = table("friday");
  process.exit(n.bad || n.min < 0.10 || n.max > 0.25 || f.min < 0 || f.max > 0.14 ? 1 : 0);
}
module.exports = { play: play };
