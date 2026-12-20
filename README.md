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

![Get It Done: the greeting with the Notion, check-in and Team & usage chips, the add box, Up next, the three helpers, and the Today view with times, repeats, timers and a team suggestion](docs/screenshot-board.png)

![Team & usage: the mode (Saver, Balanced, Best), tokens today and over 7 days, usage by section with measured helpers and estimated Sorter, Doer and Checker, the tasks that used the most, and the team limits](docs/screenshot-usage.png)

<img src="docs/screenshot-team.png" alt="A finished team task: the Sorter's brief, two helpers marked Done with their measured tokens and Notion links, the Checker's note, the task's usage, and the combined report" width="380" align="right">

**A finished team task.** The Sorter's brief, each helper's part with its measured tokens and a link to its Notion row, the Checker's note, the task's usage (helpers measured, the rest estimated ±20%), and the combined report with sources.

<br clear="right">

![Waiting for your OK with a Gmail draft and a team suggestion (Send to team or Quick Doer instead), and What you got done with the weekly review, totals, the chart and the day-by-day list](docs/screenshot-history.png)

*Screenshots use made-up example tasks.*

## Features

- **Today view.** The app opens on one list of what's on today, timed tasks first in time order, with what you've finished below and a progress bar. **All piles** switches to the three piles.
- **Paste a whole list.** Each line becomes its own task.
- **Just remind me.** Tick it before adding, and simple tasks like "drink water" skip the Doer and Checker: they're sorted, dated and timed, then go straight onto your list with a reminder.
- **Your Google Calendar as tasks.** Click **Read my Calendar** at the top and tick **Add my Google Calendar events as tasks**. While the app is open it reads your calendar every 5 minutes and adds your own events for today and tomorrow (or the next 3 or 7 days) as tasks with their times, in **Only I can do it**, marked **From your Google Calendar** with an **Open in Calendar** link. They're already in Calendar, so the app makes no second reminder for them, and it never changes or deletes your events. Moving or renaming an event updates its task (unless you changed the task in the app); deleting the event removes its open task; a task you delete in the app isn't added again. The app's own reminders and check-ins, declined invitations, cancelled events and working-location entries are skipped. An event that's already on your list (for example added by Duet or Muse: same day and time, mostly the same words) isn't added again, and a row Muse or Duet adds for something already on your list is marked **Deleted in app** in Notion instead of becoming a second task. Nothing here uses Claude.
- **Muse, through Notion.** If you use Meta's Muse agent and it can reach your Notion, open a task and click **Hand to Muse**. The app sets the task's row in your Notion database to **Muse status: For Muse**. Muse sets **Muse working**, then **Done by Muse** with what it did in **Muse result** (the task shows as done with Muse's summary), or **Muse needs you** with a question, which shows under **Waiting for your OK** with an answer box (your answer goes back to Muse). **Take it back** clears it. Tasks Muse adds as rows with **Added by: Muse** go straight onto your list. For tasks that need Instagram, Facebook or WhatsApp, or an action with your own accounts (an order, a booking, a refund, a cancellation or a subscription change), the Sorter suggests Muse: the task waits under **Waiting for your OK** with **Hand to Muse** and **Keep it**. Nothing goes to Muse unless you click **Hand to Muse**. In **All piles**, the **Muse** filter shows every task handed to Muse or added by Muse; tasks Muse finished say **Done by Muse** and wait for you to read the result and tick them. The app only writes the Muse columns when you hand a task over, answer or take it back, so it never overwrites Muse. Muse acts with its own permissions, not the app's, so give it standing instructions to ask before sending, booking or paying for anything.
- **Claude Duet, through Notion.** Works the same way as Muse, with its own **Duet status** and **Duet result** columns: open a task and click **Hand to Duet**. Duet's questions show under **Waiting for your OK**, finished tasks say **Done by Duet**, and the **Duet** filter shows its tasks. The Sorter never suggests Duet: a task goes to Duet only when you click. A task the Sorter suggested for the team or for Muse also offers **Hand to Duet instead**. A task is with one agent at a time (take it back from one before handing it to the other).
- **Who should do it: the Sorter recommends, you choose.** For each task the Sorter picks the best fit and says why in one line: **the team** (research with current facts and sources; starts at once), **Muse** (Instagram, Facebook or WhatsApp), **Duet** (errands on websites or your own accounts: checking availability, quotes, forms, preparing bookings, orders, refunds or cancellations, never paying), or simply the quick Doer. When more than one fits, it picks the faster and more efficient one. A recommended task waits under **Waiting for your OK** with the recommended option first and the others beside it (**Send to team**, **Hand to Duet**, **Hand to Muse**, **Quick Doer instead** or **Keep it**). Nothing goes to the team, Muse or Duet until you click.
- **Day templates.** Save today's tasks as a named template, then add the whole set for today or tomorrow in one tap. Their reminders are set up too. **Edit** a template to rename it, change each task's name, time and pile, or add and remove tasks. Each task has its own **Just remind me** switch: on, it goes straight onto your list; off, the helpers work on it when you press Get it Done.
- **Timers.** Every open task has a **Timer**: 15 min, 30 min, 1 hour, 2 hours or your own minutes, and **Repeat** for things like "drink water every hour". When it ends, the page chimes, flashes the tab title and shows a pop-up with OK, 5 more min and Mark done. Running timers show on the task and in a Timers strip at the top. They only ring while the page is open, and they're kept in your browser, so a reload keeps them going.
- **Tomorrow.** Every open task has a Tomorrow button that moves it to the next day (a repeating task skips to its next repeat day).
- **Dictate.** Press the mic next to Add and speak your tasks. Say "next task" to start a new one. It uses Claude's own speech-to-text, in Chrome and the Claude desktop app.
- **Due dates.** Every task is due the day you add it, unless you write a deadline. Overdue tasks get a red tag.
- **Repeating tasks.** In a task's Edit form, pick a day in **Repeat until** and choose **Repeat on**: every day, weekdays, weekends, or the days you pick. Each day you tick it, that day is saved as done (in your history and Notion) and the task comes back the next day, until the last day. Missed days are skipped, so an unfinished repeating task moves to today. The Sorter also understands "every day till Friday". Each repeating task shows its streak (days in a row, counting only its repeat days), and the **↻ Repeating** filter adds dots for the last 7 days. That filter lists every repeating task in one place, including ones already done for today, which you can untick if you ticked them by mistake.
- **Google Calendar reminders.** A task with a time gets its own event, with pop-ups 15 minutes before and at the start. No guests are invited. Each task keeps exactly one event: changing its name, day or time moves that event, and retrying never adds a second one. A repeating task with a time gets one repeating event instead (daily, or only on its repeat days), with the same pop-ups every day until its last day. Reminders follow the task: a new name, day or time moves the same event; clearing the time or deleting the task deletes its reminder; for a repeating task, a new time, new days or an earlier end replaces its repeating reminder with one correct one, and stopping the repeat removes it. The app only ever deletes events it made itself, never your approved appointments.
- **Ask the Doer to delete reminders.** Add a task like "delete my dinner reminders" or "remove the old lunch reminder". The Doer gets a list of the events this app made in Google Calendar (never your own events), picks the ones you asked for and puts them in **Waiting for your OK**. Nothing is deleted until you click **Delete from Calendar**. A deleted reminder isn't added back unless you change that task's time or days.
- **Notion copy.** Every task is copied to a "Get It Done" database in your Notion, with its status, pile, life area, due date, minutes saved, your part and links to its Gmail draft and Calendar reminder. The agent's work becomes the page's text. Adds, edits, ticks and moves are copied over within seconds. It works both ways: every few minutes the app reads your rows back, so ticking Done, renaming, or changing a due date, time, pile or life area in Notion changes the task in the app (unless the app has its own unsent change to that task). A new row you add in Notion becomes a new task.
- **The team, for big tasks.** When a task needs real research or several parts (say, "research how the electric car market is doing in India"), the Sorter suggests the team and writes a brief. Nothing starts until you click **Send to team**.
  - **Doer (team manager):** splits the work into parts (2 at most by default), makes one row per part in a **Get It Done · Team work** database in Notion and starts one helper per part as a Claude scheduled task. When a helper sets its row to **Done**, the Doer checks for free (no Claude) that the part is complete: not empty, within the word limit, with dated figures and a Sources list. An incomplete part goes back to its helper once. Then the Doer combines the parts into a report.
  - **Helpers:** each researches its own part with a few web searches, writes short findings into its row, writes its **measured** token usage there, and sets **Status** to **Done**.
  - **Checker:** reviews the report against your task, the brief and the findings, and names only the parts that need fixing (1 fix round by default). Those helpers redo their part; only those parts are read again, and the Checker updates only the affected sections. A free code check flags any figure in the report that isn't in the findings.
  - **Done:** the report shows on the task and in its Notion page, and you get a Google Calendar pop-up, "Done and checked".
- **Team guardrails.** Helpers only research and write: they never send, post, share or publish anything, search the web with topic words only (never names, emails or other personal details), and touch only their own Notion row. Each helper sees only its own part and the brief. The Checker fails a report that contains personal details.
- **Modes.** In **Team & usage**, pick **Saver**, **Balanced** (default) or **Best**. The mode picks the model for each job (small and fast for simple work, larger only where it matters) and how much each helper may do: 2 searches and 200 words (Saver), 3 and 300 (Balanced), 5 and 400 (Best). The Sorter tags each task light, normal or heavy, and Saver skips the Checker for simple items that go to nobody else.
- **Team & usage.** Token usage by section (Sorter, Doer, Checker, helpers) for today and the last 7 days, the tasks that used the most, and your limits: helpers per task (2), fix rounds (1), team tasks per day (2), and **Pause the team**. Helpers are **measured**; the Sorter, Doer and Checker get no usage back from Claude, so they are **estimated (±20%)** from what is sent and received, and totals show as a range. Figures are "effective tokens": output counts about 5×, cache reads about 0.1× and cache writes about 2× a regular input token. Each task's Notion row gets usage columns, and a **Get It Done · Usage** database keeps one row per day (updated at most every 15 minutes). Your real Claude usage stays on claude.ai under Settings → Usage.
- **Check-in.** Click **Add check-in** next to the date, pick a time (9 pm by default) and which days: every day, weekdays, weekends, days you pick, or one particular date. The app adds one event to Google Calendar whose note lists what's still open that day, refreshed while the app is open. Click the **Check-in** chip any time to change it: a new time moves the same event, new days replace it with one for those days, so you never get two. **Turn off** removes it from Calendar.
- **Weekly review.** In What you got done, Claude reads your last 7 days and writes a short review: what you finished, which routines held up, what kept slipping, and a plan for next week.
- **Waiting for your OK.** Anything meant for another person lands here first. Approving an email only saves it as a **Gmail draft**. Nothing is ever sent.
- **Current piles.** The three piles show every open task, overdue ones included, plus finished tasks that are due today or later or were finished today. Older finished tasks stay in What you got done, with a "See your earlier finished tasks" link at the bottom of each pile.
- **Task cards.** Tick to complete, ↑ ↓ to reorder, Edit (name, date, time, pile, life area) and Open reminder, all on the card.
- **Up next.** Picks the most urgent task: soonest day, then the earliest timed task, then what needs you most. It updates every minute.
- **What you got done.** All tasks vs completed for today, this week, month or year, with a side-by-side column chart and a day-by-day list with each task's status. Unfinished tasks roll forward to today.
- **Saved and private.** Tasks are kept in your own private storage on claude.ai and follow you across devices.

## Make your own copy

Everything runs on **your own Claude account**. The helpers use your Claude plan, Gmail and Calendar use your own connections, and your tasks are stored privately for you. Nobody else, including whoever shared the app with you, can see them.

### What you need

- A claude.ai account where you can create artifacts.
- **Gmail**, **Google Calendar** and **Notion** connected in claude.ai (Settings → Connectors), if you want email drafts, reminders and the Notion copy. The rest works without them.

### Steps

1. Download [`index.html`](index.html) from this repository.
2. Start a new chat on claude.ai, attach `index.html`, and send this message:

   > Publish this file as an artifact exactly as it is, without changing the code. Give it these capabilities: `db`, `dictation`, `user` with scopes `["profile"]`, `sample`, and `mcp` with the servers `Gmail` (tool `create_draft`) and `Google Calendar` (tools `create_event`, `update_event`, `list_events` and `delete_event`) and `Notion` (tools `notion-create-pages`, `notion-update-page`, `notion-create-database` and `notion-query-data-sources`).

3. Open the artifact. The first time the helpers run or a reminder is added, Claude asks you to allow it. Say yes.
4. Add a few tasks and press **Get it Done**.
5. To copy your tasks to Notion, click **Copy tasks to Notion** next to the date. The app creates a private "Get It Done" database in your Notion and keeps it up to date from then on.

If you skip `mcp`, everything except Gmail drafts, Calendar reminders and the Notion copy still works.

## How it works

`index.html` is one self-contained page: HTML, CSS and JavaScript, plus Google Fonts. It doesn't use a build step or a server. It reaches Claude through the artifact runtime (`window.claude.use(...)`):

| Capability | Used for |
| --- | --- |
| `db` | Saving your tasks in `data/users/<your id>`, which only you can read. |
| `user` | Your first name for the greeting, and your id for private storage. |
| `dictation` | The mic next to Add: your speech arrives as text in the task box. The page never gets the sound. |
| `sample` | The Sorter, Doer and Checker. Each is a prompt to Claude that returns JSON. |
| `mcp` | `Gmail → create_draft` when you approve an email. `Google Calendar → create_event` for reminders and approved events, `update_event` to move that same event when you change a task's name, day or time, and `list_events` to find an event a dropped connection may already have made, so a retry never adds a second one, and to read your own events when **Read my Calendar** is on. `delete_event` removes a reminder the app made when you delete its task, clear its time, or change or stop a repeat, or when you approve a Doer task that deletes reminders (`list_events` gives the Doer the app's own events to choose from). `Notion → notion-create-database` once, when you click **Copy tasks to Notion**, then `notion-create-pages` and `notion-update-page` to keep each task's row up to date. `notion-query-data-sources` reads your rows back every few minutes, `notion-fetch` reads each helper's findings, and `notion-update-data-source` adds the usage columns to your tasks database once, and `notion-delete-pages` moves a task's row to Notion's Trash when you delete the task in the app (restore it from Trash if you need it; if Notion won't trash it, the row is marked **Deleted in app**). `Claude Code Remote → list_environments`, `create_trigger` and `fire_trigger` start the team's helpers as scheduled tasks. The database's ids are kept in a `_notion` record next to your tasks, templates in `_templates`, the check-in and calendar reading settings in `_settings` and the latest weekly review in `_review`, and the app's usage counts in `_usage`. |

Opened outside claude.ai, for example on GitHub Pages, the page switches to **demo mode**: it shows made-up sample tasks you can open and read, but you can't add, edit or complete anything, and the helpers don't run. Nothing is saved and nothing reaches Gmail or Calendar.

## Tests

The date, Up next and history logic lives in one block of `index.html` (`<script id="gid-logic">`), separate from the page code, so it can be tested without a browser. With Node 20 or newer:

```
npm test
```

The tests read that block straight out of `index.html`, so the app is still a single file you can publish as it is.

## Safety

- The helpers can only write. The prompts tell them never to claim they sent, booked, paid or called anything, and the Checker fails any answer that does.
- Emails are only ever saved as drafts. You send them yourself from Gmail.
- Calendar events are created with notifications turned off and no guests.
