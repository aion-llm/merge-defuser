(function () {
  "use strict";
  var L = window.MDLogic;
  var SND = window.MDSound;
  var order = L.levelOrder(window.MDScenarios);
  var variant = "", label = "";
  var mode = L.modeFromSearch(window.location.search);
  var run = L.newRun();
  var store = null;
  try { store = window.localStorage; } catch (e) { store = null; }
  var titleEl = document.getElementById("title");
  var scenario = order[0];
  var timer = null, clean = true, phase = "start", lastKey = -1;
  var fuseText = document.getElementById("fuse");
  var fuseBar = document.getElementById("fusebar");
  var fuseFill = document.getElementById("fusefill");
  var clock = document.getElementById("clock");
  var overlay = document.getElementById("overlay");
  var scoreEl = document.getElementById("score");
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var board = document.getElementById("board");
  var testsList = document.getElementById("tests");
  var summary = document.getElementById("summary");
  var verdict = document.getElementById("verdict");
  var rerereBtn = document.getElementById("rerere");
  var blameBtn = document.getElementById("blame");
  var runBtn = document.getElementById("runtests");
  var deployBtn = document.getElementById("deploy");
  var brief = document.getElementById("brief");
  var hunkCount = 0;
  var choices = [];
  var focus = 0;
  var powerups = L.newPowerups(mode);
  var lastRun = null;
  var memory = {};
  var blamed = [];
  function now() { return Date.now(); }

  var ICONS = { ours: "\u2190", theirs: "\u2192", both: "+", none: "\u00d7" };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  var muteBtn = document.getElementById("mute");
  function renderMute() {
    var m = SND.isMuted();
    muteBtn.textContent = "sound: " + (m ? "off" : "on");
    muteBtn.setAttribute("aria-pressed", m ? "true" : "false");
  }
  muteBtn.addEventListener("click", function () { SND.toggle(); renderMute(); muteBtn.blur(); });
  renderMute();
  var lastTickSecond = null;

  function choose(index, choice) {
    if (phase !== "play") return;
    SND.play("choose");
    var hadFocus = document.activeElement && document.activeElement.classList.contains("choice");
    choices = L.applyChoice(choices, index, choice);
    focus = index;
    verdict.textContent = "";
    render();
    if (hadFocus) {
      // render() rebuilt the buttons; keep keyboard users where they were.
      var again = board.querySelectorAll('[data-hunk="' + index + '"] .choice')[L.CHOICES.indexOf(choice)];
      if (again) again.focus();
    }
  }

  function buttons(index) {
    var bar = el("div", "choices");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Resolve conflict " + (index + 1) + " of " + hunkCount);
    L.CHOICES.forEach(function (c, n) {
      var b = el("button", "choice", "");
      b.type = "button";
      b.appendChild(el("span", "icon", ICONS[c]));
      b.appendChild(document.createTextNode(" " + (n + 1) + " " + L.LABELS[c]));
      b.setAttribute("aria-pressed", String(choices[index] === c));
      if (choices[index] === c) b.className += " picked";
      b.addEventListener("click", function () { choose(index, c); });
      bar.appendChild(b);
    });
    return bar;
  }

  function render() {
    brief.textContent = scenario.title + ": " + scenario.brief;
    board.textContent = "";
    var rows = L.rows(scenario, choices, blamed);
    var currentHunk = -2, box = null, lastHunk = -1;
    rows.forEach(function (r) {
      if (r.hunk !== currentHunk) {
        if (box && currentHunk >= 0) box.appendChild(buttons(currentHunk));
        box = r.hunk >= 0 ? el("div", "hunk" + (r.hunk === focus ? " focus" : "")) : board;
        if (r.hunk >= 0) {
          box.setAttribute("data-hunk", r.hunk);
          board.appendChild(box);
        }
        currentHunk = r.hunk;
      }
      var line = el("div", "line " + r.kind);
      var mark = r.kind === "ours" ? "\u2190 " : r.kind === "theirs" ? "\u2192 " :
                 r.kind === "kept" ? "\u2713 " : "";
      line.appendChild(el("span", "gutter", mark));
      line.appendChild(document.createTextNode(r.text));
      if (r.note) line.appendChild(el("span", "note", "   # " + r.note));
      box.appendChild(line);
    });
    if (box && currentHunk >= 0) box.appendChild(buttons(currentHunk));
    renderTests();
  }

  function renderTests() {
    var v = L.testsView(scenario, lastRun, choices);
    testsList.textContent = "";
    v.rows.forEach(function (r) {
      var li = el("li", r.state === "unknown" ? "unknown" : r.state + (v.status === "stale" ? " stale" : ""));
      li.appendChild(el("span", "tag", r.state === "pass" ? "\u2713 PASS" :
        r.state === "fail" ? "\u2717 FAIL" : "? ????"));
      li.appendChild(document.createTextNode(" " + r.name));
      testsList.appendChild(li);
    });
    summary.textContent = v.summary;
    renderPowerups();
  }

  function renderPowerups() {
    runBtn.textContent = "RUN TESTS (t) x" + L.usesLeft(powerups, "tests") + " -" + L.RUN_TESTS_COST + "s";
    rerereBtn.textContent = "RERERE (r) x" + L.usesLeft(powerups, "rerere");
    rerereBtn.disabled = phase !== "play" || !L.usesLeft(powerups, "rerere");
    blameBtn.textContent = mode === "friday" ? "BLAME (b) off on Friday" : "BLAME (b) x" + L.usesLeft(powerups, "blame");
    blameBtn.disabled = phase !== "play" || !L.usesLeft(powerups, "blame");
    runBtn.disabled = phase !== "play" || !L.usesLeft(powerups, "tests");
  }

  function doRunTests() {
    if (phase !== "play" || !L.usesLeft(powerups, "tests")) return;
    powerups = L.spendPowerup(powerups, "tests");
    var res = L.runTests(scenario, choices, timer);
    lastRun = res.run;
    timer = res.timer;
    verdict.className = "verdict";
    verdict.textContent = "Tests run: " + lastRun.passed + " of " + lastRun.total + " passing. -" +
      L.RUN_TESTS_COST + "s on the fuse.";
    renderTests();
    tick();
  }
  function doRerere() {
    if (phase !== "play" || !L.usesLeft(powerups, "rerere")) return;
    var hit = L.rerere(scenario, choices, focus, memory);
    verdict.className = "verdict";
    if (!hit) {
      verdict.textContent = "rerere: no recorded resolution for these conflicts yet (no use spent). Clear levels to teach it.";
      return;
    }
    powerups = L.spendPowerup(powerups, "rerere");
    choices = L.applyChoice(choices, hit.index, hit.choice);
    focus = hit.index;
    render();
    verdict.textContent = "rerere: reused a recorded resolution for conflict " + (hit.index + 1) +
      " (" + L.LABELS[hit.choice] + ").";
  }

  function doBlame() {
    if (phase !== "play") return;
    verdict.className = "verdict";
    if (blamed.indexOf(focus) !== -1) {
      verdict.textContent = "blame: you already know who wrote conflict " + (focus + 1) + " (no use spent).";
      return;
    }
    if (!L.usesLeft(powerups, "blame")) return;
    powerups = L.spendPowerup(powerups, "blame");
    blamed = blamed.concat([focus]);
    var b = L.blame(scenario, focus);
    render();
    verdict.textContent = "blame: ours was " + b.ours + "; theirs was " + b.theirs + ".";
  }
  rerereBtn.addEventListener("click", doRerere);
  blameBtn.addEventListener("click", doBlame);
  runBtn.addEventListener("click", doRunTests);

  function doDeploy() {
    if (phase !== "play") return;
    var d = L.deploy(scenario, choices);
    if (d.status === "win") {
      var left = L.remaining(timer, now());
      var res = L.clearLevel(run, hunkCount, left, clean, mode);
      run = res.run;
      if (store) L.saveBest(store, mode, run.score, variant);
      memory = L.remember(memory, scenario, choices);
      phase = "won";
      SND.play("win");
      showWin(res.gained, left);
    } else if (d.status === "conflicts") {
      SND.play("refused");
      verdict.className = "verdict bad";
      verdict.textContent = "\u2717 REFUSED. " + d.panel.undecided + " conflict marker" +
        (d.panel.undecided === 1 ? "" : "s") + " still in the file.";
    } else {
      clean = false;
      SND.play("failed");
      run = L.recordHotfix(run);
      timer = L.penalize(timer, L.WRONG_DEPLOY_PENALTY);
      verdict.className = "verdict bad";
      verdict.textContent = "\u2717 DEPLOY FAILED. " + (d.panel.total - d.panel.passed) +
        " test" + (d.panel.total - d.panel.passed === 1 ? "" : "s") + " red. Rolling back. -" +
        L.WRONG_DEPLOY_PENALTY + "s on the fuse.";
      tick();
    }
  }
  deployBtn.addEventListener("click", doDeploy);

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter") {
      // Enter on a focused button keeps its own meaning (choose or deploy).
      if (e.target && e.target.tagName === "BUTTON") return;
      e.preventDefault(); doDeploy(); return;
    }
    if (e.key === "m" || e.key === "M") { e.preventDefault(); SND.toggle(); renderMute(); return; }
    if (e.key === "r" || e.key === "R") { e.preventDefault(); doRerere(); return; }
    if (e.key === "b" || e.key === "B") { e.preventDefault(); doBlame(); return; }
    if (e.key === "t" || e.key === "T") { e.preventDefault(); doRunTests(); return; }
    var c = L.choiceForKey(e.key);
    if (c) { e.preventDefault(); choose(focus, c); return; }
    var d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 :
            e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (d) { e.preventDefault(); focus = L.moveFocus(focus, d, hunkCount); render(); }
  });

  // ---- the fuse ----
  function tick() {
    if (phase !== "play" || !timer) return;
    var t = L.tension(timer, now());
    fuseText.textContent = L.formatTime(t.left) +
      (reduced && t.stage === "critical" ? "  !! HURRY" : "");
    fuseFill.style.width = Math.round(t.fraction * 100) + "%";
    fuseBar.className = "fusebar " + t.stage + (reduced ? "" : " motion");
    var key = L.announceKey(t.left);
    if (key !== lastKey) { lastKey = key; clock.textContent = L.announceText(t.left); }
    var ts = SND.shouldTick(t.left, lastTickSecond);
    if (ts !== null) { lastTickSecond = ts; SND.play("tick"); }
    if (t.stage === "out") lose();
  }

  function levelLabel() {
    return "Level " + (run.level + 1) + " of " + order.length;
  }

  function updateScore() {
    scoreEl.textContent = L.modeOf(mode).name + " | " + levelLabel() + " | score " + run.score +
      " | streak " + run.streak + " | best " + (store ? L.loadBest(store, mode, variant) : 0);
  }

  function startLevel() {
    scenario = order[run.level];
    hunkCount = L.hunksOf(scenario).length;
    choices = L.initialChoices(scenario);
    focus = 0;
    powerups = L.newPowerups(mode);
    lastRun = null;
    blamed = [];
    clean = true;
    phase = "play";
    lastKey = -1;
    lastTickSecond = null;
    timer = L.newTimer(L.fuseSeconds(scenario, run.level, mode), now());
    overlay.hidden = true;
    overlay.textContent = "";
    verdict.textContent = "";
    verdict.className = "verdict";
    deployBtn.disabled = false;
    updateScore();
    render();
    tick();
  }

  function panelButton(label, onClick) {
    var b = el("button", "deploy", label);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  function show(title, cls) {
    overlay.textContent = "";
    overlay.hidden = false;
    overlay.className = "overlay " + cls;
    overlay.appendChild(el("h2", null, title));
  }

  function showWin(gained, left) {
    deployBtn.disabled = true;
    renderPowerups();
    updateScore();
    var last = L.runFinished(run, order.length);
    show(last ? "ALL RELEASES SHIPPED" : "\u2713 DEPLOYED. Nobody will ever know.", "win");
    overlay.appendChild(el("p", null, "All " + L.hunksOf(scenario).length + " conflicts resolved with " +
      L.formatTime(left) + " left on the fuse."));
    overlay.appendChild(el("p", null, "+" + gained + " points | total " + run.score +
      " | streak " + run.streak + (clean ? "" : " (a failed deploy broke the streak)")));
    if (last) addShare();
    overlay.appendChild(last ? panelButton("PLAY AGAIN", showStart)
                             : panelButton("NEXT LEVEL", startLevel));
    overlay.lastChild.focus();
  }

  // The share line in a selectable box, with a copy button.
  function addShare() {
    var line = L.shareLine(run, order.length, label);
    var box = el("input", "share");
    box.type = "text";
    box.readOnly = true;
    box.value = line;
    box.setAttribute("aria-label", "Share line");
    var status = el("p", "dim", "");
    status.setAttribute("role", "status");
    var btn = panelButton("COPY SHARE LINE", function () {
      L.copyShare(navigator, line, function () { box.focus(); box.select(); }).then(function (how) {
        status.textContent = how === "copied" ? "Copied." : "Selected. Press Ctrl+C (or Cmd+C) to copy.";
      });
    });
    overlay.appendChild(box);
    overlay.appendChild(btn);
    overlay.appendChild(status);
  }

  function lose() {
    phase = "lost";
    SND.play("lose");
    deployBtn.disabled = true;
    run = L.loseLevel(run);
    renderPowerups();
    updateScore();
    fuseText.textContent = "00:00";
    fuseFill.style.width = "0%";
    fuseBar.className = "fusebar out";
    show("THE RELEASE WENT OUT BROKEN", "lose");
    overlay.appendChild(el("p", null, "The fuse ran out with conflicts in production. Failing tests:"));
    var ul = el("ul", "failed");
    var names = L.failingTests(scenario, choices);
    names.forEach(function (n) {
      var li = el("li", "fail");
      li.appendChild(el("span", "tag", "\u2717 FAIL"));
      li.appendChild(document.createTextNode(" " + n));
      ul.appendChild(li);
    });
    overlay.appendChild(ul);
    overlay.appendChild(el("p", null, "Streak reset. Score kept: " + run.score + "."));
    overlay.appendChild(panelButton("RETRY LEVEL", startLevel));
    overlay.lastChild.focus();
  }

  // ---- start screen: pick a mode (?mode=friday skips it) ----
  // opts: { seed, label } picks five scenarios from a seed; none plays them all.
  function begin(id, opts) {
    mode = id;
    if (opts && opts.seed !== undefined) {
      order = L.pickScenarios(window.MDScenarios, opts.seed);
      variant = opts.variant; label = opts.label;
    } else {
      order = L.levelOrder(window.MDScenarios);
      variant = ""; label = "";
    }
    run = L.newRun();
    memory = {};
    titleEl.textContent = L.modeTitle(mode) + (label ? " (" + label + ")" : "");
    document.title = "merge-defuser (" + L.modeOf(mode).name + ")";
    startLevel();
  }

  function dailyOpts(date) {
    return { seed: L.seedForDate(date), variant: "daily-" + date, label: "daily " + date };
  }

  function showStart() {
    phase = "start";
    timer = null;
    titleEl.textContent = "merge-defuser";
    document.title = "merge-defuser";
    fuseText.textContent = "--:--";
    fuseFill.style.width = "100%";
    fuseBar.className = "fusebar amber";
    show("Choose a mode", "start");
    ["normal", "friday"].forEach(function (id) {
      var m = L.modeOf(id);
      var b = panelButton(m.name.toUpperCase() + " (" + (id === "normal" ? "1" : "2") + ")", function () { begin(id); });
      overlay.appendChild(b);
      overlay.appendChild(el("p", "dim", m.blurb + " Best: " + (store ? L.loadBest(store, id) : 0) + "."));
    });
    var date = L.utcDateString(new Date());
    var daily = panelButton("DAILY (3)", function () { begin("normal", dailyOpts(date)); });
    overlay.appendChild(daily);
    overlay.appendChild(el("p", "dim", "Five scenarios, the same for everyone on " + date + " (UTC). Best today: " +
      (store ? L.loadBest(store, "normal", "daily-" + date) : 0) + "."));
    overlay.querySelector("button").focus();
    renderPowerups();
  }

  document.addEventListener("keydown", function (e) {
    if (phase !== "start" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "1") begin("normal");
    else if (e.key === "2") begin("friday");
    else if (e.key === "3") begin("normal", dailyOpts(L.utcDateString(new Date())));
  });

  setInterval(tick, 250);
  var urlSeed = L.seedFromSearch(window.location.search);
  if (urlSeed !== null) begin(mode, { seed: urlSeed, variant: "seed-" + urlSeed, label: "seed " + urlSeed });
  else if (/[?&]mode=/.test(window.location.search)) begin(mode);
  else showStart();
})();
