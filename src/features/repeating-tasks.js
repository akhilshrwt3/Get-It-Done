  /* ---------- Repeating tasks ---------- */
  // A task can repeat every day until a day you pick. Ticking it records that day as done (a finished
  // copy goes to your history and Notion) and moves the task to the next day; the last day completes it.
  // A repeating task with a time gets ONE daily repeating event in Google Calendar, so every day has a
  // reminder without adding them one by one. Missed days are skipped: an open repeating task rolls forward to today.
  const serBusy = new Set();
  function addDays(day, n) { const d = new Date(day + "T00:00:00"); d.setDate(d.getDate() + n); return ymd(d); }
  function shortDay(day) { return new Date(day + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); }
  const repeatsAfterToday = t => !!(t.repeatUntil && t.due && nextRepeatDay(dayPlus(t.due, 1), t.repeatDays, t.repeatUntil));
  const daysKey = days => (cleanDays(days) || []).join(",");
  const sameSeriesRule = t => t.seriesTime === t.time && (t.seriesDays || "") === daysKey(t.repeatDays);
  function seriesNeeded(t) { return !!(t.repeatUntil && t.time && t.due && !(t.seriesUntil === t.repeatUntil && sameSeriesRule(t))); }
  // RRULE wants UNTIL in UTC: the end of the last day where the person is.
  function untilStamp(day) { return new Date(day + "T23:59:59").toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
  async function ensureSeries(t, manual) {
    if (t.status === "complete" || serBusy.has(t.id)) return "skip";
    if (!t.time) {
      if (seriesPartsOf(t).length && mcp) { try { save(await dropSeries(t)); } catch (e) {} }
      if (manual) toast("Add a time to get a repeating reminder in Google Calendar.");
      return "skip";
    }
    if (!seriesNeeded(t)) return "skip";
    if (!mcp) { if (manual) toast("Calendar reminders only work when this page is open on claude.ai."); return "skip"; }
    serBusy.add(t.id); render();
    try {
      // Pushing the end day out only adds the missing days. Anything else (a new time, new days, an earlier end)
      // replaces the old repeating reminder with one correct one, so there's never a second set.
      const parts = seriesPartsOf(t);
      const extend = parts.length > 0 && sameSeriesRule(t) && t.seriesUntil && t.repeatUntil > t.seriesUntil;
      let from;
      if (extend) from = addDays(t.seriesUntil, 1);
      else {
        if (parts.length) t = await dropSeries(t);
        const single = oneOffReminderId(t);
        if (single) { await deleteEvent(single); clearReminderFields(t); }
        from = t.due;
      }
      from = nextRepeatDay(from, t.repeatDays, t.repeatUntil);
      const cur0 = tasks.get(t.id) || t;
      if (!from) { Object.assign(cur0, { seriesUntil: t.repeatUntil, seriesTime: t.time, seriesDays: daysKey(t.repeatDays) }); serBusy.delete(t.id); save(cur0); return "skip"; }
      const [hh, mm] = t.time.split(":").map(Number), m = Math.min(hh * 60 + mm + 30, 23 * 60 + 59);
      const end = two(Math.floor(m / 60)) + ":" + two(m % 60);
      const r = await mcp.callTool("Google Calendar", "create_event", {
        summary: t.title || t.text,
        startTime: from + "T" + t.time + ":00", endTime: from + "T" + end + ":00",
        description: repeatLabel(t.repeatDays) + " reminder from Get It Done, until " + shortDay(t.repeatUntil) + ". You wrote: " + t.text,
        notificationLevel: "NONE",
        recurrenceData: [rruleFor(t.repeatDays, untilStamp(t.repeatUntil))],
        overrideReminders: [{ method: "popup", minutes: 15 }, { method: "popup", minutes: 0 }]
      });
      const pl = (r && r.payload) || {};
      const url = eventLink(pl), id = eventIdOf(pl);
      const cur = tasks.get(t.id) || t;
      Object.assign(cur, { seriesParts: [...(extend ? parts : []), { id, from }], seriesUntil: t.repeatUntil, seriesTime: t.time, seriesDays: daysKey(t.repeatDays),
        seriesUrl: url || "", reminderUrl: url || cur.reminderUrl || "", reminderEventId: "", reminderDone: true, reminderNote: "", reminderAt: from + " " + t.time });
      serBusy.delete(t.id); save(cur);
      if (manual) toast(extend ? "Reminders extended to " + shortDay(t.repeatUntil) + "." : parts.length ? "Repeating reminder updated in Google Calendar." : repeatLabel(t.repeatDays) + " reminders added to Google Calendar until " + shortDay(t.repeatUntil) + ".");
      return "ok";
    } catch (e) {
      serBusy.delete(t.id); remFailed.add(t.id);
      const cur = tasks.get(t.id) || t;
      cur.reminderNote = mcpMessage(e, "Google Calendar"); save(cur);
      if (manual) toast(cur.reminderNote);
      return (e && e.code) || "error";
    }
  }
  // Unticking a repeating task that's done for today: today's finished copy goes, and the task is back for today.
  function undoRepeatDay(t) {
    const todayStart = periodStart("day").getTime();
    const copy = [...tasks.values()].find(c => c.repeatOf === t.id && c.status === "complete" && doneTime(c) >= todayStart);
    if (copy) remove(copy);
    t.due = copy && copy.due ? copy.due : ymd(new Date());
    save(t);
    toast("Back on today's list.");
  }
  function finishRepeatDay(t) {
    const day = t.due, now = Date.now();
    const copy = Object.assign({}, t, { id: uid(), num: nextNum(), status: "complete", completedAt: now, prevStatus: t.status, repeatOf: t.id, due: day });
    for (const k of ["repeatUntil", "notionId", "notionUrl", "notionSig", "notionBody", "reminderDone", "reminderAt", "reminderUrl", "reminderNote",
      "seriesUntil", "seriesTime", "seriesUrl", "order", "reminderEventId", "reminderPending", "reminderTitle"]) delete copy[k];
    save(copy);
    const today = ymd(new Date());
    let from = addDays(day, 1);
    if (from < today) from = today;
    t.due = nextRepeatDay(from, t.repeatDays, t.repeatUntil) || t.repeatUntil;
    t.dueAuto = false;
    save(t);
    toast("Done for " + shortDay(day) + ". It's back on " + shortDay(t.due) + ".");
  }
  let rolledFor = "";
  function rollRepeats() {
    const today = ymd(new Date());
    if (rolledFor === today || !col) return;
    rolledFor = today;
    for (const t of tasks.values()) {
      if (!t.repeatUntil || t.status === "complete" || busy.has(t.id) || !t.due || t.due >= today || today > t.repeatUntil) continue;
      const next = nextRepeatDay(today, t.repeatDays, t.repeatUntil);
      if (next) { t.due = next; save(t); }
    }
  }
  function streakChip(t) {
    if (!t.repeatUntil || t.repeatOf) return null;
    const { streak } = repeatStreak(t, tasks.values());
    return streak >= 2 ? h("span", { class: "due streak", title: "Days in a row you've done it, counting only its repeat days", text: streak + "-day streak" }) : null;
  }
  function weekDots(t) {
    if (!t.repeatUntil || t.repeatOf) return null;
    const { last7 } = repeatStreak(t, tasks.values());
    const say = { done: "done", missed: "missed", today: "today, not done yet", off: "not a repeat day" };
    return h("span", { class: "week7", title: "Last 7 days, oldest first" },
      last7.map(x => h("i", { class: x.state, title: shortDay(x.day) + ": " + say[x.state], "aria-label": shortDay(x.day) + ": " + say[x.state] })));
  }
  // Tomorrow: move a task to its next day without editing it. A repeating task skips to its next repeat day.
  function snooze(t) {
    const tomorrow = dayPlus(ymd(new Date()), 1);
    let to = tomorrow;
    if (t.repeatUntil) {
      to = nextRepeatDay(tomorrow, t.repeatDays, t.repeatUntil);
      if (!to) { toast("That was its last repeat day. Tick it or change its end day."); return; }
    }
    t.due = to; t.dueAuto = false; save(t); render(true);
    toast("Moved to " + shortDay(to) + ".");
    if (!t.repeatUntil && t.time && needsReminder(t)) ensureReminder(t, true);
  }
  function repeatChip(t) {
    if (!t.repeatUntil || t.status === "complete") return null;
    const label = repeatLabel(t.repeatDays);
    return h("span", { class: "due rep", title: "Repeats " + (label === "Daily" ? "every day" : "on " + label.toLowerCase()) + ". Tick it each time; it comes back on its next day until " + shortDay(t.repeatUntil) + ".",
      text: "↻ " + label + " until " + shortDay(t.repeatUntil) });
  }

  function reminderWhen(t) {
    const d = new Date(t.due + "T00:00:00");
    return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) + ", " + t.time;
  }

