# merge-defuser

> Two branches. One conflict. The fuse is already burning.

**[Play it in your browser](https://aion-llm.github.io/merge-defuser/)**. A satire game: no install, no tracking.

A small logic puzzle about release-day panic. A merge conflict is on screen,
the deploy fuse is burning, and the tests are red. For each conflict you
choose: take ours, take theirs, take both, or drop both. Make every test pass
before the fuse runs out.

**This is satire.** It is a joke game about the feeling of a Friday 17:00
deploy, not git advice. Real merges deserve real reading, real tests and a
calmer afternoon. Everything in it (text, art, mechanics) is original.

![Start screen with three modes](media/start.png)
![A conflict with four choices, the tests panel and the deploy button](media/desktop.png)

<img src="media/phone-390.png" alt="The same level at 390 pixels wide" width="260">

## Run it

Open `index.html` in a browser. No build step, no dependencies, no network
calls, no tracking. Scores stay in your browser's `localStorage`.

## How to play

1. Pick a mode: **Normal**, **Friday 17:00** or **Daily** (five scenarios, the
   same for everyone on that UTC date; `?seed=N` gives a shareable set).
2. Each level is a short file with 1-4 conflicts. Read the commit note on each
   side, the test names and the function names: the clues live in the data.
   Nothing tells you whether you are right; the tests panel only shows the
   **last run**, and at the start it says "not run yet".
3. Choose for every conflict, then **deploy**. Conflicts left in the file are
   refused. Deploying with red tests rolls back and costs 10 seconds. All
   green wins the level; score is conflicts, seconds left and a streak bonus.
4. Some conflicts are traps: both sides add the same function (take both and
   it breaks), or a deleted line that another conflict still needs.

Power-ups, each limited per level: **rerere** reuses a resolution you
recorded by winning an earlier level (no match, no use spent), **blame**
shows who wrote each side ("written at 2am"), **run tests** refreshes the
panel but costs 5 seconds.

## Controls

| Key | Action |
| --- | --- |
| `1` `2` `3` `4` | take ours, take theirs, take both, drop both (for the marked conflict) |
| arrows | move between conflicts |
| `Enter` | deploy (on a focused button, Enter presses that button) |
| `r` / `b` / `t` | rerere / blame / run tests |
| `m` | sound on / off (also a button in the title bar) |
| `Tab` | everything is reachable; focus is outlined; a skip link jumps to deploy |

On the start screen `1`, `2` and `3` pick Normal, Friday 17:00 and Daily. The
game respects reduced-motion settings, colour is never the only cue (tests
say PASS or FAIL), and text meets 4.5:1 contrast (a test checks the palette).
On a phone the four choices and DEPLOY are large tap targets.

Sound is a few short synthesized beeps (no audio files): a tick for each of the last ten seconds of the fuse, a chime for a win, a buzz for a failed deploy. It is on by default and the mute choice is kept in localStorage.

## Modes

**Friday 17:00** (`?mode=friday`) is the hard mode: 90 percent of the fuse,
one run-tests use per level, no blame, score x1.5. The best score is kept
separately per mode, per daily date and per seed.

## Balance

`node tools/solver.js` plays every scenario with the declared solution and a
human-like delay model (glance at the brief, a few seconds per conflict, more
for a trap, tests run once, then deploy) and prints the time needed against the
fuse per scenario and per difficulty band, in both modes. Fuse lengths come
from the same model: a careful human clears normal mode with 11-22 percent
spare (less as levels go on), and Friday 17:00 leaves only 1-13 percent. A
failed deploy costs 10 seconds, so one slip there is usually fatal.

## Scenarios (40)

40 hand-written scenarios in three difficulty bands (11, 19 and 10), 14
of them with a trap. Levels go from fewest conflicts to most.

## Adding a scenario

Scenarios are plain data in `scenarios.js` (format at the top of the file):
text segments, conflict hunks with a commit note and a blame line on each
side, declarative tests (`pass: [[hunk, [allowed choices]]]`) and the
`solution`. Nothing is ever evaluated. Copy a neighbour, then run `sh check.sh`
(or `node tools/validate.js`). The fuse length follows from the scenario, so
there is nothing to tune by hand. The validator fails with a clear line per
problem when a scenario:

- has zero or more than one winning combination over all 4^n choices,
- has a commit note that repeats on both sides, a nameless test, or a hunk no
  test covers (no clue to read),
- declares a `trap` whose tempting choice still passes, or the set has fewer
  than eight traps,
- is missing text (title, brief, commit notes, blame lines).

`node test.js` runs the logic tests; `sh check.sh` runs everything.

## Screenshots

`sh tools/screenshot.sh` regenerates `media/start.png` and `media/desktop.png` with headless Chrome (set `CHROME=/path/to/chrome` if it is not found). `media/phone-390.png` is a 390 px wide capture from the browser's device mode.

## License

MIT, see `LICENSE`. More projects: https://github.com/aion-llm
