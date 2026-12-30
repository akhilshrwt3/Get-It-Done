/* ---------- Task logic (pure, no page access) ----------
   Dates, Up next ranking and the history rollover. Everything takes "now" as an argument
   so tests/logic.test.js can run it in Node with a fixed clock. Keep this block free of DOM calls. */
(function (root) {
  const two = n => String(n).padStart(2, "0");
  const ymd = d => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

  // Whole days from today (local midnight) to a YYYY-MM-DD date. null when there's no valid date.
  function dueDays(due, now = new Date()) {
    if (!due || !DATE_RE.test(due)) return null;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((new Date(due + "T00:00:00") - today) / 864e5);
  }
  const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
  function dueText(due, now = new Date()) {
    const d = dueDays(due, now); if (d == null) return "";
    if (d < 0) return "Overdue by " + plural(-d, "day");
    if (d === 0) return "Due today";
    if (d === 1) return "Due tomorrow";
    const date = new Date(due + "T00:00:00");
    return "Due " + (d < 7 ? date.toLocaleDateString(undefined, { weekday: "long" }) : date.toLocaleDateString(undefined, { day: "numeric", month: "short" }));
  }

  // Lines typed or pasted into the add box, without list markers.
  function splitLines(raw) {
    return raw.split(/\n+/).map(s => s.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean);
  }
  // Takes the Sorter's due date and time when they're well formed. A written deadline replaces
  // the automatic "due the day you added it", but never one the person set.
  function applySorterDates(target, row) {
    if ((!target.due || target.dueAuto) && DATE_RE.test(String(row.due || ""))) { target.due = String(row.due); target.dueAuto = false; }
    if (!target.time && TIME_RE.test(String(row.time || ""))) target.time = String(row.time);
    if (!target.repeatUntil && DATE_RE.test(String(row.repeat_until || "")) && (!target.due || String(row.repeat_until) > target.due)) target.repeatUntil = String(row.repeat_until);
    if (target.repeatUntil && !target.repeatDays) { const days = parseRepeatDays(row.repeat_days); if (days) target.repeatDays = days; }
    return target;
  }
  // Older saved tasks have no due date: they're due the day they were added.
  function withDefaultDue(d) {
    if (!d.due && d.created) { d.due = ymd(new Date(d.created)); d.dueAuto = true; }
    return d;
  }

  /* Up next */
  const NEXT_RANK = { needs_ok: 0, flagged: 1, your_turn: 2, approved: 3, done: 4, queued: 5 };
  // Soonest day first; on that day timed tasks lead, earliest time first, and one whose time has passed
  // stays up next until you complete it. Then what needs you most, then your arrow order, then the task added first.
  function nextKey(t, now = new Date()) {
    const d = dueDays(t.due, now), urgent = d != null && d <= 1;
    const mins = t.time ? Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3, 5)) : null;
    const timed = urgent && mins != null;
    return [urgent ? 0 : 1, urgent ? d : 0, timed ? 0 : 1, timed ? mins : 0, NEXT_RANK[t.status],
      d == null ? 9999 : d, t.order ?? 1e9, t.num || 0];
  }
  function pickNext(list, busy, now = new Date()) {
    const arr = [...list];
    const keyed = arr.filter(t => t.status in NEXT_RANK && !(busy && busy.has(t.id)) && !restingRepeat(t, arr, now)).map(t => [nextKey(t, now), t]);
    keyed.sort(([x], [y]) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
    return keyed.length ? keyed[0][1] : null;
  }

  /* History and rollover */
  // A task counts as done only once you tick it complete, the same rule as the Done list.
  const doneTime = t => t.completedAt || t.finishedAt || t.created || 0;
  function periodStart(p, now = new Date()) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (p === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    if (p === "month") d.setDate(1);
    if (p === "year") { d.setMonth(0); d.setDate(1); }
    return d;
  }
  // A finished task belongs to the day you finished it. A task that isn't done yet belongs to today,
  // so anything left over from earlier days rolls forward until you tick it off.
  // An unfinished task due on a later day (like a repeating task you've already done today) isn't today's yet.
  const dayOf = (t, nowTs) => (t.status === "complete" ? doneTime(t) : (dueDays(t.due, new Date(nowTs)) ?? 0) > 0 ? -Infinity : nowTs);
  // A repeating task you've ticked off today waits, out of sight, for its next day.
  function restingRepeat(t, list, now = new Date()) {
    if (!t.repeatUntil || t.status === "complete" || (dueDays(t.due, now) ?? 0) <= 0) return false;
    const todayStart = periodStart("day", now).getTime();
    for (const c of list) if (c.repeatOf === t.id && c.status === "complete" && doneTime(c) >= todayStart) return true;
    return false;
  }
  // The tasks shown for a range: done (completed in it, newest first) and all (done plus everything unfinished).
  function historySets(list, start, nowTs) {
    const arr = [...list];
    const done = arr.filter(t => t.status === "complete" && doneTime(t) >= start).sort((a, b) => doneTime(b) - doneTime(a));
    const all = arr.filter(t => dayOf(t, nowTs) >= start);
    return { done, all };
  }

  // Notion copy: how a task becomes a row in the Get It Done database (see notionPush in the page script).
  const N_STATUS = { team_suggest: "Needs your OK", muse_suggest: "Needs your OK", duet_suggest: "Needs your OK", team: "Doer working", inbox: "New", queued: "Sorted", doing: "Doer working", checking: "Checking", done: "Done by agent",
    your_turn: "Your turn", needs_ok: "Needs your OK", approved: "Approved", flagged: "Needs a look", complete: "Complete" };
  const N_PILE = { agent: "Agent does it", together: "We do it together", me: "Only I can do it" };
  const N_DAY = /^\d{4}-\d{2}-\d{2}$/, N_TIME = /^\d{2}:\d{2}$/;
  const n2 = n => String(n).padStart(2, "0");
  function nOffset(iso) { const m = -new Date(iso).getTimezoneOffset(), a = Math.abs(m); return (m >= 0 ? "+" : "-") + n2(Math.floor(a / 60)) + ":" + n2(a % 60); }
  function nDay(ms) { const d = new Date(ms); return d.getFullYear() + "-" + n2(d.getMonth() + 1) + "-" + n2(d.getDate()); }
  function notionProps(t) {
    const p = {
      "Task": String(t.title || t.text || "Untitled").slice(0, 200),
      "Done": t.status === "complete" ? "__YES__" : "__NO__",
      "Status": N_STATUS[t.status] || "New",
      "Pile": N_PILE[t.pile] || null,
      "Life area": t.area ? t.area[0].toUpperCase() + t.area.slice(1) : null,
      "Minutes saved": Number(t.minutes) || 0,
      "You wrote": String(t.text || "").slice(0, 1900),
      "Your part": String(t.yourPart || "").slice(0, 1900),
      "Calendar reminder": t.reminderUrl || null,
      "Gmail draft": t.gmailUrl || null,
      "Task no": Number(t.num) || 0,
      "App ID": t.id
    };
    if (t.due && N_DAY.test(t.due)) {
      const timed = N_TIME.test(t.time || ""), iso = t.due + "T" + (timed ? t.time : "00:00") + ":00";
      p["date:Due:start"] = timed ? iso + nOffset(iso) : t.due;
      p["date:Due:is_datetime"] = timed ? 1 : 0;
    } else p["date:Due:start"] = null;
    if (t.status === "complete" && t.completedAt) { p["date:Completed on:start"] = nDay(t.completedAt); p["date:Completed on:is_datetime"] = 0; }
    else p["date:Completed on:start"] = null;
    return p;
  }
  // The page body in Notion is the agent's work for the task.
  function notionBody(t) { return String(t.result || "").replace(/</g, "‹").replace(/>/g, "›").trim(); }
  function nHash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + "." + s.length; }
  const N_SCHEMA = `CREATE TABLE ("Task" TITLE, "Done" CHECKBOX, "Status" SELECT('New':gray, 'Sorted':gray, 'Doer working':blue, 'Checking':blue, 'Done by agent':green, 'Your turn':pink, 'Needs your OK':orange, 'Approved':yellow, 'Needs a look':red, 'Complete':green, 'Deleted in app':gray), "Pile" SELECT('Agent does it':yellow, 'We do it together':green, 'Only I can do it':pink), "Life area" SELECT('Work':blue, 'Home':brown, 'Family':purple, 'Money':green, 'Health':red), "Due" DATE, "Completed on" DATE, "Minutes saved" NUMBER, "You wrote" RICH_TEXT, "Your part" RICH_TEXT, "Calendar reminder" URL, "Gmail draft" URL, "Task no" NUMBER, "Sorter tokens (est.)" NUMBER, "Doer tokens (est.)" NUMBER, "Checker tokens (est.)" NUMBER, "Helper tokens (measured)" NUMBER, "Estimate margin ±20%" NUMBER, "Muse status" SELECT('For Muse':purple, 'Muse working':blue, 'Done by Muse':green, 'Muse needs you':orange), "Muse result" RICH_TEXT, "Duet status" SELECT('For Duet':purple, 'Duet working':blue, 'Done by Duet':green, 'Duet needs you':orange), "Duet result" RICH_TEXT, "Added by" SELECT('Muse':purple, 'Duet':blue), "App ID" RICH_TEXT COMMENT 'Used by Get It Done to keep this row in sync. Please leave it as it is.')`;

  /* Repeats: which weekdays a task repeats on (0 = Sunday … 6 = Saturday; empty or missing = every day). */
  const WEEKDAYS = [1, 2, 3, 4, 5], WEEKENDS = [0, 6];
  const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function dayPlus(day, n) { const d = new Date(day + "T00:00:00"); d.setDate(d.getDate() + n); return ymd(d); }
  function cleanDays(days) {
    const out = [...new Set((Array.isArray(days) ? days : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b);
    return out.length && out.length < 7 ? out : null;
  }
  // What the Sorter may say: "", "daily", "weekdays", "weekends" or day names like "mon,wed,fri".
  function parseRepeatDays(v) {
    const s = String(v || "").toLowerCase().trim();
    if (!s || s === "daily" || s === "every day") return null;
    if (s === "weekdays") return WEEKDAYS.slice();
    if (s === "weekends") return WEEKENDS.slice();
    return cleanDays(s.split(/[\s,]+/).map(w => DAY_SHORT.findIndex(d => w.startsWith(d.toLowerCase()))));
  }
  const repeatsOn = (day, days) => { const d = cleanDays(days); return !d || d.includes(new Date(day + "T00:00:00").getDay()); };
  // The first day on or after `from` that the task repeats on, up to `until`; null when there is none.
  function nextRepeatDay(from, days, until) {
    for (let i = 0; i < 7; i++) { const d = dayPlus(from, i); if (until && d > until) return null; if (repeatsOn(d, days)) return d; }
    return null;
  }
  function repeatLabel(days) {
    const d = cleanDays(days);
    if (!d) return "Daily";
    if (d.join() === WEEKDAYS.join()) return "Weekdays";
    if (d.join() === WEEKENDS.join()) return "Weekends";
    return d.map(n => DAY_SHORT[n]).join(", ");
  }
  function rruleFor(days, untilStamp) {
    const d = cleanDays(days);
    return (d ? "RRULE:FREQ=WEEKLY;BYDAY=" + d.map(n => DAY_CODES[n]).join(",") : "RRULE:FREQ=DAILY") + (untilStamp ? ";UNTIL=" + untilStamp : "");
  }
  // Streak: scheduled days in a row, up to today, that have a finished day saved. Today counts once it's
  // done, and doesn't break the streak while it's still open. `last7` is oldest → today: done, missed, today or off.
  function repeatStreak(parent, list, now = new Date()) {
    const done = new Set([...list].filter(c => c.repeatOf === parent.id && c.status === "complete" && c.due).map(c => c.due));
    const today = ymd(now), first = parent.created ? ymd(new Date(parent.created)) : today;
    let streak = 0;
    for (let d = today, i = 0; i < 400 && d >= first; d = dayPlus(d, -1), i++) {
      if (!repeatsOn(d, parent.repeatDays)) continue;
      if (done.has(d)) streak++;
      else if (d === today) continue;
      else break;
    }
    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const d = dayPlus(today, -i);
      last7.push({ day: d, state: d < first || !repeatsOn(d, parent.repeatDays) ? "off" : done.has(d) ? "done" : d === today ? "today" : "missed" });
    }
    return { streak, last7 };
  }
  // Notion → app: a row as the app's own fields, in local time, so it can be compared with what was sent.
  const N_PILE_BACK = { "Agent does it": "agent", "We do it together": "together", "Only I can do it": "me" };
  function notionFields(row) {
    if (!row) return null;
    const start = row["date:Due:start"], timed = Number(row["date:Due:is_datetime"]) === 1;
    let due = "", time = "";
    if (start) {
      if (timed) { const d = new Date(start); if (!isNaN(d)) { due = ymd(d); time = two(d.getHours()) + ":" + two(d.getMinutes()); } }
      else due = String(start).slice(0, 10);
    }
    const area = String(row["Life area"] || "").toLowerCase();
    return { title: String(row["Task"] || "").trim(), done: row["Done"] === "__YES__" || row["Done"] === true, due, time,
      pile: N_PILE_BACK[row["Pile"]] || "", area };
  }
  const sameNotion = (a, b) => !!a && !!b && a.title === b.title && a.done === b.done && a.due === b.due && a.time === b.time && a.pile === b.pile && a.area === b.area;

  /* Guardrail alerts: Muse or Duet adds a Notion row whose Task starts with "Guardrail:" when it stops at a step
     only you may take (booking, paying, sending, submitting a form, sharing your details). Such a row is an alert,
     never a task. Leading symbols (like ⚠️) and "Guardrail alert:" or a dash instead of the colon are fine. */
  const GUARD_RE = /^[^A-Za-z0-9]*guardrail(?:\s+alert)?\s*[:\-\u2013\u2014]\s*([\s\S]*)$/i;
  // The alert's text, or null when the title isn't a guardrail alert.
  function guardrailText(title) {
    const m = String(title || "").trim().match(GUARD_RE);
    return m ? (m[1].trim() || "No details given. Open the row in Notion.") : null;
  }
  // Adds an alert once per Notion row, newest first, keeping the last 50 (open alerts are never dropped).
  function addGuardrail(list, alert) {
    const arr = Array.isArray(list) ? list : [];
    if (!alert || !alert.pid || arr.some(a => a.pid === alert.pid)) return arr;
    const all = [alert, ...arr], open = all.filter(a => !a.dismissedAt), old = all.filter(a => a.dismissedAt);
    return [...open, ...old.slice(0, Math.max(0, 50 - open.length))].sort((a, b) => (b.at || 0) - (a.at || 0));
  }
  const openGuardrails = list => (Array.isArray(list) ? list : []).filter(a => a && !a.dismissedAt);

  // Every save is stamped with rev: { tab, n } (n counts this page's saves of the task). Storage sends each save back a
  // moment later, and by then the task here can be newer, so taking an old copy back would undo what came after it.
  // Says whether to skip a copy that arrived: our own saves are skipped, except the newest one when another
  // device's copy came in between, because ours is then the one that was stored last.
  function skipOwnCopy(incoming, current, tab, latest) {
    const r = incoming && incoming.rev;
    if (!r || r.tab !== tab) return false;
    if (r.n < latest) return true;
    return !!(current && current.rev && current.rev.tab === tab);
  }

  root.GidLogic = { two, ymd, DATE_RE, TIME_RE, dueDays, dueText, splitLines, applySorterDates, withDefaultDue,
    NEXT_RANK, nextKey, pickNext, doneTime, periodStart, dayOf, historySets, restingRepeat,
    dayPlus, cleanDays, parseRepeatDays, repeatsOn, nextRepeatDay, repeatLabel, rruleFor, repeatStreak, notionFields, sameNotion,
    N_SCHEMA, notionProps, notionBody, nHash, WEEKDAYS, WEEKENDS, DAY_SHORT, guardrailText, addGuardrail, openGuardrails, skipOwnCopy };
})(typeof window !== "undefined" ? window : globalThis);
