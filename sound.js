/* Tiny synthesized sounds for merge-defuser. No audio files. Works in browsers (window.MDSound)
   and Node (tones() is pure, so the tests can check it). Mute is stored in localStorage. */
(function (root) {
  "use strict";
  var KEY = "merge-defuser.muted";

  // Each event is a list of [frequency Hz, length s, start offset s, wave].
  var EVENTS = {
    choose: [[520, 0.05, 0, "square"]],
    refused: [[220, 0.12, 0, "square"], [220, 0.12, 0.16, "square"]],
    failed: [[200, 0.25, 0, "sawtooth"], [140, 0.35, 0.22, "sawtooth"]],
    win: [[523, 0.09, 0, "square"], [659, 0.09, 0.09, "square"], [784, 0.16, 0.18, "square"]],
    lose: [[330, 0.2, 0, "sawtooth"], [247, 0.2, 0.2, "sawtooth"], [165, 0.5, 0.4, "sawtooth"]],
    tick: [[880, 0.04, 0, "square"]]
  };

  function tones(event) { return EVENTS[event] ? EVENTS[event].map(function (t) { return t.slice(); }) : []; }

  // Whole seconds left at which the fuse ticks: the last ten.
  function shouldTick(secondsLeft, lastTicked) {
    var s = Math.ceil(secondsLeft);
    return s >= 1 && s <= 10 && s !== lastTicked ? s : null;
  }

  var ctx = null, muted = false;
  if (root.document) { try { muted = root.localStorage.getItem(KEY) === "1"; } catch (e) { muted = false; } }

  function play(event) {
    if (muted || !root.document) return;
    try {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      ctx = ctx || new AC();
      tones(event).forEach(function (t) {
        var t0 = ctx.currentTime + t[2], o = ctx.createOscillator(), g = ctx.createGain();
        o.type = t[3]; o.frequency.value = t[0];
        g.gain.setValueAtTime(0.05, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + t[1]);
        o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + t[1]);
      });
    } catch (e) { /* no audio: fine */ }
  }
  function isMuted() { return muted; }
  function toggle() {
    muted = !muted;
    try { root.localStorage.setItem(KEY, muted ? "1" : "0"); } catch (e) { /* ignore */ }
    if (!muted) play("choose");
    return muted;
  }

  var api = { KEY: KEY, tones: tones, shouldTick: shouldTick, play: play, isMuted: isMuted, toggle: toggle };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MDSound = api;
})(typeof window !== "undefined" ? window : globalThis);
