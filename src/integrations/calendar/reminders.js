  /* ---------- Calendar reminders for tasks with a time ---------- */
  // Any task with a day and a clock time gets its own event in Google Calendar, with no guests.
  const remBusy = new Set(), remFailed = new Set();
  const STOP_CODES = new Set(["needs_reauth", "server_not_connected", "server_not_found", "not_granted", "consent_required", "approval_required", "rate_limited"]);
  const remPast = t => new Date(t.due + "T" + t.time + ":00").getTime() < Date.now();
  // The reminder in Calendar matches the task's day, time and name.
  const reminderSynced = t => !!t.reminderDone && t.reminderAt === t.due + " " + t.time &&
    (t.reminderTitle == null || t.reminderTitle === (t.title || t.text));
  // After the Doer deletes a task's reminder (with your OK), it isn't made again until you change the task's time or days.
  const remKey = t => t.repeatUntil ? ["r", t.time || "", t.repeatUntil, daysKey(t.repeatDays)].join("|") : [t.due || "", t.time || ""].join("|");
  const reminderOff = t => !!t.noReminder && t.noReminder === remKey(t);
  const needsReminder = t => t.fromCal || reminderOff(t) ? false : t.repeatUntil ? t.status !== "complete" && seriesNeeded(t) : !!(t.time && t.due) && t.status !== "complete" && !remPast(t) && !reminderSynced(t);
  function reminderInput(t) {
    const [hh, mm] = t.time.split(":").map(Number), m = Math.min(hh * 60 + mm + 30, 23 * 60 + 59);
    const end = two(Math.floor(m / 60)) + ":" + two(m % 60);
    return {
      summary: t.title || t.text,
      startTime: t.due + "T" + t.time + ":00", endTime: t.due + "T" + end + ":00",
      description: "Reminder from Get It Done. You wrote: " + t.text,
      notificationLevel: "NONE",
      overrideReminders: [{ method: "popup", minutes: 15 }, { method: "popup", minutes: 0 }]
    };
  }
  async function ensureReminder(t, manual) {
    t = tasks.get(t.id) || t;
    if (t.repeatUntil) return ensureSeries(t, manual);
    if (!needsReminder(t) || remBusy.has(t.id)) {
      if (manual && t.time && t.due && remPast(t) && !reminderSynced(t)) toast("That time has already passed, so the reminder wasn't " + (t.reminderDone ? "moved." : "added."));
      return "skip";
    }
    if (!mcp) { if (manual) toast("Calendar reminders only work when this page is open on claude.ai."); return "skip"; }
    const updating = !!t.reminderDone, id = t.id;
    // An old reminder whose id we never kept can't be moved from here; adding another would duplicate it.
    if (updating && !storedEventId(t, "reminder")) { if (manual) toast("The reminder is already in Google Calendar. Change it there."); return "skip"; }
    const want = { at: t.due + " " + t.time, title: t.title || t.text };
    remBusy.add(t.id); render();
    try {
      const r = await upsertEvent(t, "reminder", reminderInput(t));
      if (!r) return "skip";
      t = r.task;
      Object.assign(t, { reminderDone: true, reminderNote: "", reminderAt: want.at, reminderTitle: want.title });
      if (r.url) t.reminderUrl = r.url;
      save(t);
      if (manual) toast(updating ? "Reminder updated in Google Calendar." : "Reminder added to Google Calendar.");
      return "ok";
    } catch (e) {
      t = tasks.get(id); if (!t) return "error";
      remFailed.add(t.id);
      t.reminderNote = mcpMessage(e, "Google Calendar"); save(t);
      if (manual) toast(t.reminderNote);
      return (e && e.code) || "error";
    } finally {
      remBusy.delete(id); render();
    }
  }
  async function syncReminders() {
    const list = [...tasks.values()].filter(t => needsReminder(t) && !remFailed.has(t.id));
    if (!list.length || !mcp) return;
    let made = 0;
    for (const t of list) {
      if (ctl && ctl.signal.aborted) break;
      const r = await ensureReminder(t);
      if (r === "ok") made++;
      else if (STOP_CODES.has(r)) { toast(tasks.get(t.id)?.reminderNote || mcpMessage({ code: r }, "Google Calendar")); break; }
    }
    if (made) toast(plural(made, "reminder") + " saved in Google Calendar.");
  }

