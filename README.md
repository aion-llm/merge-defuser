# merge-defuser

> Two branches. One conflict. Forty seconds.

A small logic puzzle about release-day panic. A merge conflict is on screen,
the deploy fuse is burning, and the tests are red. For each conflict hunk you
choose: take ours, take theirs, take both, or drop both. Make every test pass
before the fuse runs out.

**This is satire.** It is a joke game about the feeling of a Friday 17:00
deploy, not git advice. Real merges deserve real reading, real tests and a
calmer afternoon.

## How it plays

- Pick a side for each conflict (keys 1-4, arrows to move). Nothing tells you
  whether you are right: the tests panel shows only the **last run**, and at
  the start it says "not run yet".
- **Run tests** (`t`) refreshes the panel but costs 5 seconds, and you only
  get a few runs per level. Reason from test names, commit notes and function
  names first.
- **Power-ups**, each limited per level: `r` **rerere** re-applies a
  resolution you recorded by winning an earlier level, but only for a conflict
  you have really solved before (no match, no use spent); `b` **blame**
  reveals who wrote each side of the focused conflict ("written at 2am");
  `t` is run tests. Remaining uses are shown on the buttons.
- **Deploy** (Enter) with conflicts left is refused; deploying with red tests
  rolls back and costs 10 seconds. All green wins the level.

- Clues live in the data: commit messages, test names and function names
  tell you which side is right.
- Some hunks are traps (two sides that add the same function, a deleted line
  another hunk still needs).
- Everything is original: the text, the art and the mechanics. It is a code
  reading puzzle, nothing more.

## Modes

Pick one on the start screen (keys 1 and 2) or open `index.html?mode=friday`.
**Friday 17:00** is the hard mode: a shorter fuse (90 percent), one run-tests
use per level, no blame, score x1.5. The title bar shows the mode and the best
score is kept separately per mode in `localStorage`.

## Balance

`node tools/solver.js` plays every scenario with the declared solution and a
human-like delay model (glance at the brief, a few seconds per conflict, more
for a trap, tests run once, then deploy) and prints the time needed against the
fuse per scenario and per difficulty band, in both modes. Fuse lengths come
from the same model: a careful human clears normal mode with 11-22 percent
spare (less as levels go on), and Friday 17:00 leaves only 1-13 percent. A
failed deploy costs 10 seconds, so one slip there is usually fatal.

## Run it

Open `index.html` in a browser. No build step, no dependencies, no network
calls, no tracking. Tests for the logic: `node test.js`; everything including the scenario validator: `sh check.sh`.

## Adding a scenario

Scenarios are plain data in `scenarios.js` (format at the top of the file):
text segments, conflict hunks with a commit note and a blame line on each
side, declarative tests (`pass: [[hunk, [allowed choices]]]`) and the
`solution`. Nothing is ever evaluated. Then run `sh check.sh` (or
`node tools/validate.js`). The validator fails with a clear line per problem
when a scenario:

- has zero or more than one winning combination over all 4^n choices,
- has a commit note that repeats on both sides, a nameless test, or a hunk no
  test covers (no clue to read),
- declares a `trap` whose tempting choice still passes, or the set has fewer
  than eight traps,
- is missing text (title, brief, commit notes, blame lines).

## Status

Work in progress: the terminal shell, 28 scenarios, the fuse, levels, power-ups and trap scenarios exist; the
playable board is next.

## License

MIT, see `LICENSE`. More projects: https://github.com/aion-llm
