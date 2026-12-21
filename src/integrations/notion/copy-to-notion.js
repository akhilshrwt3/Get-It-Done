  /* ---------- Notion copy: keeping the database up to date ---------- */
  // Every add, edit, tick or move is copied to the person's Notion database, one task at a time.
  // The database's ids live in the "_notion" document beside the tasks. Changes in Notion don't come back.
  let notionCfg = null, notionPrimed = false, nRunning = false, nState = "ok", nErr = "", nTimer = 0, nConnecting = false;
  const nQueue = new Set();
  const N_STOP = new Set(["needs_reauth", "server_not_connected", "server_not_found", "not_granted", "consent_required", "approval_required", "rate_limited", "blocked_by_policy"]);
  function notionQueue(id, wait) {
    if (!notionCfg || !mcp || !id || id[0] === "_") return;
    nQueue.add(id); clearTimeout(nTimer); nTimer = setTimeout(notionRun, wait ?? 1500);
  }
  function nParse(r) {
    const p = r && r.payload !== undefined ? r.payload : r;
    if (typeof p === "string") { try { return { obj: JSON.parse(p), str: p }; } catch (e) { return { obj: null, str: p }; } }
    return { obj: p, str: JSON.stringify(p || r || "") };
  }
  function nPageRef(r) {
    const { obj, str } = nParse(r);
    const pg = obj && Array.isArray(obj.pages) && obj.pages[0];
    if (pg && pg.id) return { pid: String(pg.id), url: String(pg.url || "").split("?")[0] };
    const m = str.match(/\\?"id\\?"\s*:\s*\\?"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/);
    const u = str.match(/https:\/\/(?:app\.notion\.com|www\.notion\.so)\/[^\s"'\\?)]+/);
    return { pid: m ? m[1] : "", url: u ? u[0] : "" };
  }
  function nSafe(u) { return safeLink(u, /(^|\.)notion\.(so|com)$/); }
  async function notionPush(t) {
    const props = Object.assign(notionProps(t), notionCfg && notionCfg.usageCols ? taskUsageProps(t) : {}), sig = JSON.stringify(props), body = notionBody(t), bsig = nHash(body);
    if (t.notionId && t.notionSig === sig && t.notionBody === bsig) return;
    let pid = t.notionId || "", url = t.notionUrl || "";
    if (!pid) {
      // One row per task, even with the app open in two places: whoever starts first creates it, and a
      // create that may have gone through without telling us is looked up by App ID before trying again.
      const np = t.notionPending;
      if (np && Date.now() - np.at < PENDING_MS) {
        if (np.tab !== TAB) throw { code: "notion_pending" };
      }
      if (np) {
        const found = await notionRowFor(t.id);
        if (found) { pid = found.pid; url = found.url; }
      }
    }
    if (!pid) {
      const pend = tasks.get(t.id); if (!pend) return;
      pend.notionPending = { tab: TAB, at: Date.now() }; save(pend, true);
      const page = { properties: Object.fromEntries(Object.entries(props).filter(([, v]) => v != null)) };
      if (body) page.content = body;
      const ref = nPageRef(await mcp.callTool("Notion", "notion-create-pages", { parent: { data_source_id: notionCfg.ds }, pages: [page], allow_async: false }));
      if (!ref.pid) throw { code: "no_page_id" };
      pid = ref.pid; url = ref.url;
    } else {
      if (t.notionSig !== sig) await mcp.callTool("Notion", "notion-update-page", { page_id: pid, command: "update_properties", properties: props });
      if (t.notionBody !== bsig && (body || t.notionBody)) await mcp.callTool("Notion", "notion-update-page", { page_id: pid, command: "replace_content", new_str: body || "No draft yet." });
    }
    const cur = tasks.get(t.id);
    if (!cur) return;
    Object.assign(cur, { notionId: pid, notionUrl: nSafe(url) || nSafe(cur.notionUrl) || "", notionSig: sig, notionBody: bsig, notionPending: null });
    save(cur, true);
  }
  const samePage = (a, b) => !!a && !!b && String(a).replace(/-/g, "").toLowerCase() === String(b).replace(/-/g, "").toLowerCase();
  async function notionRowFor(appId) {
    const { obj } = nParse(await mcp.callTool("Notion", "notion-query-data-sources", { data: { mode: "rows", data_source_url: "collection://" + notionCfg.ds, limit: 5,
      filter_properties: ["Task", "App ID"],
      filter: { type: "group", operator: "and", filters: [{ type: "property", property: "App ID", propertyType: "text", operator: "string_is", value: { type: "exact", value: appId } }] } } }));
    const row = ((obj && (obj.results || obj.rows)) || [])[0];
    const pid = row && pageIdFromUrl(row.url);
    return pid ? { pid, url: nSafe(String(row.url || "").split("?")[0]) } : null;
  }
  // A second row for a task that already has its own (made when the app was open in two places) is
  // ignored, and marked so it doesn't look like a live task in Notion.
  const nStray = new Set();
  function markStray(pid) {
    if (nStray.has(pid)) return; nStray.add(pid);
    mcp.callTool("Notion", "notion-update-page", { page_id: pid, command: "update_properties", properties: { "Status": "Deleted in app" } }).catch(() => nStray.delete(pid));
  }
  async function notionRun() {
    if (nRunning || !notionCfg || !mcp) return;
    nRunning = true; renderNotion();
    const later = [];
    try {
      while (nQueue.size) {
        const id = nQueue.values().next().value; nQueue.delete(id);
        const t = tasks.get(id);
        if (!t) continue;
        if (busy.has(id)) { later.push(id); continue; }
        try { await notionPush(t); }
        catch (e) {
          if (e && e.code === "notion_pending") { later.push(id); continue; }
          if (N_STOP.has(e && e.code)) { nQueue.add(id); throw e; }
          later.push(id); nErr = "Some tasks couldn't be copied to Notion. They'll be tried again.";
        }
      }
      nState = later.length && nErr ? "error" : "ok"; if (nState === "ok") nErr = "";
    } catch (e) {
      nState = "error"; nErr = mcpMessage(e, "Notion").replace("couldn't save it. Check the details and try again.", "couldn't take the changes.");
    } finally {
      nRunning = false;
      for (const id of later) nQueue.add(id);
      if (later.length && nState === "ok") nTimer = setTimeout(notionRun, 4000);
      renderNotion();
    }
  }
  function notionRetry() { nState = "ok"; nErr = ""; for (const id of tasks.keys()) nQueue.add(id); notionRun(); }
  async function notionConnect() {
    if (!mcp || !col || nConnecting) return;
    nConnecting = true; renderNotion();
    try {
      const { str } = nParse(await mcp.callTool("Notion", "notion-create-database", { title: "Get It Done",
        description: "Tasks from the Get It Done app, copied here automatically. Edit tasks in the app: changes made here are not sent back.", schema: N_SCHEMA }));
      const ds = (str.match(/collection:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/) || [])[1];
      const url = (str.match(/https:\/\/(?:app\.notion\.com|www\.notion\.so)\/[^\s"'\\?)<]+/) || [])[0] || "";
      if (!ds) throw { code: "no_database" };
      notionCfg = { ds, url: nSafe(url), created: Date.now(), usageCols: true, museCols: true, duetCols: true };
      await col.doc("_notion").set(notionCfg);
      toast("Notion database created. Copying your tasks now.");
      notionRetry();
    } catch (e) {
      toast(e && e.code === "no_database" ? "Notion didn't say where the new database is. Try again." : mcpMessage(e, "Notion"));
    } finally { nConnecting = false; renderNotion(); }
  }
  function renderNotion() {
    const link = $("notionLink"), btn = $("notionBtn");
    if (!mcp || !col) { link.hidden = btn.hidden = true; return; }
    if (!notionCfg) {
      link.hidden = true; btn.hidden = false; btn.className = "nchip"; btn.disabled = nConnecting;
      btn.textContent = nConnecting ? "Setting up Notion…" : "Copy tasks to Notion";
      btn.onclick = notionConnect; return;
    }
    if (nState === "error" && !nRunning) {
      link.hidden = true; btn.hidden = false; btn.className = "nchip err"; btn.disabled = false;
      btn.replaceChildren(...kidsOf(h("i", { class: "ndot" }), "Notion not synced · Retry")); btn.title = nErr; btn.onclick = notionRetry; return;
    }
    btn.hidden = true; link.hidden = false;
    link.className = "nchip" + (nRunning || nQueue.size ? " busy" : "");
    link.replaceChildren(...kidsOf(h("i", { class: "ndot" }), nRunning || nQueue.size ? "Notion · syncing…" : "Notion · synced"));
    link.title = "Open your Get It Done database in Notion";
    const u = nSafe(notionCfg.url); if (u) link.href = u; else link.removeAttribute("href");
  }

