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
    },
    {
      id: "double-lock", title: "Lock, Lock, Who's There", difficulty: 2, trap: { hunk: 0, choice: "both" },
      brief: "Both branches took the lock. Taking it twice is how you meet the deadlock.",
      segments: [
        T(["function update(mutex) {"]),
        H(S("fix: take the lock with a timeout", "written after an outage",
              ["  lock(mutex, 100);"]),
          S("fix: take the lock", "written before the outage",
              ["  lock(mutex);"])),
        T(["  write();"]),
        H(S("fix: always release", "the on-call",
              ["  unlock(mutex);"]),
          S("chore: release later", "an optimist",
              ["  // TODO unlock"])),
        H(S("chore: log the lock", "the intern",
              ["  log(\"locked\");"]),
          S("chore: log the unlock", "the intern, later",
              ["  log(\"unlocked\");"])),
        T(["}"])
      ],
      tests: [
        { name: "locks exactly once", pass: [[0, ["ours", "theirs"]]] },
        { name: "gives up after 100 ms instead of waiting forever", pass: [[0, ["ours"]]] },
        { name: "the lock is always released", pass: [[1, ["ours"]]] },
        { name: "logs the lock", pass: [[2, ["ours", "both"]]] },
        { name: "logs the unlock", pass: [[2, ["theirs", "both"]]] }
      ],
      solution: ["ours", "ours", "both"]
    },
    {
      id: "half-a-migration", title: "Half a Migration", difficulty: 2, trap: { hunk: 0, choice: "ours" },
      brief: "The column was renamed in one branch and its reader in the other. Check the notes.",
      segments: [
        T(["function nameOf(id) {"]),
        H(S("chore: keep the old column name", "no migration yet",
              ["  const row = db(\"SELECT user_name FROM users\", id);"]),
          S("refactor: rename the column (migration 12)", "the migration ran on Tuesday",
              ["  const row = db(\"SELECT username FROM users\", id);"])),
        H(S("chore: keep reading user_name", "no migration yet",
              ["  return row.user_name;"]),
          S("refactor: read username", "the migration ran on Tuesday",
              ["  return row.username;"])),
        T(["}"]),
        H(S("chore: drop the backup table", "a tidy person",
              ["DROP TABLE users_backup;"]),
          S("chore: keep the backup until Monday", "a survivor",
              ["-- keep users_backup until Monday"]))
      ],
      tests: [
        { name: "the query asks for the column that exists after migration 12", pass: [[0, ["theirs"]]] },
        { name: "the reader reads the field the query returns", pass: [[1, ["theirs"]]] },
        { name: "never drops the only backup", pass: [[2, ["theirs", "none"]]] },
        { name: "leaves a reminder about the backup", pass: [[2, ["theirs", "both"]]] }
      ],
      solution: ["theirs", "theirs", "theirs"]
    },
    {
      id: "loved-import", title: "Unused (Used)", difficulty: 2, trap: { hunk: 0, choice: "ours" },
      brief: "An import was deleted as unused. A second branch started using it. Debug prints are in the way.",
      segments: [
        H(S("chore: drop unused import", "a linter",
              []),
          S("chore: keep the time import", "a human",
              ["import { sleep } from \"./time\";"])),
        T(["async function poll() {"]),
        H(S("fix: wait between polls", "written after an outage",
              ["  await sleep(200);"]),
          S("perf: no waiting, we are optimists", "written before the outage",
              ["  // no waiting"])),
        H(S("debug: here 1", "forgotten",
              ["  console.log(\"here 1\");"]),
          S("debug: here 2", "forgotten, twice",
              ["  console.log(\"here 2\");"])),
        T(["  return fetchOnce();", "}"])
      ],
      tests: [
        { name: "waits between polls", pass: [[1, ["ours"]]] },
        { name: "sleep is imported when it is used", pass: [[0, ["theirs", "both"]]] },
        { name: "sleep is imported only once", pass: [[0, ["theirs"]]] },
        { name: "ships without debug prints", pass: [[2, ["none"]]] }
      ],
      solution: ["theirs", "ours", "none"]
    },
    {
      id: "key-collector", title: "Duplicate Keys", difficulty: 3, trap: { hunk: 0, choice: "both" },
      brief: "A config merge where TAKE BOTH would define the same key twice. Some of this you have seen before.",
      segments: [
        T(["const config = {"]),
        H(S("fix: shorter timeout", "the on-call",
              ["  timeout: 30,"]),
          S("fix: longer timeout", "the slow exporter's owner",
              ["  timeout: 300,"])),
        H(S("fix: final (2)", "the same person",
              ["  retries: 3,"]),
          S("fix: final (3)", "the same person, later",
              ["  retries: 30,"])),
        H(S("revert \"revert\"", "a weary reviewer",
              ["  debug: true,"]),
          S("revert \"revert \\\"revert\\\"\"", "a wearier reviewer",
              ["  debug: false,"])),
        H(S("fix: keep data in the EU", "legal",
              ["  region: \"eu\","]),
          S("perf: the US is closer", "a hopeful engineer",
              ["  region: \"us\","])),
        T(["};"])
      ],
      tests: [
        { name: "gives up within 30 seconds", pass: [[0, ["ours"]]] },
        { name: "gives up after a few retries, not thirty", pass: [[1, ["ours"]]] },
        { name: "ships with debug off", pass: [[2, ["theirs"]]] },
        { name: "customer data stays in the EU", pass: [[3, ["ours"]]] },
        { name: "defines each key once", pass: [[0, ["ours", "theirs"]], [1, ["ours", "theirs"]], [2, ["ours", "theirs"]], [3, ["ours", "theirs"]]] }
      ],
      solution: ["ours", "ours", "theirs", "ours"]
    },
    {
      id: "tea-timer", title: "Steeping", difficulty: 1,
      brief: "The kettle app has two ideas about how long tea takes.",
      segments: [
        T(["function steepTime(tea) {"]),
        H(S("feat: five minutes for everyone", "the coffee person",
              ["  return 5 * 60;"]),
          S("fix: green tea is not black tea", "the tea person",
              ["  return tea.kind === \"green\" ? 3 * 60 : 4 * 60;"])),
        T(["}"])
      ],
      tests: [
        { name: "green tea steeps for three minutes", pass: [[0, ["theirs"]]] },
        { name: "returns seconds", pass: [[0, ["ours", "theirs"]]] }
      ],
      solution: ["theirs"]
    },
    {
      id: "off-by-oh", title: "One Too Many", difficulty: 1,
      brief: "The loop reads one item past the end. The item is not there.",
      segments: [
        T(["function shout(items) {"]),
        H(S("fix: visit every item", "written at 2am",
              ["  for (let i = 0; i <= items.length; i++) {"]),
          S("fix: stop at the end", "written after coffee",
              ["  for (let i = 0; i < items.length; i++) {"])),
        T(["    console.log(items[i].toUpperCase());", "  }", "}"])
      ],
      tests: [
        { name: "does not read past the end of the list", pass: [[0, ["theirs"]]] },
        { name: "opens the loop exactly once", pass: [[0, ["ours", "theirs"]]] }
      ],
      solution: ["theirs"]
    },
    {
      id: "upside-down", title: "Sorted Out", difficulty: 1,
      brief: "The leaderboard and its footer disagree about what first place means.",
      segments: [
        T(["function leaderboard(scores) {"]),
        H(S("fix: highest score first", "the player who is winning",
              ["  const ranked = scores.sort((a, b) => b - a);"]),
          S("refactor: lowest score first", "the player who is not",
              ["  const ranked = scores.sort((a, b) => a - b);"])),
        T(["  // footer"]),
        H(S("chore: say who won", "the intern",
              ["  return \"Winner: \" + ranked[0];"]),
          S("chore: say nothing", "the intern, shy",
              ["  return \"\";"])),
        T(["}"])
      ],
      tests: [
        { name: "first place has the highest score", pass: [[0, ["ours"]]] },
        { name: "the page names a winner", pass: [[1, ["ours"]]] },
        { name: "the function returns once", pass: [[1, ["ours", "theirs"]]] }
      ],
      solution: ["ours", "ours"]
    },
    {
      id: "quiet-please", title: "Quiet Please", difficulty: 1,
      brief: "Someone left the debugging on. Someone else left it on louder.",
      segments: [
        T(["function save(doc) {"]),
        H(S("debug: print the whole document", "forgotten",
              ["  console.log(doc);"]),
          S("debug: print the whole document, pretty", "forgotten, formatted",
              ["  console.log(JSON.stringify(doc, null, 2));"])),
        T(["  return store.put(doc);", "}"])
      ],
      tests: [
        { name: "ships without debug prints", pass: [[0, ["none"]]] },
        { name: "still saves the document", pass: [[0, ["ours", "theirs", "both", "none"]]] }
      ],
      solution: ["none"]
    },
    {
      id: "stale-cache", title: "Cache Me If You Can", difficulty: 2,
      brief: "Three people fixed the same slow page. The page is now fast and wrong.",
      segments: [
        T(["function loadProfile(id) {"]),
        H(S("perf: remember profiles forever", "written at 2am",
              ["  const ttl = Infinity;"]),
          S("fix: forget profiles after a minute", "the support team",
              ["  const ttl = 60;"])),
        H(S("fix: cache by user id", "written after standup",
              ["  const key = \"profile:\" + id;"]),
          S("fix: cache by nothing", "a hopeful engineer",
              ["  const key = \"profile\";"])),
        H(S("chore: count hits under the old name", "the dashboard fan",
              ["  metrics.count(\"profile.hit\");"]),
          S("chore: count hits under a new name", "the dashboard fan, later",
              ["  metrics.count(\"profile.hits\");"])),
        T(["  return cache.get(key, ttl, () => fetchProfile(id));", "}"])
      ],
      tests: [
        { name: "a changed name shows up within a minute", pass: [[0, ["theirs"]]] },
        { name: "two users never share a cache entry", pass: [[1, ["ours"]]] },
        { name: "the existing dashboard keeps its counter name", pass: [[2, ["ours"]]] },
        { name: "builds a key and a ttl", pass: [[0, ["ours", "theirs"]], [1, ["ours", "theirs"]]] }
      ],
      solution: ["theirs", "ours", "ours"]
    },
    {
      id: "both-hands", title: "Both Hands", difficulty: 2,
      brief: "Two people added different imports. Both are needed. One also added a duplicate.",
      segments: [
        H(S("feat: import the mailer", "the notifications team",
              ["import { send } from \"./mailer\";"]),
          S("feat: import the logger", "the observability team",
              ["import { log } from \"./logger\";"])),
        T(["", "export function notify(user) {"]),
        H(S("feat: email the user", "the notifications team",
              ["  send(user.email, \"hello\");"]),
          S("feat: email the user, but quietly", "the notifications team, later",
              ["  send(user.email, \"hello\", { quiet: true });"])),
        H(S("feat: log the send", "the observability team",
              ["  log(\"sent to\", user.id);"]),
          S("feat: log the send, with the password", "a very tired engineer",
              ["  log(\"sent to\", user.id, user.password);"])),
        T(["}"])
      ],
      tests: [
        { name: "the mailer is imported", pass: [[0, ["ours", "both"]]] },
        { name: "the logger is imported", pass: [[0, ["theirs", "both"]]] },
        { name: "a loud hello is sent", pass: [[1, ["ours"]]] },
        { name: "logs never contain passwords", pass: [[2, ["ours"]]] },
        { name: "each call happens once", pass: [[1, ["ours", "theirs"]], [2, ["ours", "theirs"]]] }
      ],
      solution: ["both", "ours", "ours"]
    },
  ];

  if (typeof module !== "undefined" && module.exports) module.exports = scenarios;
  else root.MDScenarios = scenarios;
})(typeof window !== "undefined" ? window : this);
