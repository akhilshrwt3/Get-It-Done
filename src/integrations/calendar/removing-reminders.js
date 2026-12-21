  /* ---------- Removing a task's Calendar reminders ---------- */
  // Only events the app made for the task: its one-off reminder and its repeating reminder (one or more parts,
  // since pushing the end day out adds a part). Approved appointments are never deleted.
  function seriesPartsOf(t) {
    const parts = Array.isArray(t.seriesParts) ? t.seriesParts.filter(p => p && p.id) : [];
    const legacy = idFromLink(t.seriesUrl);
    if (legacy && !parts.some(p => p.id === legacy)) parts.push({ id: legacy });
    return parts;
  }
  function oneOffReminderId(t) {
    if (t.reminderEventId) return t.reminderEventId;
    if (!t.reminderDone || !t.reminderUrl) return "";
    const id = idFromLink(t.reminderUrl);
    return id && !seriesPartsOf(t).some(p => p.id === id) ? id : "";
  }
  async function deleteEvent(id) {
    try { await mcp.callTool("Google Calendar", "delete_event", { eventId: id, notificationLevel: "NONE" }); return true; }
    catch (e) {
      // Already gone (deleted by hand in Calendar) counts as done.
      if (e && (e.code === "not_found" || /not.?found|404|deleted/i.test(String(e.message || "")))) return true;
      throw e;
    }
  }
  const clearReminderFields = t => Object.assign(t, { reminderDone: false, reminderUrl: "", reminderAt: "", reminderEventId: "", reminderTitle: null, reminderPending: null, reminderNote: "" });
  const clearSeriesFields = t => Object.assign(t, { seriesParts: [], seriesUrl: "", seriesUntil: "", seriesTime: "", seriesDays: "" });
  // Deletes the task's repeating reminder; its reminder fields go too when they pointed at it.
  async function dropSeries(t) {
    const parts = seriesPartsOf(t);
    for (const p of parts) await deleteEvent(p.id);
    const cur = tasks.get(t.id) || t;
    const pointed = !cur.reminderEventId || parts.some(p => p.id === idFromLink(cur.reminderUrl));
    clearSeriesFields(cur); if (pointed) clearReminderFields(cur);
    return cur;
  }
  async function clearReminder(t, manual) {
    const id = oneOffReminderId(t);
    if (!id) return;
    if (!mcp) { if (manual) toast("Saved. Open this page on claude.ai to remove its Calendar reminder too."); return; }
    try {
      await deleteEvent(id);
      const cur = tasks.get(t.id) || t; clearReminderFields(cur); save(cur);
      if (manual) toast("Saved. Its reminder was removed from Google Calendar.");
    } catch (e) { if (manual) toast("Saved, but " + mcpMessage(e, "Google Calendar").replace(/^Google Calendar /, "Google Calendar ")); }
  }
  // When a task is deleted, the reminders the app made for it go with it.
  async function deleteTaskEvents(t) {
    if (!mcp || demo) return;
    const ids = [oneOffReminderId(t), ...seriesPartsOf(t).map(p => p.id)].filter(Boolean);
    if (!ids.length) return;
    let ok = 0;
    for (const id of [...new Set(ids)]) { try { if (await deleteEvent(id)) ok++; } catch (e) {} }
    toast(ok === ids.length ? "Its reminder was removed from Google Calendar too." : "Some of its Calendar reminders couldn't be removed. Delete them in Google Calendar.");
  }

