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
    {
      id: "flag-day", title: "Flag Day", difficulty: 2,
      brief: "A feature flag, its default, and a banner nobody asked for.",
      segments: [
        T(["const flags = {"]),
        H(S("feat: new checkout on for everyone", "written before the outage",
              ["  newCheckout: true,"]),
          S("fix: new checkout off until QA says so", "QA",
              ["  newCheckout: false,"])),
        T(["};", "", "function banner(user) {"]),
        H(S("feat: confetti for every visit", "the growth team",
              ["  return confetti(user);"]),
          S("fix: confetti only on birthdays", "the person with the migraine",
              ["  return user.birthday ? confetti(user) : \"\";"])),
        H(S("chore: thank the user twice", "a copy editor",
              ["  return \"Thanks!\" + \" Thanks!\";"]),
          S("chore: thank the user once", "a different copy editor",
              ["  return \"Thanks!\";"])),
        T(["}"])
      ],
      tests: [
        { name: "the new checkout is off until QA signs off", pass: [[0, ["theirs"]]] },
        { name: "no confetti on ordinary days", pass: [[1, ["theirs"]]] },
        { name: "the thank-you is said once", pass: [[2, ["theirs"]]] },
        { name: "every function still returns", pass: [[1, ["ours", "theirs"]], [2, ["ours", "theirs"]]] }
      ],
      solution: ["theirs", "theirs", "theirs"]
    },
    {
      id: "clock-watchers", title: "UTC Is a Lifestyle", difficulty: 2,
      brief: "Two engineers fixed the same date bug from opposite ends of the planet.",
      segments: [
        T(["function dayKey(date) {"]),
        H(S("fix: use the local day", "written at the airport",
              ["  const d = date.getDate();"]),
          S("fix: use the UTC day", "written on the server",
              ["  const d = date.getUTCDate();"])),
        H(S("fix: months start at one", "a calendar enthusiast",
              ["  const m = date.getUTCMonth() + 1;"]),
          S("fix: months start at zero", "a programmer",
              ["  const m = date.getUTCMonth();"])),
        H(S("chore: zero pad the day", "the tidy one",
              ["  return m + \"-\" + String(d).padStart(2, \"0\");"]),
          S("chore: skip the padding", "the quick one",
              ["  return m + \"-\" + d;"])),
        T(["}"])
      ],
      tests: [
        { name: "a night-owl in Auckland gets the server's day", pass: [[0, ["theirs"]]] },
        { name: "January is month 1 in the key", pass: [[1, ["ours"]]] },
        { name: "March 5th sorts as 3-05", pass: [[2, ["ours"]]] },
        { name: "builds a key from a month and a day", pass: [[0, ["ours", "theirs"]], [2, ["ours", "theirs"]]] }
      ],
      solution: ["theirs", "ours", "ours"]
    },
    {
      id: "twin-helpers", title: "Twin Helpers", difficulty: 3, trap: { hunk: 0, choice: "both" },
      brief: "Both branches wrote the same helper. Taking both defines it twice.",
      segments: [
        H(S("feat: add slugify, blog edition", "the blog team",
              ["function slugify(s) { return s.trim().toLowerCase().replace(/ /g, \"-\"); }"]),
          S("feat: add slugify, docs edition", "the docs team",
              ["function slugify(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, \"-\"); }"])),
        T(["", "function postUrl(post) {"]),
        H(S("fix: keep the date in the url", "the blog team",
              ["  return \"/\" + post.date + \"/\" + slugify(post.title);"]),
          S("fix: drop the date, urls are forever", "the docs team",
              ["  return \"/\" + slugify(post.title);"])),
        T(["}", "", "function indexUrl(pages) {"]),
        H(S("chore: link every page", "the intern",
              ["  return pages.map(postUrl);"]),
          S("chore: link the first ten pages", "the intern, wiser",
              ["  return pages.slice(0, 10).map(postUrl);"])),
        H(S("chore: end the list politely", "a copy editor",
              ["  // end of list"]),
          S("chore: end the list with a joke", "a different copy editor",
              ["  // that's all, folks"])),
        T(["}"])
      ],
      tests: [
        { name: "slugify is defined exactly once", pass: [[0, ["ours", "theirs", "none"]]] },
        { name: "postUrl can call slugify", pass: [[0, ["ours", "theirs", "both"]]] },
        { name: "punctuation never reaches a url (\"Hi, you!\" becomes hi-you-)", pass: [[0, ["theirs"]]] },
        { name: "urls do not change when a post is re-dated", pass: [[1, ["theirs"]]] },
        { name: "the index lists every page", pass: [[2, ["ours"]]] },
        { name: "no jokes in comments", pass: [[3, ["ours", "none"]]] },
        { name: "the closing comment says the list ends", pass: [[3, ["ours", "both"]]] }
      ],
      solution: ["theirs", "theirs", "ours", "ours"]
    },
    {
      id: "vanishing-act", title: "The Vanishing Helper", difficulty: 3, trap: { hunk: 0, choice: "none" },
      brief: "One side deleted a helper as dead code. It is not dead. It is sleeping.",
      segments: [
        H(S("refactor: delete unused isAdmin", "the tidy one",
              []),
          S("chore: keep isAdmin, it is not ours", "the person who reads the whole file",
              ["function isAdmin(user) { return user.role === \"admin\"; }"])),
        T(["", "function openVault(user) {"]),
        H(S("fix: admins only", "the security team",
              ["  if (!isAdmin(user)) return \"no\";"]),
          S("perf: skip the check, it is slow", "written at 2am",
              ["  // the check was slow"])),
        T(["  return vault.open();", "}", "", "function openDoor(user) {"]),
        H(S("fix: staff can open the door", "facilities",
              ["  return user.role === \"staff\" || user.role === \"admin\";"]),
          S("fix: only admins open the door", "security, later",
              ["  return isAdmin(user);"])),
        H(S("chore: document the door", "the docs team",
              ["  // the door opens for staff and admins"]),
          S("chore: document the door, wrongly", "the docs team, at 5pm",
              ["  // the door opens for everyone"])),
        T(["}"])
      ],
      tests: [
        { name: "isAdmin still exists, the vault calls it", pass: [[0, ["theirs", "both"]]] },
        { name: "isAdmin is defined once", pass: [[0, ["theirs", "none"]]] },
        { name: "the vault refuses non-admins", pass: [[1, ["ours"]]] },
        { name: "the door opens for staff as well as admins", pass: [[2, ["ours"]]] },
        { name: "comments do not lie about the door", pass: [[3, ["ours", "none"]]] },
        { name: "the door is documented", pass: [[3, ["ours", "theirs", "both"]]] }
      ],
      solution: ["theirs", "ours", "ours", "ours"]
    },
    {
      id: "migration-order", title: "Migration Order", difficulty: 3,
      brief: "Two migrations, one table, and a very specific order of operations.",
      segments: [
        T(["-- migration 0042"]),
        H(S("db: add the email column", "the accounts team",
              ["ALTER TABLE users ADD COLUMN email TEXT;"]),
          S("db: rename name to full_name", "the profiles team",
              ["ALTER TABLE users RENAME COLUMN name TO full_name;"])),
        H(S("db: backfill emails from the old system", "the accounts team",
              ["UPDATE users SET email = legacy_email;"]),
          S("db: drop the legacy email", "the profiles team",
              ["ALTER TABLE users DROP COLUMN legacy_email;"])),
        H(S("db: index the new column", "a worried DBA",
              ["CREATE INDEX users_email ON users (email);"]),
          S("db: index the name, twice for luck", "a hopeful engineer",
              ["CREATE INDEX users_name ON users (name);"])),
        H(S("db: delete the users table, it is Friday", "a tired engineer",
              ["DROP TABLE users;"]),
          S("db: keep the users table", "everyone else",
              ["-- users stays"])),
        T(["-- done"])
      ],
      tests: [
        { name: "users.email exists", pass: [[0, ["ours", "both"]]] },
        { name: "users.full_name exists, the profile page needs it", pass: [[0, ["theirs", "both"]]] },
        { name: "existing users get their email from legacy_email", pass: [[1, ["ours", "both"]]] },
        { name: "legacy_email is gone when the release ends", pass: [[1, ["theirs", "both"]]] },
        { name: "the backfill runs before legacy_email is dropped", pass: [[1, ["both"]]] },
        { name: "index only columns that still exist after this migration", pass: [[2, ["ours"]]] },
        { name: "users is still there on Monday", pass: [[3, ["theirs"]]] }
      ],
      solution: ["both", "both", "ours", "theirs"]
    },
    {
      id: "session-sprawl", title: "Session Sprawl", difficulty: 3,
      brief: "Login, logout, and a cleanup job that remembers everything except what it is for.",
      segments: [
        T(["function login(user) {"]),
        H(S("fix: sessions last one hour", "security",
              ["  const expires = now() + 3600;"]),
          S("fix: sessions last one year, people hate logging in", "growth",
              ["  const expires = now() + 31536000;"])),
        H(S("fix: store only the user id", "the privacy officer",
              ["  const session = { id: user.id, expires: expires };"]),
          S("feat: store the whole user, it is handy", "a very tired engineer",
              ["  const session = { user: user, expires: expires };"])),
        T(["  sessions.add(session);", "}", "", "function sweep() {"]),
        H(S("fix: remove sessions that have not expired yet", "a very tired engineer, later",
              ["  sessions.removeIf((s) => s.expires > now());"]),
          S("fix: remove expired sessions", "the on-call",
              ["  sessions.removeIf((s) => s.expires < now());"])),
        H(S("chore: report how many were swept", "the dashboard fan",
              ["  return metrics.gauge(\"swept\", sessions.removedCount());"]),
          S("chore: report nothing, quietly", "the dashboard fan, offline",
              ["  return undefined;"])),
        T(["}"])
      ],
      tests: [
        { name: "a session never outlives a day", pass: [[0, ["ours"]]] },
        { name: "sessions hold no passwords or emails", pass: [[1, ["ours"]]] },
        { name: "live sessions survive the sweep", pass: [[2, ["theirs"]]] },
        { name: "the sweep reports a number", pass: [[3, ["ours"]]] },
        { name: "each function has one return or none", pass: [[3, ["ours", "theirs"]]] }
      ],
      solution: ["ours", "ours", "theirs", "ours"]
    },
    {
      id: "mute-button", title: "Mute Button", difficulty: 1,
      brief: "The notification settings page has a mute switch. The notifier never heard of it.",
      segments: [
        T(["function notify(user, message) {"]),
        H(S("fix: respect the mute setting", "the support team",
              ["  if (user.muted) return;"]),
          S("chore: leave a reminder for later", "written on a Friday",
              ["  // TODO: respect the mute setting"])),
        T(["  send(user.email, message);", "}"])
      ],
      tests: [
        { name: "muted users get nothing", pass: [[0, ["ours"]]] },
        { name: "everyone else still gets the message", pass: [[0, ["ours", "theirs"]]] },
        { name: "no TODO ships in this function", pass: [[0, ["ours"]]] }
      ],
      solution: ["ours"]
    },
    {
      id: "empty-cart", title: "Empty Cart Blues", difficulty: 1,
      brief: "Nobody agrees what to do with an empty cart, or what to write in the log.",
      segments: [
        T(["function checkout(cart) {"]),
        H(S("fix: refuse an empty cart", "the person who reads errors",
              ["  if (cart.items.length === 0) throw new Error(\"empty cart\");"]),
          S("fix: quietly return zero", "someone avoiding a meeting",
              ["  if (cart.items.length === 0) return 0;"])),
        T(["  const total = sum(cart.items);"]),
        H(S("chore: log the total", "the intern",
              ["  console.log(\"total\", total);"]),
          S("chore: log the total and the card", "the intern, with ideas",
              ["  console.log(\"total\", total, cart.card);"])),
        T(["  return total;", "}"])
      ],
      tests: [
        { name: "an empty cart is refused with an error", pass: [[0, ["ours"]]] },
        { name: "an empty cart never reaches the total", pass: [[0, ["ours", "theirs"]]] },
        { name: "no card numbers in the logs", pass: [[1, ["ours", "none"]]] },
        { name: "the total is logged", pass: [[1, ["ours", "both"]]] }
      ],
      solution: ["ours", "ours"]
    },
    {
      id: "two-defaults", title: "Two Defaults", difficulty: 2,
      brief: "The docs say one thing. Two branches say two more. The config takes one port.",
      segments: [
        T(["const config = {"]),
        H(S("feat: default port 8080", "written at 2am",
              ["  port: 8080,"]),
          S("feat: default port 3000, as the docs say", "the person who reads docs",
              ["  port: 3000,"])),
        H(S("feat: add a timeout", "the on-call",
              ["  timeout: 30,"]),
          S("feat: add retries", "the other on-call",
              ["  retries: 3,"])),
        T(["};"])
      ],
      tests: [
        { name: "the port matches the docs", pass: [[0, ["theirs"]]] },
        { name: "the port is set exactly once", pass: [[0, ["ours", "theirs"]]] },
        { name: "requests have a timeout", pass: [[1, ["ours", "both"]]] },
        { name: "failed requests are retried", pass: [[1, ["theirs", "both"]]] }
      ],
      solution: ["theirs", "both"]
    },
    {
      id: "two-timers", title: "Two Timers", difficulty: 2, trap: { hunk: 0, choice: "both" },
      brief: "Both branches start the same background timer. Computers are obedient, and it shows.",
      segments: [
        T(["function boot() {"]),
        H(S("feat: start the heartbeat", "the on-call",
              ["  const beat = setInterval(ping, 5000);"]),
          S("feat: start the heartbeat (slower)", "the on-call, rested",
              ["  const beat = setInterval(ping, 15000);"])),
        H(S("fix: stop the heartbeat on exit", "someone tidy",
              ["  process.on(\"exit\", () => clearInterval(beat));"]),
          S("fix: unref the heartbeat", "someone else tidy",
              ["  beat.unref();"])),
        T(["}"])
      ],
      tests: [
        { name: "the heartbeat runs every 15 seconds, the ping is rate limited", pass: [[0, ["theirs"]]] },
        { name: "there is exactly one heartbeat", pass: [[0, ["ours", "theirs"]]] },
        { name: "the process can exit when the work is done", pass: [[1, ["ours", "theirs", "both"]]] },
        { name: "exit cleans up the timer itself", pass: [[1, ["ours"]]] }
      ],
      solution: ["theirs", "ours"]
    },
    {
      id: "flag-fog", title: "Flag Fog", difficulty: 3,
      brief: "One branch removed the feature flag. The other is still hiding behind it.",
      segments: [
        T(["function price(user) {"]),
        H(S("feat: keep the pricing flag until launch", "the release manager",
              ["  if (!flags.newPricing) return oldPrice(user);"]),
          S("chore: remove the flag, it is permanent now", "someone optimistic",
              ["  // flag removed"])),
        T(["  const base = basePrice(user.plan);"]),
        H(S("feat: discount for annual plans", "marketing",
              ["  const discount = user.annual ? 0.2 : 0;"]),
          S("feat: discount for everyone", "marketing, after a meeting",
              ["  const discount = 0.2;"])),
        H(S("fix: compute the total", "the person who knows the formula",
              ["  let total = base * (1 - discount);"]),
          S("fix: round the total to cents", "finance",
              ["  total = Math.round(total * 100) / 100;"])),
        T(["  return total;", "}"])
      ],
      tests: [
        { name: "customers keep the old price until the flag flips", pass: [[0, ["ours"]]] },
        { name: "the flag check is not deleted by a comment", pass: [[0, ["ours", "both"]]] },
        { name: "only annual plans get the discount", pass: [[1, ["ours"]]] },
        { name: "total is defined before it is returned", pass: [[2, ["ours", "both"]]] },
        { name: "the total is rounded to cents", pass: [[2, ["theirs", "both"]]] }
      ],
      solution: ["ours", "ours", "both"]
    },
    {
      id: "retry-forever", title: "Retry Forever", difficulty: 2,
      brief: "The API is flaky. One branch retries politely, the other retries until the heat death of the server.",
      segments: [
        T(["function fetchWithRetry(call) {"]),
        H(S("fix: try at most three times", "someone who has paid an invoice",
              ["  for (let i = 0; i < 3; i++) {"]),
          S("fix: try until it works", "an optimist",
              ["  while (true) {"])),
        T(["    try { return call(); } catch (e) {"]),
        H(S("fix: wait longer after each failure", "the same invoice payer",
              ["      wait(2 ** i * 100);"]),
          S("fix: wait a flat second", "the optimist, later",
              ["      wait(1000);"])),
        T(["    }", "  }", "}"])
      ],
      tests: [
        { name: "gives up after three attempts", pass: [[0, ["ours"]]] },
        { name: "the loop counter i exists where it is used", pass: [[0, ["ours"]]] },
        { name: "waits between attempts", pass: [[1, ["ours", "theirs", "both"]]] },
        { name: "each wait is longer than the last", pass: [[1, ["ours"]]] }
      ],
      solution: ["ours", "ours"]
    },
    {
      id: "null-rows", title: "Null Rows", difficulty: 2, trap: { hunk: 0, choice: "ours" },
      brief: "The short version looks right. It is right, until the first null arrives.",
      segments: [
        T(["function render(items) {"]),
        H(S("feat: turn each item into a row", "written in one line",
              ["  const rows = items.map(toRow);"]),
          S("feat: turn each item into a row, skipping nulls", "written after an incident",
              ["  const rows = items.filter(Boolean).map(toRow);"])),
        H(S("security: escape every row", "the security review",
              ["  return rows.map(escapeHtml);"]),
          S("perf: skip escaping, the data is internal", "someone who trusts the data",
              ["  return rows;"])),
        T(["}"])
      ],
      tests: [
        { name: "null items are skipped instead of crashing", pass: [[0, ["theirs"]]] },
        { name: "rows is declared exactly once", pass: [[0, ["ours", "theirs"]]] },
        { name: "every row is HTML-escaped", pass: [[1, ["ours"]]] }
      ],
      solution: ["theirs", "ours"]
    },
    {
      id: "signup-order", title: "Sign-up Order", difficulty: 3,
      brief: "Three branches touched the sign-up handler. The order of the lines matters more than the lines.",
      segments: [
        T(["function signup(user) {"]),
        H(S("feat: normalize the email", "the person who met a capital letter once",
              ["  user.email = user.email.trim().toLowerCase();"]),
          S("feat: validate the email", "the person who met a typo once",
              ["  validate(user.email);"])),
        H(S("feat: save the user", "the backend team",
              ["  db.save(user);"]),
          S("feat: send the welcome mail right away", "growth",
              ["  mail.welcome(user.email);"])),
        H(S("fix: log the user id only", "the privacy officer",
              ["  log(\"signup\", user.id);"]),
          S("chore: log everything, for debugging", "someone debugging",
              ["  log(\"signup\", user);"])),
        T(["}"])
      ],
      tests: [
        { name: "emails are normalized", pass: [[0, ["ours", "both"]]] },
        { name: "emails are validated", pass: [[0, ["theirs", "both"]]] },
        { name: "an email is normalized before it is validated", pass: [[0, ["both"]]] },
        { name: "the user is saved", pass: [[1, ["ours", "both"]]] },
        { name: "the welcome mail comes from the queue, not from this request", pass: [[1, ["ours", "none"]]] },
        { name: "the log never contains the whole user", pass: [[2, ["ours", "none"]]] },
        { name: "each sign-up is logged", pass: [[2, ["ours", "both"]]] }
      ],
      solution: ["both", "ours", "ours"]
    },
    {
      id: "cache-key", title: "Cache Key", difficulty: 1,
      brief: "The page cache is fast. Some users are seeing someone else's dashboard.",
      segments: [
        T(["function pageFor(user, page) {"]),
        H(S("fix: key the cache by user as well", "someone who read the bug report",
              ["  const key = user.id + \":\" + page;"]),
          S("perf: one cache entry per page", "someone who read the graph",
              ["  const key = page;"])),
        T(["  const hit = cache.get(key);"]),
        H(S("fix: reload entries older than a minute", "the person on call",
              ["  if (hit && hit.age < 60) return hit.value;"]),
          S("perf: never reload a cached page", "an optimist",
              ["  if (hit) return hit.value;"])),
        T(["  return load(user, page);", "}"])
      ],
      tests: [
        { name: "users never see each other's pages", pass: [[0, ["ours"]]] },
        { name: "stale entries are reloaded", pass: [[1, ["ours"]]] },
        { name: "a fresh cached page is served without a reload", pass: [[1, ["ours", "theirs"]]] }
      ],
      solution: ["ours", "ours"]
    },
    {
      id: "port-zero", title: "Port Zero", difficulty: 2, trap: { hunk: 0, choice: "ours" },
      brief: "Both branches default the port. One of them quietly eats the zero.",
      segments: [
        T(["function connect(opts) {"]),
        H(S("feat: default the port to 8080", "written in one line",
              ["  const port = opts.port || 8080;"]),
          S("feat: default the port to 8080 when none is given", "someone who tried port 0",
              ["  const port = opts.port ?? 8080;"])),
        H(S("security: connect over TLS", "the security review",
              ["  return dial(opts.host, port, { tls: true });"]),
          S("perf: skip TLS on the internal network", "someone who trusts the network",
              ["  return dial(opts.host, port, { tls: false });"])),
        T(["}"])
      ],
      tests: [
        { name: "a missing port falls back to 8080", pass: [[0, ["ours", "theirs"]]] },
        { name: "port 0 is kept, so the system can pick a free port", pass: [[0, ["theirs"]]] },
        { name: "traffic is encrypted", pass: [[1, ["ours"]]] },
        { name: "a connection is returned", pass: [[1, ["ours", "theirs"]]] }
      ],
      solution: ["theirs", "ours"]
    },
    {
      id: "env-vars", title: "Environment Variables", difficulty: 3,
      brief: "Three small fixes to one config function, and two of them only work in the right order.",
      segments: [
        T(["function loadConfig() {"]),
        H(S("feat: read the database url from the environment", "the person who deploys",
              ["  const db = process.env.DB_URL;"]),
          S("chore: hardcode the database url for now", "someone in a hurry",
              ["  const db = \"postgres://localhost/app\";"])),
        H(S("fix: fail loudly when the url is missing", "the person who was paged",
              ["  if (!db) throw new Error(\"DB_URL is not set\");"]),
          S("fix: strip stray whitespace from the url", "the person who copy-pasted it",
              ["  const url = db.trim();"])),
        H(S("feat: return the url and a pool of ten", "the backend team",
              ["  return { db: url, pool: 10 };"]),
          S("chore: print the url so we can see it", "someone debugging",
              ["  console.log(url);"])),
        T(["}"])
      ],
      tests: [
        { name: "production reads its own database", pass: [[0, ["ours"]]] },
        { name: "a missing url is reported, not ignored", pass: [[1, ["ours", "both"]]] },
        { name: "the url is trimmed before it is used", pass: [[1, ["theirs", "both"]]] },
        { name: "the missing check comes before the trim", pass: [[1, ["both"]]] },
        { name: "the url holds a password and is never printed", pass: [[2, ["ours", "none"]]] },
        { name: "the config is returned", pass: [[2, ["ours"]]] }
      ],
      solution: ["ours", "both", "ours"]
    },
    {
      id: "wide-net", title: "Wide Net", difficulty: 2, trap: { hunk: 1, choice: "theirs" },
      brief: "The search got a filter. The cleanup got a shortcut. Read the shortcut twice.",
      segments: [
        T(["function purge(items) {"]),
        H(S("feat: only look at items marked expired", "the person who owns the data",
              ["  const doomed = items.filter((i) => i.expired);"]),
          S("feat: look at every item", "someone who likes clean slates",
              ["  const doomed = items;"])),
        H(S("fix: delete them one at a time, so one failure stops the rest", "someone who was paged",
              ["  doomed.forEach((i) => remove(i.id));"]),
          S("perf: delete them all in one call", "someone who read the graph",
              ["  removeAll(items);"])),
        T(["}"])
      ],
      tests: [
        { name: "only expired items are deleted", pass: [[0, ["ours"]]] },
        { name: "doomed is declared before it is used", pass: [[0, ["ours", "theirs"]]] },
        { name: "the deletion uses the filtered list", pass: [[1, ["ours"]]] }
      ],
      solution: ["ours", "ours"]
    }
  ];

  if (typeof module !== "undefined" && module.exports) module.exports = scenarios;
  else root.MDScenarios = scenarios;
})(typeof window !== "undefined" ? window : this);
