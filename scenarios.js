/*
 * Scenario format (display text only; the browser never evaluates any of it).
 *
 * {
 *   id, title, difficulty (1-3), brief,
 *   segments: [
 *     { type: "text", lines: [...] },
 *     { type: "hunk",
 *       ours:   { msg, who, lines: [...] },
 *       theirs: { msg, who, lines: [...] } }
 *   ],
 *   tests: [ { name, pass: [[hunkIndex, [allowed choices]], ...] } ],
 *   solution: [choice per hunk]
 * }
 *
 * A test passes when every listed hunk has an allowed choice. Choices are
 * "ours", "theirs", "both" and "none". `who` is the blame note. Each scenario
 * must have exactly one combination that passes all of its tests.
 */
(function (root) {
  "use strict";

  var T = function (lines) { return { type: "text", lines: lines }; };
  var H = function (ours, theirs) {
    return { type: "hunk", ours: ours, theirs: theirs };
  };
  var S = function (msg, who, lines) { return { msg: msg, who: who, lines: lines }; };

  var scenarios = [
    {
      id: "round-half-up", title: "Pennies", difficulty: 1,
      brief: "The cart total drifts by a cent. Finance has noticed.",
      segments: [
        T(["function total(cart) {", "  const sum = addUp(cart.prices);"]),
        H(S("fix: round half up", "written after a long lunch",
              ["  return Math.round(sum * 100) / 100;"]),
          S("perf: skip rounding", "written at 2am",
              ["  return sum;"])),
        T(["}"])
      ],
      tests: [
        { name: "rounds 19.995 to 20.00", pass: [[0, ["ours"]]] },
        { name: "returns a number", pass: [[0, ["ours", "theirs"]]] }
      ],
      solution: ["ours"]
    },
    {
      id: "keeps-the-name", title: "Hello, Shouting", difficulty: 1,
      brief: "Two people greeted the user. Only one kept their name.",
      segments: [
        T(["function greet(user) {"]),
        H(S("feat: friendlier hello", "the new hire",
              ["  const hello = \"Hey, \" + user.name + \"!\";"]),
          S("fix: stop shouting", "the night shift",
              ["  const hello = \"HEY \" + user.name.toUpperCase();"])),
        T(["  return hello;", "}"])
      ],
      tests: [
        { name: "keeps the user's name intact", pass: [[0, ["ours"]]] },
        { name: "defines hello exactly once", pass: [[0, ["ours", "theirs"]]] },
        { name: "still returns something", pass: [[0, ["ours", "theirs", "both"]]] }
      ],
      solution: ["ours"]
    },
    {
      id: "double-charge", title: "Charge Once", difficulty: 1,
      brief: "Checkout has two opinions about money and two about logging.",
      segments: [
        T(["function checkout(order) {"]),
        H(S("fix: charge once", "written after standup",
              ["  const receipt = charge(order);"]),
          S("fix: retry on failure", "written at 2am",
              ["  const receipt = retry(() => charge(order));"])),
        T(["  send(receipt);"]),
        H(S("chore: log it", "the intern",
              ["  log(\"checked out\", order.id);"]),
          S("chore: log it (again)", "the intern, later",
              ["  log(\"checked out\", order);"])),
        T(["}"])
      ],
      tests: [
        { name: "does not double-charge", pass: [[0, ["ours"]]] },
        { name: "does not log the whole order", pass: [[1, ["ours", "none"]]] },
        { name: "logs the order id", pass: [[1, ["ours", "both"]]] }
      ],
      solution: ["ours", "ours"]
    },
    {
      id: "missing-tax", title: "Tax Day", difficulty: 2,
      brief: "Someone removed the constant. Someone else started using it.",
      segments: [
        H(S("refactor: remove unused constant", "a tidy person",
              []),
          S("chore: keep the constant", "a cautious person",
              ["const TAX = 0.2;"])),
        T(["function price(x) {"]),
        H(S("fix: keep prices net", "written on a Friday",
              ["  return x;"]),
          S("fix: add tax", "written on a Thursday",
              ["  return x * (1 + TAX);"])),
        T(["}"])
      ],
      tests: [
        { name: "adds tax to the price", pass: [[1, ["theirs"]]] },
        { name: "TAX is defined", pass: [[0, ["theirs", "both"]]] },
        { name: "TAX is defined only once", pass: [[0, ["theirs"]]] }
      ],
      solution: ["theirs", "theirs"]
    },
    {
      id: "both-exports", title: "Export Everything", difficulty: 2,
      brief: "Two people added an exporter. Management wants both.",
      segments: [
        T(["// Exporter v2"]),
        H(S("feat: add csv export", "written at 2am",
              ["import { toCsv } from \"./csv\";"]),
          S("feat: add pdf export", "written at 3am",
              ["import { toPdf } from \"./pdf\";"])),
        T(["export function exportAll(rows) {", "  return [toCsv(rows), toPdf(rows)];", "}", ""]),
        H(S("chore: header says v1", "someone who did not read the file",
              ["// TODO: rename to v2"]),
          S("chore: header says v2", "someone who did",
              ["// exporter is done"]))
      ],
      tests: [
        { name: "can export csv", pass: [[0, ["ours", "both"]]] },
        { name: "can export pdf", pass: [[0, ["theirs", "both"]]] },
        { name: "leaves no stale TODO behind", pass: [[1, ["theirs", "none"]]] },
        { name: "keeps a note that the exporter is done", pass: [[1, ["theirs", "both"]]] }
      ],
      solution: ["both", "theirs"]
    },
    {
      id: "rate-limit", title: "Please Wait", difficulty: 2,
      brief: "The API said slow down. One branch heard, one did not.",
      segments: [
        T(["function fetchAll(ids) {"]),
        H(S("fix: cap the batch at 50", "written after an outage",
              ["  const batch = ids.slice(0, 50);"]),
          S("perf: no cap, we are fast", "written before the outage",
              ["  const batch = ids;"])),
        H(S("fix: wait between calls", "the on-call",
              ["  const pause = 200;"]),
          S("fix: sleep 0 (it works on my machine)", "unknown",
              ["  const pause = 0;"])),
        H(S("chore: debug print", "forgotten",
              ["  console.log(batch);"]),
          S("chore: print only the count", "remembered",
              ["  console.debug(batch.length);"])),
        T(["  return batch.map((id) => get(id, pause));", "}"])
      ],
      tests: [
        { name: "never sends more than 50 ids", pass: [[0, ["ours"]]] },
        { name: "waits between calls", pass: [[1, ["ours"]]] },
        { name: "does not print the ids", pass: [[2, ["theirs", "none"]]] },
        { name: "still says how many it fetched", pass: [[2, ["theirs", "both"]]] }
      ],
      solution: ["ours", "ours", "theirs"]
    },
    {
      id: "final-final", title: "fix: final (3)", difficulty: 2,
      brief: "The config file has been fixed for the last time. Several times.",
      segments: [
        T(["const config = {"]),
        H(S("fix: use UTC everywhere", "written sober",
              ["  timezone: \"UTC\","]),
          S("fix: final", "written at 2am",
              ["  timezone: \"local\","])),
        H(S("fix: final (2)", "the same person",
              ["  retries: 3,"]),
          S("fix: final (3)", "the same person, later",
              ["  retries: 30,"])),
        H(S("revert \"revert\"", "a weary reviewer",
              ["  debug: true,"]),
          S("revert \"revert \\\"revert\\\"\"", "a wearier reviewer",
              ["  debug: false,"])),
        T(["};"])
      ],
      tests: [
        { name: "stores dates in UTC", pass: [[0, ["ours"]]] },
        { name: "gives up after a few retries, not thirty", pass: [[1, ["ours"]]] },
        { name: "ships with debug off", pass: [[2, ["theirs"]]] },
        { name: "defines each key once", pass: [[0, ["ours", "theirs"]], [1, ["ours", "theirs"]], [2, ["ours", "theirs"]]] }
      ],
      solution: ["ours", "ours", "theirs"]
    },
    {
      id: "cart-summary", title: "The Summary", difficulty: 3,
      brief: "Count, total, a guard and a template. Read the test names.",
      segments: [
        T(["function cartSummary(cart) {"]),
        H(S("feat: count items", "written after standup",
              ["  const count = cart.items.length;"]),
          S("feat: sum the prices", "written before standup",
              ["  const total = sum(cart.items);"])),
        H(S("fix: guard the empty cart", "the on-call",
              ["  if (!cart.items.length) return \"empty\";"]),
          S("fix: guard it differently", "a wary colleague",
              ["  if (cart.items.length === 0) return null;"])),
        H(S("style: template string", "a modernizer",
              ["  return `${count} items, ${total}`;"]),
          S("style: plain concatenation", "a traditionalist",
              ["  return count + \" items, \" + total;"])),
        T(["}"])
      ],
      tests: [
        { name: "reports the item count", pass: [[0, ["ours", "both"]]] },
        { name: "reports the total", pass: [[0, ["theirs", "both"]]] },
        { name: "an empty cart says \"empty\"", pass: [[1, ["ours"]]] },
        { name: "builds the line with a template string", pass: [[2, ["ours"]]] }
      ],
      solution: ["both", "ours", "ours"]
    },
    {
      id: "slug-twins", title: "Twin Slugs", difficulty: 2, trap: { hunk: 0, choice: "both" },
      brief: "Two people wrote slugify. Management wants both. The compiler does not.",
      segments: [
        H(S("feat: add slugify", "written at 2am",
              ["function slugify(s) { return s.toLowerCase(); }"]),
          S("feat: add slugify (with dashes)", "the person who reads the ticket",
              ["function slugify(s) { return s.trim().toLowerCase().replace(/ /g, \"-\"); }"])),
        T(["function postUrl(title) {"]),
        H(S("fix: use the slug in urls", "the intern, proudly",
              ["  return \"/posts/\" + slugify(title);"]),
          S("fix: urls are just titles", "the intern, yesterday",
              ["  return \"/posts/\" + title;"])),
        T(["}"]),
        H(S("chore: export slugify", "an exporter",
              ["export { slugify };"]),
          S("chore: export titleCase", "a different exporter",
              ["export { titleCase };"]))
      ],
      tests: [
        { name: "turns spaces into dashes", pass: [[0, ["theirs"]]] },
        { name: "slugify is defined exactly once", pass: [[0, ["ours", "theirs"]]] },
        { name: "post urls contain the slug", pass: [[1, ["ours"]]] },
        { name: "exports slugify", pass: [[2, ["ours", "both"]]] },
        { name: "exports titleCase", pass: [[2, ["theirs", "both"]]] }
      ],
      solution: ["theirs", "ours", "both"]
    },
    {
      id: "dead-code-walking", title: "Dead Code Walking", difficulty: 2, trap: { hunk: 0, choice: "ours" },
      brief: "One branch deleted the helper as dead code. The other branch calls it.",
      segments: [
        H(S("refactor: delete dead helper", "a tidy person",
              []),
          S("chore: keep the helper", "a cautious person",
              ["function roundUp(n) { return Math.ceil(n); }"])),
        T(["function pageCount(total, size) {"]),
        H(S("fix: a page is a whole number", "a librarian",
              ["  return roundUp(total / size);"]),
          S("perf: fractional pages are fine", "a physicist",
              ["  return total / size;"])),
        T(["}"])
      ],
      tests: [
        { name: "page count is a whole number", pass: [[1, ["ours"]]] },
        { name: "roundUp exists wherever it is called", pass: [[0, ["theirs", "both"]]] },
        { name: "roundUp is defined only once", pass: [[0, ["theirs"]]] }
      ],
      solution: ["theirs", "ours"]
    },
    {
      id: "almost-right", title: "Almost Right", difficulty: 3, trap: { hunk: 0, choice: "theirs" },
      brief: "Each half looks correct. Together they are one off. Which ones go together?",
      segments: [
        T(["function printAll(batch) {"]),
        H(S("fix: last is length minus one", "written after standup",
              ["  const last = batch.length - 1;"]),
          S("fix: last is the length", "written before standup",
              ["  const last = batch.length;"])),
        H(S("fix: include the last one", "a careful reviewer",
              ["  for (let i = 0; i <= last; i++) {"]),
          S("fix: stop before the end", "a nervous reviewer",
              ["  for (let i = 0; i < last; i++) {"])),
        T(["    visit(batch[i]);", "  }"]),
        H(S("debug: print it all", "forgotten",
              ["  console.log(batch);"]),
          S("debug: print only the count", "remembered",
              ["  console.debug(batch.length);"])),
        T(["}"])
      ],
      tests: [
        { name: "visits the last item exactly once", pass: [[0, ["ours"]], [1, ["ours"]]] },
        { name: "never reads past the end", pass: [[0, ["ours"]], [1, ["ours", "theirs"]]] },
        { name: "does not print the ids", pass: [[2, ["theirs", "none"]]] },
        { name: "still says how many it fetched", pass: [[2, ["theirs", "both"]]] }
      ],
      solution: ["ours", "ours", "theirs"]
    },
    {
      id: "import-twins", title: "Import Twins", difficulty: 1, trap: { hunk: 0, choice: "both" },
      brief: "Both branches imported log. Rebasing made them look identical. They are not.",
      segments: [
        T(["// release.js"]),
        H(S("chore: import log", "written at 2am",
              ["import { log } from \"./log\";"]),
          S("chore: import log and warn", "written at 3am",
              ["import { log, warn } from \"./log\";"])),
        H(S("release: we are on v2", "the release manager",
              ["const VERSION = 2;"]),
          S("release: we are on v3", "the release manager, later",
              ["const VERSION = 3;"])),
        T(["export { VERSION };"])
      ],
      tests: [
        { name: "log is imported only once", pass: [[0, ["ours", "theirs"]]] },
        { name: "warn can be called", pass: [[0, ["theirs"]]] },
        { name: "release notes say v3", pass: [[1, ["theirs"]]] }
      ],
      solution: ["theirs", "theirs"]
    }
  ];

  if (typeof module !== "undefined" && module.exports) module.exports = scenarios;
  else root.MDScenarios = scenarios;
})(typeof window !== "undefined" ? window : this);
