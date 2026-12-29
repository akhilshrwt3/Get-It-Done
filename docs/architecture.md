# Architecture

How Get It Done is put together, and how a task travels from the add box to a result. Read this first if you want to change the app or build something like it.

## The big picture

Get It Done is a single web page that runs inside claude.ai as an **artifact**. It has no server and no build tools to install. Everything it needs from the outside comes through the artifact runtime, `window.claude.use(...)`:

- **Claude** (`sample`) answers as the Sorter, Doer and Checker.
- **Private storage** (`db`) keeps your tasks.
- **Connectors** (`mcp`) reach Gmail, Google Calendar, Notion and Claude Code scheduled tasks.
- **Notion** is also the meeting point with outside agents: Muse, Duet and the team's helpers each read and write their own columns or rows there.

```mermaid
flowchart LR
    you([You]) -->|type, paste or speak| add[Add box]
    add --> sorter[Sorter<br/>pile, life area, date, who fits best]
    sorter -->|quick written work| doer[Doer]
    doer --> checker[Checker]
    checker -->|passes| done[Result on the task]
    checker -->|falls short| doer
    sorter -.->|suggests, you click| team[Team<br/>Doer splits, helpers research]
    sorter -.->|suggests, you click| muse[Muse]
    you -.->|you click| duet[Duet]
    team --> checker
    done --> ok{Meant for<br/>someone else?}
    ok -->|yes| wait[Waiting for your OK]
    wait -->|you approve| gmail[(Gmail draft)]
    wait -->|you approve| cal[(Google Calendar)]
    done --> db[(Private storage)]
    db <--> notion[(Notion database)]
    notion <--> muse
    notion <--> duet
    notion <--> helpers[(Team helpers<br/>scheduled tasks)]
    team --> helpers
```

## A task's journey

1. **Add.** You type, paste (each line becomes a task) or dictate. The task is saved as **New** with today's date unless you wrote one. Code: `src/core/adding-tasks.js`, `src/features/dictation.js`.
2. **Sort.** Pressing **Get it Done** sends new tasks to the **Sorter** in one Claude call. It returns a pile (Agent does it, We do it together, Only I can do it), a life area, any date or time you wrote, a weight (light, normal, heavy), and who fits best: the quick Doer, the team, Muse or Duet, with a one-line reason. Code: `src/helpers/sorter-and-doer.js`, date handling in `src/logic/task-logic.js`.
3. **Choose.** If the Sorter recommends the team, Muse or Duet, the task waits under **Waiting for your OK** with every option offered. Nothing leaves the app until you click. Code: `src/ui/rendering.js`.
4. **Do.** The **Doer** writes the work: an email, a plan, a checklist, a call script. Two tasks run at a time. Code: `src/helpers/sorter-and-doer.js` (`runDoer`) and `src/helpers/checker-and-run.js` (`processTask`, `getItDone`).
5. **Check.** The **Checker** reviews the Doer's work. If it falls short it goes back once; if it still isn't right it's flagged for you. Code: `src/helpers/checker-and-run.js` (`runChecker`).
6. **Approve.** Anything meant for another person lands in **Waiting for your OK**. Approving an email saves a **Gmail draft** (never sends). Approving an event adds it to **Google Calendar** with no guests. Code: `src/integrations/gmail/drafts-and-events.js`, `src/integrations/calendar/`.
7. **Keep.** Every change is saved to your private storage and, if you turned it on, copied to your Notion database. Code: `src/core/saving.js`, `src/integrations/notion/copy-to-notion.js`.
8. **Read back.** Every few minutes the app reads your Notion rows back: edits you made in Notion, new rows, and what Muse and Duet wrote. The team's helper rows are read by the team code. Code: `src/integrations/notion/read-back.js`.

### The team (big research tasks)

For a task that needs current facts and sources, the Sorter suggests the team and writes a brief. After you click **Send to team**:

1. The **Doer** (here acting as manager) splits the work into parts, makes one row per part in the **Get It Done · Team work** Notion database, and starts one helper per part as a Claude Code scheduled task.
2. Each **helper** does a few web searches, writes short findings and its measured token usage into its row, and sets **Status** to **Done**.
3. The Doer checks each part for free (no Claude call): not empty, within the word limit, with dated figures and a Sources list. An incomplete part goes back once.
4. The Doer combines the parts into a report. The **Checker** names only the parts that need fixing; those helpers redo their part.
5. You get a Calendar pop-up, "Done and checked".

Code: `src/helpers/team.js`. Limits and modes (Saver, Balanced, Best) live at the top of that file.

### Muse and Duet (outside agents)

Muse (Meta) and Duet (Claude) are agents with their own Notion access. The app never calls them directly. It hands a task over by setting a column in your Notion row, and reads their answer back:

| The app writes | The agent writes | The app shows |
| --- | --- | --- |
| `Muse status` = **For Muse** | **Muse working** | "working on it" |
| | **Done by Muse** + `Muse result` | the task as done, with the result |
| | **Muse needs you** + a question in `Muse result` | the question under Waiting for your OK, with an answer box |

