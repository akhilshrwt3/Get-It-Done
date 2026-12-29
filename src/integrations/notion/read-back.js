  /* ---------- Notion → app ---------- */
  // Every few minutes (and when you come back to the page) the app reads your Notion rows back. A change made
  // in Notion to a task's name, Done box, due day or time, pile or life area is copied into the app, unless the
  // app has its own unsent change to that task (the app's wins). A new row added in Notion becomes a new task.
  let nPulling = false, nLastPull = 0;
  function pageIdFromUrl(u) {
    const m = String(u || "").match(/([0-9a-f]{32})(?:[?#/]|$)/); if (!m) return "";
    const x = m[1]; return x.slice(0, 8) + "-" + x.slice(8, 12) + "-" + x.slice(12, 16) + "-" + x.slice(16, 20) + "-" + x.slice(20);
  }
  // Rows ticked in Notion or the iPhone widget are Done with no "Completed on" (only the app fills that in), so
  // they are read however old their due day is.
  // Coming back to the page reads right away (PULL_BACK); the timer reads every 3 minutes (PULL_EVERY).
  const PULL_BACK = 10000, PULL_EVERY = 120000;
  async function notionPull(force, gap = PULL_EVERY) {
    if (!notionCfg || !mcp || !col || nPulling || demo) return;
    if (!force && Date.now() - nLastPull < gap) return;
    nPulling = true;
    try {
      const r = await mcp.callTool("Notion", "notion-query-data-sources", { data: { mode: "rows", data_source_url: "collection://" + notionCfg.ds, limit: 100,
        filter_properties: ["Task", "Done", "Due", "Pile", "Life area", "App ID", ...agentPullCols()],
        filter: { type: "group", operator: "or", filters: [
          { type: "property", property: "Done", propertyType: "checkbox", operator: "checkbox_is", value: { type: "exact", value: false } },
          { type: "property", property: "App ID", propertyType: "text", operator: "is_empty" },
          { type: "property", property: "Due", propertyType: "date", operator: "date_is_on_or_after", value: { type: "relative", value: "one_week_ago" } },
          { type: "group", operator: "and", filters: [
            { type: "property", property: "Done", propertyType: "checkbox", operator: "checkbox_is", value: { type: "exact", value: true } },
            { type: "property", property: "Completed on", propertyType: "date", operator: "is_empty" }] }] } } });
      const { obj } = nParse(r);
      const rows = (obj && (obj.results || obj.rows)) || [];
      let changed = 0, added = 0, alerts = 0;
      for (const row of rows) { const k = applyNotionRow(row); if (k === "changed") changed++; else if (k === "added") added++; else if (k === "alert") alerts++; }
      if (alerts) toast(alerts === 1 ? "A guardrail alert came in. It's at the top of the page." : alerts + " guardrail alerts came in. They're at the top of the page.", true);
      else if (added) toast(plural(added, "task") + " added from Notion. Press Get it Done to sort " + (added === 1 ? "it." : "them."));
      else if (changed) toast(plural(changed, "change") + " from Notion applied.");
    } catch (e) { /* Reading back is a bonus: the copy to Notion keeps working without it. */ }
    finally { nPulling = false; nLastPull = Date.now(); }
  }
  // Read Notion first, then move missed repeating tasks to today. The other way round, a repeating task ticked
  // outside the app yesterday would be moved to today and copied to Notion as not done, and the tick would be lost.
  function pullThenRoll() {
    if (!notionCfg || !mcp) { rollRepeats(); return Promise.resolve(); }
    return Promise.race([notionPull(true), new Promise(r => setTimeout(r, 15000))]).then(() => { rollRepeats(); render(); });
  }
  function applyNotionRow(row) {
    const f = notionFields(row);
    if (!f || !f.title) return "";
    const appId = String(row["App ID"] || "").trim(), pid = pageIdFromUrl(row.url);
    let t = appId ? tasks.get(appId) : null;
    if (!t && pid) t = [...tasks.values()].find(x => x.notionId === pid) || null;
    if (!t) {
      if (appId || !pid) return "";
      // A "Guardrail:" row from Muse or Duet is an alert, not a task (see features/guardrail-alerts.js).
      const g = guardrailRow(row, f, pid); if (g) return g === "alert" ? "alert" : "";
      if (f.done) return "";
      const fromAgent = AGENT_KEYS.some(k => AGENTS[k].name === String(row["Added by"] || ""));
      if (fromAgent && findSame(f.title, f.due || ymd(new Date()), f.time)) { markStray(pid); return ""; }
      const n = newTask(f.title);
      Object.assign(n, { notionId: pid, notionUrl: nSafe(String(row.url || "").split("?")[0]), due: f.due || ymd(new Date()), time: f.time, dueAuto: false,
        area: AREAS.includes(f.area) ? f.area : null, pile: PILES[f.pile] ? f.pile : null, status: PILES[f.pile] ? "queued" : "inbox" });
      // A task Muse adds goes straight onto your list in "Only I can do it" (no helpers, no Claude usage).
      const by = String(row["Added by"] || "");
      if (AGENT_KEYS.some(k => AGENTS[k].name === by)) Object.assign(n, { addedBy: by, pile: PILES[f.pile] ? f.pile : "me", area: n.area || "home", status: "your_turn", quick: true, weight: "light" });
      save(n); return "added";
    }
    if (t.notionId && pid && !samePage(pid, t.notionId)) { if (appId && f.title) markStray(pid); return ""; }
    const mk = agentFromRow(t, row);
    if (busy.has(t.id) || !t.notionSig) return mk;
    let sent = null;
    try { sent = notionFields(JSON.parse(t.notionSig)); } catch (e) { return ""; }
    if (!sent || sameNotion(f, sent)) return mk;
    if (!sameNotion(notionFields(notionProps(t)), sent)) return mk;
    if (f.title !== sent.title) t.title = f.title.slice(0, 200);
    const whenChanged = f.due !== sent.due || f.time !== sent.time;
    if (whenChanged) { t.due = f.due; t.time = f.time; t.dueAuto = false; }
    if (f.pile !== sent.pile && PILES[f.pile]) { t.pile = f.pile; t.order = null; }
    if (f.area !== sent.area && AREAS.includes(f.area)) t.area = f.area;
    if (f.done !== sent.done) { if (f.done) markComplete(t); else if (t.status === "complete") reopen(t); else save(t); }
    else save(t);
    if (whenChanged && needsReminder(t)) ensureReminder(t);
    return "changed";
  }

