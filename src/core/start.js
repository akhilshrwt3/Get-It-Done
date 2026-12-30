  /* ---------- Start ---------- */
  renderGreeting(""); render();
  // Keep Up next current as the clock moves past a task's time.
  // Every minute: refresh Up next; when the day changes, refresh the date, greeting and every list.
  setInterval(() => { if (ymd(new Date()) !== dayKey) { pullThenRoll(); renderGreeting(); render(); } else { renderGreeting(); renderTop(); renderNext(); } }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { renderGreeting(); render(); notionPull(false, PULL_BACK); } });
  setInterval(() => { if (!document.hidden) notionPull(); }, 180000);
  (async () => {
    const C = window.claude;
    if (!C || !C.use) { startDemo(); return; }
    setupDictation(C);
    const [dbNs, userNs, s, m] = await Promise.all([C.use("db"), C.use("user"), C.use("sample"), C.use("mcp")]);
    sample = wrapSample(s); mcp = m;
    if (userNs) { try { const n = await userNs.name(); renderGreeting((n || "").trim().split(/\s+/)[0]); } catch (e) {} }
    const notes = [];
    if (!sample) notes.push("The helpers can't use Claude in this view, so Get it Done is off.");
    let id = null;
    if (dbNs && userNs) { try { id = await userNs.id(); } catch (e) { id = null; } }
    if (dbNs && id) {
      col = dbNs.collection("data/users/" + id);
      const slow = setTimeout(() => notice("Can't reach your saved tasks yet. They'll appear when the connection is back."), 10000);
      col.onSnapshot(snap => {
        if (!snap.metadata.fromCache) { clearTimeout(slow); notice(notes.join(" ")); }
        for (const ch of snap.docChanges()) {
          if (ch.doc.id[0] === "_") {
            if (ch.doc.id === "_notion") { const c = ch.type === "removed" ? null : ch.doc.data(); notionCfg = c && c.ds ? c : null; }
            if (ch.doc.id === "_settings") { const c = ch.type === "removed" ? null : ch.doc.data(); settings = c || {}; }
            if (ch.doc.id === "_usage") { const c = ch.type === "removed" ? null : ch.doc.data(); usage = c && c.days ? c : {}; }
            if (ch.doc.id === "_review") { const c = ch.type === "removed" ? null : ch.doc.data(); review = c && c.text ? c : null; }
            if (ch.doc.id === "_guardrails") { const c = ch.type === "removed" ? null : ch.doc.data(); guardrails = c && Array.isArray(c.list) ? c.list : []; }
            if (ch.doc.id === "_templates") { const c = ch.type === "removed" ? null : ch.doc.data(); templates = c && Array.isArray(c.list) ? c.list : []; }
            continue;
          }
          if (busy.has(ch.doc.id)) continue;
          if (ch.type === "removed") tasks.delete(ch.doc.id);
          else {
            const got = ch.doc.data();
            if (!skipOwnCopy(got, tasks.get(ch.doc.id), TAB, saveCount.get(ch.doc.id) || 0)) tasks.set(ch.doc.id, withDefaultDue({ ...got }));
          }
        }
        render();
        // Once the saved tasks are in, copy anything new or changed to Notion.
        if (!snap.metadata.fromCache) { if (!notionCfg || !mcp) rollRepeats(); if (!teamTimer) teamWatchSoon(5000); if (!calTimer) calSoon(3000); }
        if (notionCfg && !notionPrimed && !snap.metadata.fromCache) { notionPrimed = true; pullThenRoll().then(ensureTaskUsageCols).finally(() => { for (const id of tasks.keys()) notionQueue(id, 2500); ensureAgentsCols(); }); }
      }, () => { clearTimeout(slow); notice("Your saved tasks can't be loaded right now. New tasks won't be kept."); col = null; });
    } else {
      notes.push("Tasks aren't being saved in this view.");
    }
    notice(notes.join(" "));
    // Tasks added before storage connected get saved now.
    if (col) for (const t of tasks.values()) save(t);
  })();
})();
