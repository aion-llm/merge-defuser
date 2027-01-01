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

- Clues live in the data: commit messages, test names and function names
  tell you which side is right.
- Some hunks are traps (two sides that add the same function, a deleted line
  another hunk still needs).
- Everything is original: the text, the art and the mechanics. It is a code
  reading puzzle, nothing more.

## Run it

Open `index.html` in a browser. No build step, no dependencies, no network
calls, no tracking. Tests for the logic: `node test.js`.

## Status

Work in progress: the terminal shell, the scenario format and eight scenarios exist; the
playable board is next.

## License

MIT, see `LICENSE`. More projects: https://github.com/aion-llm
