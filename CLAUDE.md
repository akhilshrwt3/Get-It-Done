# CLAUDE.md

Get It Done is a personal to-do app that runs as a Claude artifact. The published app is one file, `index.html`, built from the parts in `src/`.

## Rules

- **Edit `src/`, never `index.html` by hand.** Then run `npm run build`. `tests/build.test.js` fails if the two differ.
- **Keep the app one self-contained file.** No bundler, no npm dependencies, no extra files the page loads. The artifact and the GitHub Pages demo (`https://akhilshrwt3.github.io/Get-It-Done/`, served from `index.html` at the repo root) both depend on it. Don't move or rename `index.html`.
- **The main script's parts share one scope.** `src/core/setup.js` opens `(() => {` and `src/core/start.js` closes it; every file in between is a piece of that one script, listed in order in `src/index.template.html`. A new part needs an `// @include` line there (the build refuses files it doesn't include).
- **Pure rules go in `src/logic/task-logic.js`** (no DOM, takes `now` as an argument) with a test in `tests/logic.test.js`.
- **Run `npm test` before committing** (Node 20+). Commit the rebuilt `index.html` with the `src/` change.
- **Update the docs when behaviour changes:** `docs/features.md` for features, `docs/setup.md` for capabilities, connectors and Notion columns, `docs/architecture.md` for flow and layout.
- **`widget/` is a separate artifact** (the iPhone widget), not part of `index.html`. This repo is public: keep `YOUR-VIEW-ID` as the placeholder in `widget/widget.js`.

## Safety rules the code keeps

- Nothing is ever sent: emails become Gmail drafts only after the person approves. Calendar events have no guests.
- Nothing goes to the team, Muse or Duet without the person's click.
- The app writes Muse/Duet columns only when the person hands over, answers or takes back a task.
- Team helpers only research and write, search with topic words only, and touch only their own Notion row.

## Where things are

See `docs/architecture.md` for the full map and task flow. In short: `src/helpers/` Sorter, Doer, Checker and team; `src/agents/` Muse and Duet; `src/integrations/` Gmail, Calendar, Notion; `src/features/` check-in, review, templates, timers, usage, repeats, demo, dictation, guardrail alerts; `src/ui/` drawing the board; `src/core/` start-up and saving.
