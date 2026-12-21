  /* ---------- Deleting reminders through the Doer ---------- */
  // A task like "delete my dinner reminders" gives the Doer a list of the events this app made in
  // Google Calendar (never your own events). It picks the ones you asked for; nothing is deleted until you approve.
  const REMOVE_ASK = /\b(delete|remove|cancel|clear|erase|drop|get rid|turn off|switch off|stop)\b/i;
  const CAL_WORD = /\b(reminders?|calendar|events?|check-?in|alarms?|notifications?)\b/i;
  const wantsRemoval = t => { const s = (t.title || "") + " " + (t.text || ""); return REMOVE_ASK.test(s) && CAL_WORD.test(s); };
  const fromApp = e => /Get It Done/.test(String(e.description || "")) || /^Get It Done:/.test(String(e.summary || ""));
  function startOf(e) { const s = e && e.start; return (s && (s.dateTime || s.date)) || ""; }
  function whenOf(st, withDay) {
    const d = new Date(st); if (isNaN(d)) return "";
    const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    return /T/.test(st) ? (withDay ? day + ", " : "") + two(d.getHours()) + ":" + two(d.getMinutes()) : (withDay ? day + ", all day" : "all day");
  }
  async function appEvents() {
    const today = ymd(new Date()), groups = new Map();
    let token = "";
    for (let page = 0; page < 6; page++) {
      const input = { fullText: "Get It Done", startTime: addDays(today, -30) + "T00:00:00", endTime: addDays(today, 120) + "T00:00:00", pageSize: 250, orderBy: "startTime" };
      if (token) input.pageToken = token;
      const p = nParse(await mcp.callTool("Google Calendar", "list_events", input)).obj || {};
      const list = (Array.isArray(p) ? p : p.events || p.items || []).filter(e => e && typeof e === "object" && fromApp(e));
      for (const e of list) {
        const id = (typeof e.recurringEventId === "string" && e.recurringEventId) || eventIdOf(e), st = startOf(e);
        if (!id) continue;
        const g = groups.get(id);
        if (g) { g.last = st; g.count++; }
        else groups.set(id, { id, title: cleanText(String(e.summary || ""), 120) || "Reminder", first: st, last: st, count: 1, repeating: !!e.recurringEventId || Array.isArray(e.recurrence) });
      }
      token = !Array.isArray(p) && typeof p.nextPageToken === "string" ? p.nextPageToken : "";
      if (!token) break;
    }
    return [...groups.values()].slice(0, 80).map((g, i) => Object.assign(g, { ref: "e" + (i + 1),
      when: g.repeating ? "repeats at " + whenOf(g.first) + ", " + whenOf(g.first, true).split(",")[0] + " to " + whenOf(g.last, true).split(",")[0] : whenOf(g.first, true),
      past: !g.repeating && new Date(g.first).getTime() < Date.now() }));
  }
  async function calendarListFor(t) {
    if (!wantsRemoval(t)) return { list: [], text: "" };
    const rule = `- Only if the task asks to delete, remove or cancel reminders or calendar events, add "remove": ["e1", ...] with the refs of the ones the person asked for, and list them by name and time in result. Use only refs from the list below. Removing a repeating one removes all of its days. If none match, leave out "remove" and say so in result. Don't say they are deleted: the person approves first, then the app deletes them.
`;
    if (!mcp) return { list: [], text: rule + "The app can't read Google Calendar right now, so leave out \"remove\" and say the page must be open on claude.ai.\n" };
    try {
      const list = await appEvents();
      const rows = list.map(g => ({ ref: g.ref, title: g.title, when: g.when, past: g.past }));
      return { list, text: rule + "Reminders this app made in Google Calendar (only these can be removed; your own events are never listed):\n" + (rows.length ? JSON.stringify(rows) : "none") + "\n" };
    } catch (e) {
      return { list: [], text: rule + "The app couldn't read Google Calendar just now (" + mcpMessage(e, "Google Calendar") + "), so leave out \"remove\" and say that in result.\n" };
    }
  }
  function cleanRemove(refs, list) {
    if (!Array.isArray(refs) || !list.length) return null;
    const by = new Map(list.map(g => [g.ref, g])), out = [], seen = new Set();
    for (const r of refs) { const g = by.get(String(r)); if (g && !seen.has(g.id)) { seen.add(g.id); out.push({ id: g.id, title: g.title, when: g.when, repeating: g.repeating }); } }
    return out.length ? out : null;
  }
  // Deletes the approved reminders, then makes sure the app doesn't add them back.
  async function removeReminders(t) {
    const done = new Set(t.removedIds || []);
    let err = null;
    for (const x of t.remove) {
      if (done.has(x.id)) continue;
      try { await deleteEvent(x.id); done.add(x.id); } catch (e) { err = e; if (STOP_CODES.has(e && e.code)) break; }
    }
    const cur = tasks.get(t.id) || t;
    cur.removedIds = [...done];
    afterRemoval(done);
    if (err) { save(cur); return { ok: false, msg: (done.size ? done.size + " deleted, but " : "") + mcpMessage(err, "Google Calendar").replace("couldn't save it", "couldn't delete some of them") }; }
    cur.removeDone = true; save(cur);
    return { ok: true, count: done.size };
  }
  function afterRemoval(ids) {
    if (!ids.size) return;
    for (const x of [...tasks.values()]) {
      let changed = false;
      const parts = seriesPartsOf(x);
      if (parts.some(p => ids.has(p.id))) {
        const pointed = !x.reminderEventId || parts.some(p => p.id === idFromLink(x.reminderUrl));
        clearSeriesFields(x); if (pointed) clearReminderFields(x);
        changed = true;
      }
      const one = oneOffReminderId(x) || storedEventId(x, "reminder");
      if (one && ids.has(one)) { clearReminderFields(x); changed = true; }
      if (changed && x.time) x.noReminder = remKey(x);
      const cid = storedEventId(x, "calendar");
      if (cid && ids.has(cid)) { x.calendarUrl = ""; x.calendarEventId = ""; changed = true; }
      if (changed) save(x);
    }
    const ck = settings.checkin;
    if (ck && ck.eventId && ids.has(ck.eventId)) { saveSettings({ checkin: null }); renderCheckin(); }
  }

