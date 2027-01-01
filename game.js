(function () {
  "use strict";
  var screen = document.getElementById("screen");
  var lines = [
    ["dim", "$ git merge origin/friday-hotfix"],
    ["warn", "Auto-merging release/everything.js"],
    ["bad", "CONFLICT (content): Merge conflict in release/everything.js"],
    ["bad", "Automatic merge failed; fix conflicts and then commit the result."],
    ["dim", ""],
    ["warn", "The deploy window closes in forty seconds. Nobody is reading this."],
    ["dim", ""]
  ];
  lines.forEach(function (l) {
    var row = document.createElement("div");
    row.className = l[0];
    row.textContent = l[1];
    screen.appendChild(row);
  });
  var prompt = document.createElement("div");
  prompt.innerHTML = '<span class="dim">$ </span><span class="cursor">_</span>';
  screen.appendChild(prompt);
})();
