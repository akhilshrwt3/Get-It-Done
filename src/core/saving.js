  /* ---------- Saving ---------- */
  function save(t, fromNotion) {
    if (demo) { readOnly(); render(true); return; }
    tasks.set(t.id, t);
    render();
    if (!col) return;
    if (!fromNotion) notionQueue(t.id);
    const n = (saveCount.get(t.id) || 0) + 1; saveCount.set(t.id, n); t.rev = { tab: TAB, n };
    const body = JSON.parse(JSON.stringify(t));
    const prev = writes.get(t.id) || Promise.resolve();
    const p = prev.then(() => col.doc(t.id).set(body)).catch(e => {
      if (e && e.code === "quota_exceeded") toast("Storage is full. Delete some finished tasks.");
      else if (e && e.code !== "revoked") toast("Couldn't save that change. It will try again on the next change.");
    });
    writes.set(t.id, p);
  }
  function remove(t, keepEvent) {
    if (demo) { readOnly(); return; }
    tasks.delete(t.id); render();
    saveCount.set(t.id, (saveCount.get(t.id) || 0) + 1); // so a late copy of an earlier save can't bring it back
    // A task you delete that came from your calendar isn't added again; the event itself stays in Calendar.
    if (t.fromCal && t.fromCal.id && !keepEvent) { const c = calCfg(); saveSettings({ calImport: Object.assign({}, c, { ignore: [...(c.ignore || []).filter(x => x !== t.fromCal.id), t.fromCal.id].slice(-300) }) }); }
    if (!col) return;
    nQueue.delete(t.id);
    if (!t.repeatOf) deleteTaskEvents(t);
    // Deleting here moves the task's row to Notion's Trash (you can restore it from there), so Muse, Duet and
    // your calendar can add the same thing again later. If Notion won't trash it, the row is marked instead.
    if (notionCfg && mcp && t.notionId) mcp.callTool("Notion", "notion-delete-pages", { page_ids: [t.notionId], user_confirmed: true })
      .catch(() => mcp.callTool("Notion", "notion-update-page", { page_id: t.notionId, command: "update_properties", properties: { "Status": "Deleted in app", "Done": "__NO__" } }).catch(() => {}));
    const prev = writes.get(t.id) || Promise.resolve();
    writes.set(t.id, prev.then(() => col.doc(t.id).delete()).catch(() => toast("Couldn't delete that task.")));
  }
  function nextNum() { let m = 0; for (const t of tasks.values()) m = Math.max(m, t.num || 0); return m + 1; }
  function newTask(text) {
    return { id: uid(), num: nextNum(), text, title: text, pile: null, area: null, status: "inbox",
      result: "", yourPart: "", needsOk: false, okLabel: "", minutes: 0, note: "", created: Date.now(), due: ymd(new Date()), dueAuto: true };
  }