Duet works the same way with `Duet status` and `Duet result`. A task is with one agent at a time. Rows an agent creates with **Added by: Muse** or **Added by: Duet** appear on your list. A new row whose **Task** starts with `Guardrail:` is not a task: the read-back hands it to `src/features/guardrail-alerts.js`, which keeps it in the `_guardrails` document and shows it as the alert box at the top of the page (the rule is `guardrailText` in `src/logic/task-logic.js`). Dismissing it ticks the row Done in Notion. Code: `src/agents/muse-and-duet.js`. How to brief the agents: [setup.md](setup.md#4-muse-and-duet-optional).

## Repository layout

```
Get-It-Done/
├── index.html                 The built app: ONE file. This is what you publish and what GitHub Pages serves.
├── src/                       The same app, split into readable parts. Edit here, then run npm run build.
│   ├── index.template.html    The page skeleton. Lists every part below, in order.
│   ├── styles/app.css         The main CSS.
│   ├── styles/phone.css       The phone layout (screens up to 700px wide).
│   ├── ui/layout.html         The page's HTML (header, add box, piles, panels).
│   ├── logic/task-logic.js    Pure task logic (dates, Up next, history, repeats, Notion fields). No page access, tested in Node.
│   ├── core/                  Start-up, saving, adding tasks, shared helpers.
│   ├── helpers/               The Claude helpers: Sorter, Doer, Checker and the team.
│   ├── agents/                Hand-offs to outside agents (Muse, Duet) through Notion.
│   ├── integrations/          Gmail, Google Calendar and Notion.
│   │   ├── gmail/
│   │   ├── calendar/
│   │   └── notion/
│   ├── features/              Check-in, weekly review, templates, timers, usage, repeats, demo mode, dictation, guardrail alerts.
│   └── ui/                    Drawing the board: Today view, phone tabs, history, task cards, events.
├── scripts/build.js           Pastes the parts of src/ back into index.html. No dependencies.
├── scripts/screenshots.js     Retakes the README screenshots with made-up tasks (needs Playwright; not part of the app).
├── tests/
│   ├── logic.test.js          Tests for src/logic/task-logic.js (read from the built index.html).
│   └── build.test.js          Fails if index.html doesn't match src/.
├── docs/
│   ├── architecture.md        This file.
│   ├── setup.md               Build your own copy, step by step.
│   ├── features.md            Every feature in detail.
│   └── images/                Screenshots for the README.
├── CLAUDE.md                  Short guide for Claude when it works on this repo.
└── package.json               npm test and npm run build.
```

### Phone and wide screens

It's the same `index.html` and the same saved tasks on every device. On screens up to 700px wide, `src/styles/phone.css` shows one part of the page at a time and a bar along the bottom to switch between them. `src/ui/phone-tabs.js` only sets which tab is chosen (`data-tab` on `.wrap`) and the numbers on the bar; wide screens ignore both. A new top-level section in `src/ui/layout.html` needs a tab in the "one tab at a time" rule in `phone.css`, or it shows on every tab.

### Why one file, and how src/ fits

An artifact is published from a single HTML file, and the GitHub Pages demo serves that same file. So the app has to ship as one self-contained `index.html`.

`src/` makes it readable without changing that. `src/index.template.html` is the page with an `@include` line for each part, and `scripts/build.js` pastes each part in where its line is: no bundler, no minifying, the code is copied as it is. The test `tests/build.test.js` fails if `index.html` and `src/` ever disagree.

All the parts of the main script share one scope (they sit inside one `(() => { ... })()` that opens in `core/setup.js` and closes in `core/start.js`). They are plain text pieces of one script, not separate modules: a function in `ui/rendering.js` can call one in `core/saving.js` directly. The order in the template matters only where code runs at load time, which happens in `core/start.js`.

`src/logic/task-logic.js` is the exception: it's a separate `<script id="gid-logic">` with no page access, so the tests can run it in Node with a fixed clock. Put any pure rule (dates, sorting, formatting) there and add a test for it.

## Where data lives

| Where | What | Code |
| --- | --- | --- |
| claude.ai private storage, `data/users/<your id>` | One record per task, plus `_notion` (Notion database ids), `_templates`, `_settings` (check-in, calendar reading, team mode and limits), `_review` (latest weekly review), `_usage` | `src/core/saving.js` |
| Notion: **Get It Done** database | One row per task, kept in step by the app; Muse and Duet columns | `src/integrations/notion/` |
| Notion: **Get It Done · Team work** | One row per helper part | `src/helpers/team.js` |
| Notion: **Get It Done · Usage** | One row per day of token usage | `src/integrations/notion/usage-database.js` |
| Google Calendar | Reminders for timed tasks, the check-in event, approved events | `src/integrations/calendar/` |
| Gmail | Drafts you approved | `src/integrations/gmail/` |

## Capabilities the artifact uses

| Capability | Used for |
| --- | --- |
| `db` | Saving your tasks in `data/users/<your id>`, which only you can read. |
| `user` | Your first name for the greeting, and your id for private storage. |
| `dictation` | The mic next to Add: your speech arrives as text in the task box. The page never gets the sound. |
| `sample` | The Sorter, Doer and Checker. Each is a prompt to Claude that returns JSON. |
| `mcp` | **Gmail:** `create_draft`. **Google Calendar:** `create_event`, `update_event`, `list_events`, `delete_event`. **Notion:** `notion-create-database`, `notion-create-pages`, `notion-update-page`, `notion-query-data-sources`, `notion-fetch`, `notion-update-data-source`, `notion-delete-pages`. **Claude Code Remote:** `list_environments`, `create_trigger`, `fire_trigger` for the team's helpers. |

Opened outside claude.ai, for example on GitHub Pages, the page switches to **demo mode** (`src/features/demo-mode.js`): made-up sample tasks you can open and read, and nothing is saved or sent.
