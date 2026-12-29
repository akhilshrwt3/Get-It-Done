# Get It Done

A personal to-do app that runs as a [Claude](https://claude.ai) artifact. You write down what's on your mind, press **Get it Done**, and three Claude helpers work through the list:

| Helper | What it does |
| --- | --- |
| **Sorter** | Puts each task in a pile, picks a life area (work, home, family, money, health), and reads any date or time you wrote ("by Friday", "at 3pm", "after 8 pm"). |
| **Doer** | Does the work in writing, two tasks at a time: emails, plans, summaries, checklists, call scripts. |
| **Checker** | Reviews the Doer's work and sends it back once if it falls short, then flags it for you if it still isn't right. |

The three piles:

- **Agent does it**: Claude can finish it alone, like a draft or a plan.
- **We do it together**: Claude does most of it and tells you what's left for you.
- **Only I can do it**: things like calls, errands or appointments. Claude helps you prepare with a checklist or script.

**[Try the demo](https://akhilshrwt3.github.io/Get-It-Done/)**: a read-only version with made-up sample tasks, so you can look around before making your own copy.

## A look at the app

![Get It Done: the greeting with the Notion, check-in, Calendar and Team & usage chips, two guardrail alerts from Duet and Muse with Open in Notion and Dismiss, the add box, Up next, the three helpers, and the Today view with times, repeats, a team suggestion and a task added by Muse](docs/images/screenshot-board.png)

![Team & usage: the mode (Saver, Balanced, Best), tokens today and over 7 days, usage by section with measured helpers and estimated Sorter, Doer and Checker, the tasks that used the most, and the team limits](docs/images/screenshot-usage.png)

<img src="docs/images/screenshot-team.png" alt="A finished team task: the Sorter's brief, two helpers marked Done with their measured tokens and Notion links, the Checker's note, the task's usage, and the combined report" width="380" align="right">

**A finished team task.** The Sorter's brief, each helper's part with its measured tokens and a link to its Notion row, the Checker's note, the task's usage (helpers measured, the rest estimated ±20%), and the combined report with sources.

<br clear="right">

![Waiting for your OK with a Gmail draft, Muse stopped at a guardrail with an answer box, and a team suggestion with Hand to Duet and Hand to Muse; then What you got done with the weekly review, totals, the chart and the day-by-day list](docs/images/screenshot-history.png)

*Screenshots use made-up example tasks.*

## On your iPhone

<img src="docs/images/screenshot-widget.png" alt="The iPhone widget in three sizes: tasks left today, a tile per task, and the next tasks with a Done button each" width="640">

An optional **widget** shows what's left today on your Home Screen and Lock Screen, with a **Done** button on each task. It reads the Notion copy of your list and works alongside the web app. How to set it up: [widget/README.md](widget/README.md).

## What it can do

- **Today view, piles and history**: one list for today in time order, the three piles, and what you got done by day, week, month or year.
- **Helpers that do the work**: the Sorter sorts, the Doer writes, the Checker reviews. Anything meant for someone else waits for your OK, and emails only ever become Gmail drafts.
- **Calendar**: reminders for timed tasks, a daily check-in, repeating tasks, and your own events as tasks.
- **Notion**: a two-way copy of your list, plus usage by day.
- **The team**: big research tasks split across helpers that work in parallel and report back with sources.
- **Muse and Duet**: hand a task to an outside agent through Notion and see its answer in the app.
- **Templates, timers, dictation, weekly review, usage limits** and a read-only demo mode.

Every feature in detail: [docs/features.md](docs/features.md).

## Quick start

1. Download [`index.html`](index.html). It's the whole app in one file.
2. In a new claude.ai chat, attach it and ask Claude to publish it as an artifact with the capabilities listed in [docs/setup.md](docs/setup.md#1-publish-the-app).
3. Open the artifact, add a few tasks and press **Get it Done**.

Connecting Gmail, Calendar, Notion, Muse, Duet and the team is optional and covered step by step in **[docs/setup.md](docs/setup.md)**.

## How the project is organised

```
index.html        The built app (one file). Publish this; GitHub Pages serves it as the demo.
src/              The same app split into parts: styles, ui, logic, core, helpers, agents, integrations, features.
scripts/build.js  Pastes src/ back into index.html. No dependencies.
scripts/screenshots.js  Retakes the README screenshots with made-up tasks (needs Playwright).
widget/           The iPhone widget: its own small program, not part of index.html.
tests/            Logic tests, and a check that index.html matches src/.
docs/             Architecture, setup and features, plus screenshots.
CLAUDE.md         Short guide for Claude when it works on this repo.
```

The app has to ship as one file, because that's what an artifact is published from. `src/` exists so you can read and change it in parts. **[docs/architecture.md](docs/architecture.md)** explains how a task flows through the app, where each part lives and where data is kept, and is the place to start if you want to build something similar.

## Working on the code

With Node 20 or newer:

```
npm run build   # rebuild index.html from src/
npm test        # logic tests + check that index.html is up to date
```

Edit files in `src/`, never `index.html` directly: the tests fail if the two don't match.

## Safety

- The helpers can only write. The prompts tell them never to claim they sent, booked, paid or called anything, and the Checker fails any answer that does.
- Emails are only ever saved as drafts. You send them yourself from Gmail.
- Calendar events are created with notifications turned off and no guests.
