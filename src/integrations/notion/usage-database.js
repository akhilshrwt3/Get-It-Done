  /* ---------- Usage in Notion ---------- */
  // Each task's row gets its usage columns, and a "Get It Done · Usage" database keeps one row per day,
  // updated at most every 15 minutes and only when something changed.
  const U_SCHEMA = `CREATE TABLE ("Day" TITLE, "Date" DATE, "Sorter tokens (est.)" NUMBER, "Doer tokens (est.)" NUMBER, "Checker tokens (est.)" NUMBER, "Other tokens (est.)" NUMBER, "Helper tokens (measured)" NUMBER, "Estimate margin ±20%" NUMBER, "Claude calls" NUMBER, "Team tasks" NUMBER, "Helper runs" NUMBER)`;
  const TASK_USAGE_COLS = `ADD COLUMN "Sorter tokens (est.)" NUMBER; ADD COLUMN "Doer tokens (est.)" NUMBER; ADD COLUMN "Checker tokens (est.)" NUMBER; ADD COLUMN "Helper tokens (measured)" NUMBER; ADD COLUMN "Estimate margin ±20%" NUMBER`;
  let nUsageBusy = false;
  function taskUsageProps(t) {
    const u = t.usage; if (!u) return {};
    const est = (u.sorter || 0) + (u.doer || 0) + (u.checker || 0);
    return { "Sorter tokens (est.)": Math.round(u.sorter || 0), "Doer tokens (est.)": Math.round(u.doer || 0), "Checker tokens (est.)": Math.round(u.checker || 0),
      "Helper tokens (measured)": Math.round(u.helpers || 0), "Estimate margin ±20%": Math.round(est * 0.2) };
  }
  async function ensureTaskUsageCols() {
    if (!notionCfg || notionCfg.usageCols || !mcp) return !!(notionCfg && notionCfg.usageCols);
    try { await mcp.callTool("Notion", "notion-update-data-source", { data_source_id: notionCfg.ds, statements: TASK_USAGE_COLS }); }
    catch (e) { if (!/exist|duplicate/i.test(JSON.stringify(e))) return false; }
    notionCfg = Object.assign({}, notionCfg, { usageCols: true }); col && col.doc("_notion").set(notionCfg).catch(() => {});
    return true;
  }
  async function usageToNotion(force) {
    if (!notionCfg || !mcp || nUsageBusy || !usageDirty) return;
    if (!force && Date.now() - usageFlushAt < 15 * 60000) { clearTimeout(usageToNotion.t); usageToNotion.t = setTimeout(() => usageToNotion(true), 15 * 60000 - (Date.now() - usageFlushAt)); return; }
    nUsageBusy = true;
    try {
      let udb = notionCfg.usage;
      if (!udb || !udb.ds) {
        const { str } = nParse(await mcp.callTool("Notion", "notion-create-database", { title: "Get It Done · Usage",
          description: "Daily token usage of the Get It Done app, by section. Helpers are measured; Sorter, Doer and Checker are estimates (±20%).", schema: U_SCHEMA }));
        const ds = dsFrom(str); if (!ds) throw { code: "no_database" };
        udb = { ds, url: nSafe(nUrlFrom(str)) };
        notionCfg = Object.assign({}, notionCfg, { usage: udb }); await col.doc("_notion").set(notionCfg);
      }
      const d = ymd(new Date()), r = dayRec(d), e = r.est || {};
      const est = (e.sorter || 0) + (e.doer || 0) + (e.checker || 0) + (e.other || 0);
      const props = { "Day": d, "date:Date:start": d, "date:Date:is_datetime": 0, "Sorter tokens (est.)": Math.round(e.sorter || 0), "Doer tokens (est.)": Math.round(e.doer || 0),
        "Checker tokens (est.)": Math.round(e.checker || 0), "Other tokens (est.)": Math.round(e.other || 0), "Helper tokens (measured)": Math.round((r.meas && r.meas.helpers) || 0),
        "Estimate margin ±20%": Math.round(est * 0.2), "Claude calls": r.claude || 0, "Team tasks": r.team || 0, "Helper runs": r.helpers || 0 };
      if (r.pid) await mcp.callTool("Notion", "notion-update-page", { page_id: r.pid, command: "update_properties", properties: props });
      else {
        const ref = nPageRef(await mcp.callTool("Notion", "notion-create-pages", { parent: { data_source_id: udb.ds }, pages: [{ properties: props }], allow_async: false }));
        if (ref.pid) { const rr = dayRec(d); rr.pid = ref.pid; const days = Object.assign({}, usage.days); days[d] = rr; usage = Object.assign({}, usage, { days }); col && col.doc("_usage").set(usage).catch(() => {}); }
      }
      usageDirty = false; usageFlushAt = Date.now();
    } catch (e) { /* Tried again with the next change. */ }
    finally { nUsageBusy = false; }
  }

