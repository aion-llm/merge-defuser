(function () {
  "use strict";
  var L = window.MDLogic;
  var scenario = window.MDScenarios.filter(function (s) { return s.id === "rate-limit"; })[0];
  var board = document.getElementById("board");
  var testsList = document.getElementById("tests");
  var summary = document.getElementById("summary");
  var verdict = document.getElementById("verdict");
  var deployBtn = document.getElementById("deploy");
  var won = false;
  var brief = document.getElementById("brief");
  var hunkCount = L.hunksOf(scenario).length;
  var choices = L.initialChoices(scenario);
  var focus = 0;

  var ICONS = { ours: "\u2190", theirs: "\u2192", both: "+", none: "\u00d7" };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function choose(index, choice) {
    if (won) return;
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
    var rows = L.rows(scenario, choices);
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
    var p = L.panel(scenario, choices);
    testsList.textContent = "";
    p.results.forEach(function (r) {
      var li = el("li", r.ok ? "pass" : "fail");
      li.appendChild(el("span", "tag", r.ok ? "\u2713 PASS" : "\u2717 FAIL"));
      li.appendChild(document.createTextNode(" " + r.name));
      testsList.appendChild(li);
    });
    summary.textContent = p.passed + " of " + p.total + " tests passing" +
      (p.undecided ? ", " + p.undecided + " conflict" + (p.undecided === 1 ? "" : "s") + " unresolved" : "");
  }

  function doDeploy() {
    if (won) return;
    var d = L.deploy(scenario, choices);
    if (d.status === "win") {
      won = true;
      verdict.className = "verdict win";
      verdict.textContent = "\u2713 DEPLOYED. All " + d.panel.total + " tests green. Nobody will ever know.";
      deployBtn.disabled = true;
    } else if (d.status === "conflicts") {
      verdict.className = "verdict bad";
      verdict.textContent = "\u2717 REFUSED. " + d.panel.undecided + " conflict marker" +
        (d.panel.undecided === 1 ? "" : "s") + " still in the file.";
    } else {
      verdict.className = "verdict bad";
      verdict.textContent = "\u2717 DEPLOY FAILED. " + (d.panel.total - d.panel.passed) +
        " test" + (d.panel.total - d.panel.passed === 1 ? "" : "s") + " red. Rolling back.";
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
    var c = L.choiceForKey(e.key);
    if (c) { e.preventDefault(); choose(focus, c); return; }
    var d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 :
            e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (d) { e.preventDefault(); focus = L.moveFocus(focus, d, hunkCount); render(); }
  });

  render();
})();
