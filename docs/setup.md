# Build your own copy

Step by step, from nothing to your own Get It Done running on your Claude account. Everything runs on **your** account: the helpers use your Claude plan, Gmail, Calendar and Notion use your own connections, and your tasks are stored privately for you. Nobody else, including whoever shared the app with you, can see them.

Each step after the first is optional. The app works on its own, and each connection adds more.

| Step | What you get | Needs |
| --- | --- | --- |
| [1. Publish the app](#1-publish-the-app) | Tasks, the Sorter, Doer and Checker, Today view, history, timers, templates | A claude.ai account that can create artifacts |
| [2. Connect Gmail and Calendar](#2-gmail-and-google-calendar-optional) | Email drafts, reminders, the check-in, Read my Calendar | Gmail and Google Calendar connectors |
| [3. Copy tasks to Notion](#3-notion-optional) | A Notion copy of your list, the team's work rows, usage by day | Notion connector |
| [4. Muse and Duet](#4-muse-and-duet-optional) | Hand tasks to outside agents | Step 3, plus the agent with access to your Notion |
| [5. The team](#5-the-team-optional) | Big research tasks split across helpers | Step 3, plus Claude Code on the web |
| [6. The iPhone widget](#6-the-iphone-widget-optional) | Today's tasks on your Home Screen and Lock Screen | Step 3, plus an iPhone or iPad with iOS 26.4 or later |

## 1. Publish the app

1. Download [`index.html`](../index.html) from this repository. It is the whole app in one file.
2. Start a new chat on claude.ai, attach `index.html`, and send this message:

   > Publish this file as an artifact exactly as it is, without changing the code. Give it these capabilities: `db`, `dictation`, `user` with scopes `["profile"]`, `sample`, and `mcp` with the servers `Gmail` (tool `create_draft`), `Google Calendar` (tools `create_event`, `update_event`, `list_events` and `delete_event`), `Notion` (tools `notion-create-pages`, `notion-update-page`, `notion-create-database`, `notion-query-data-sources`, `notion-fetch`, `notion-update-data-source` and `notion-delete-pages`) and `Claude Code Remote` (tools `list_environments`, `create_trigger` and `fire_trigger`).

3. Open the artifact. The first time the helpers run or a reminder is added, Claude asks you to allow it. Say yes.
4. Add a few tasks and press **Get it Done**.

If you leave out `mcp`, everything except Gmail, Calendar, Notion and the team still works. You can leave out any one server too; only the features that need it stop.

## 2. Gmail and Google Calendar (optional)

Connect **Gmail** and **Google Calendar** in claude.ai under Settings → Connectors.

- **Gmail** is only used to save drafts of emails you approve. The app never sends.
- **Calendar** gets a reminder for each task with a time (no guests, pop-ups 15 minutes before and at the start), the daily check-in, and events you approve. Turn on **Read my Calendar** in the app to add your own events as tasks; the app never changes or deletes your own events.

## 3. Notion (optional)

Connect **Notion** in claude.ai under Settings → Connectors, then click **Copy tasks to Notion** next to the date in the app.

**You don't need to create anything in Notion.** The app creates its databases and columns itself, and adds new columns when a feature needs them. For reference, or if you're building something similar, this is what it makes:

**Get It Done** (one row per task):

| Column | Type | Notes |
| --- | --- | --- |
| Task | Title | |
| Done | Checkbox | |
| Status | Select | New, Sorted, Doer working, Checking, Done by agent, Your turn, Needs your OK, Approved, Needs a look, Complete, Deleted in app |
| Pile | Select | Agent does it, We do it together, Only I can do it |
| Life area | Select | Work, Home, Family, Money, Health |
| Due, Completed on | Date | |
| Minutes saved, Task no | Number | |
| You wrote, Your part | Text | |
| Calendar reminder, Gmail draft | URL | |
| Sorter tokens (est.), Doer tokens (est.), Checker tokens (est.), Helper tokens (measured), Estimate margin ±20% | Number | Usage per task |
| Muse status | Select | For Muse, Muse working, Done by Muse, Muse needs you |
| Muse result | Text | |
| Duet status | Select | For Duet, Duet working, Done by Duet, Duet needs you |
| Duet result | Text | |
| Added by | Select | Muse, Duet |
| App ID | Text | The app's own id for the row. Leave it as it is. |

**Get It Done · Team work** (one row per helper part): Part (title), Status (Assigned, Done, Fix needed, Failed), Task, Task no, Part no, Round, Fix note, and the helper's measured usage: Requests, Input tokens, Cache writes, Cache reads, Output tokens.

**Get It Done · Usage** (one row per day): Day, Date, the estimated tokens for the Sorter, Doer, Checker and other calls, Helper tokens (measured), Estimate margin ±20%, Claude calls, Team tasks, Helper runs.

The exact definitions are in the code: `N_SCHEMA` in `src/logic/task-logic.js`, `P_SCHEMA` in `src/helpers/team.js` and `U_SCHEMA` in `src/integrations/notion/usage-database.js`.

The sync goes both ways. When you open the app or come back to it, and every few minutes while it's open, it reads your rows back: a change in Notion to a task's name, Done box, due date or time, pile or life area is copied into the app (unless the app has its own unsaved change to that task, which wins), and a new row becomes a new task. The Muse and Duet columns are how those agents answer.

## 4. Muse and Duet (optional)

Muse (Meta's agent) and Duet (a Claude agent) can each take tasks from your Notion database. They need their own access to your Notion. The app only talks to them through the columns above.

### How a hand-off works

1. You open a task in the app and click **Hand to Muse** (or **Hand to Duet**). The app sets **Muse status** to **For Muse** on that task's row.
2. The agent picks up rows marked **For Muse**, sets **Muse working**, and does the task.
3. When it's finished, it writes what it did in **Muse result** and sets **Done by Muse**. If it needs you, it writes the question in **Muse result** and sets **Muse needs you**. Your answer from the app goes back to the same row.
4. The agent can add new tasks by creating rows with **Added by: Muse**.

Duet works the same with its own columns. A task is with one agent at a time.

### A briefing to give each agent

Give the agent standing instructions like these (swap in Duet and its columns for Duet):

> You help with my Get It Done to-do list through my Notion database called "Get It Done".
> - Pick up rows where **Muse status** is **For Muse**. Set it to **Muse working** when you start.
> - When you finish, write a short summary of what you did in **Muse result** (with links if useful) and set **Muse status** to **Done by Muse**.
> - If you need me, write one clear question in **Muse result** and set **Muse status** to **Muse needs you**. Check the row again later for my answer.
> - To add a task for me, create a row with the task in **Task** and **Added by** set to **Muse**.
> - Only change the Muse status and Muse result columns on existing rows. Never edit the other columns, and never touch App ID.
> - Prepare everything up to the final step, then stop and ask me. Never book, pay or buy, send emails, messages or posts, submit forms, or share my personal details. If a task needs one of those, set **Muse needs you** and say what's ready and what's left for me.
> - Whenever a guardrail stops you, or you find something that crossed one, add a new row whose **Task** starts with `Guardrail:` followed by one sentence on what happened and where, with **Added by** set to **Muse**. Leave every other column empty.

### Guardrails

The agents act with their own permissions, so their limits live in their own instructions, not in this app. The rules this project uses:

- **Never** complete a booking or payment, send an email, message or post, submit a form, or share personal information. Prepare up to the final step and hand back.
- Don't touch the app's own Gmail drafts or Calendar events, and don't add tasks for calendar events (the app already does that from Read my Calendar).
- Edit only your own status and result columns on rows you were handed.
- When a guardrail stops a task, record it in the Notion database and set the task to **needs you**, so nothing is silently dropped.

### Guardrail alerts in the app

A row whose **Task** starts with `Guardrail:` is an alert, not a task. The app shows it in a red **Guardrail alert** box at the top of the page (and a toast), and keeps it away from the Sorter, Doer, Checker and team. **Dismiss** hides it and ticks the row's **Done** box in Notion, so it isn't raised again. Nothing else on the row is changed.

- The title must start with `Guardrail:`. Symbols in front (like ⚠️), `Guardrail alert:`, or a dash instead of the colon also work. "Review my guardrails" does not.
- Set **Added by** to the agent so the alert says who raised it. Leave **App ID** empty.
- The app reads Notion every few minutes while it's open, and when you come back to the page, so an alert shows within about three minutes.

The line to paste into Muse's and Duet's standing instructions (swap the name for Duet):

> Whenever a guardrail stops you, or you find something that crossed one, add a new row to my Notion database "Get It Done" whose Task starts with "Guardrail:" followed by one sentence on what happened and where, with Added by set to Muse. Leave every other column empty. If it was about an existing task, also set that task's Muse status to "Muse needs you" with what's ready and what's left for me.

## 5. The team (optional)

The team runs each helper as a Claude Code scheduled task, so it needs the **Claude Code Remote** server in the artifact's capabilities (step 1) and a Claude Code on the web environment: open [claude.ai/code](https://claude.ai/code) once so one exists. The app finds the environment itself.

In the app, open **Team & usage** to pick a mode (Saver, Balanced, Best) and set the limits: helpers per task (2), fix rounds (1), team tasks per day (2), or **Pause the team**. Helpers only research and write: they never send, post, share or publish anything, search with topic words only, and touch only their own Notion row.

## 6. The iPhone widget (optional)

See your tasks and tick them off from the Home Screen or Lock Screen. It needs step 3, because it reads the Notion copy. Steps: [widget/README.md](../widget/README.md).

## Changing the code

The app you publish is `index.html`, built from the parts in `src/`. To change it:

1. Edit the part you need in `src/` (see [architecture.md](architecture.md#repository-layout) for what's where).
2. Run `npm run build` to rebuild `index.html`.
3. Run `npm test` (Node 20 or newer).
4. Publish the new `index.html` again as in step 1, or ask Claude to update your existing artifact with it.
