  /* ---------- Muse and Duet, through Notion ---------- */
  // "Hand to Muse" / "Hand to Duet" set the task's row in your Notion database to "<Name> status: For <Name>".
  // The agent (Meta's Muse, or Claude Duet, each with its own Notion access and your standing instructions)
  // sets "<Name> working", then "Done by <Name>" with what it did in "<Name> result", or "<Name> needs you" with
  // a question. The app reads those on its regular Notion read-back. It only writes an agent's columns when you
  // hand a task over, answer or take it back, so it never overwrites the agent's updates. A task is with one
  // agent at a time, and nothing goes to either unless you click. Agents act with their own permissions.
  const AGENTS = {
    muse: { name: "Muse", tag: "muse", color: "purple" },
    duet: { name: "Duet", tag: "duet", color: "blue" }
  };
  const AGENT_KEYS = Object.keys(AGENTS);
  const agStates = A => ({ ["For " + A.name]: "for", [A.name + " working"]: "working", ["Done by " + A.name]: "done", [A.name + " needs you"]: "needs" });
  const museStateText = s => ({ for: "waiting to pick it up", working: "working on it", done: "done", needs: "needs you" })[s] || s;
  const agentOf = t => AGENT_KEYS.find(k => t[k]) || "";
  const agentBusy = new Set();
  const colsKey = k => k + "Cols";
  async function ensureAgentCols(k) {
    const A = AGENTS[k];
    if (!notionCfg || notionCfg[colsKey(k)] || !mcp) return !!(notionCfg && notionCfg[colsKey(k)]);
    try {
      const { str } = nParse(await mcp.callTool("Notion", "notion-fetch", { id: "collection://" + notionCfg.ds }));
      const st = [];
      if (!str.includes(A.name + " status")) st.push(`ADD COLUMN "${A.name} status" SELECT('For ${A.name}':purple, '${A.name} working':blue, 'Done by ${A.name}':green, '${A.name} needs you':orange)`, `ADD COLUMN "${A.name} result" RICH_TEXT`);
      const ab = str.indexOf("Added by");
      if (ab < 0) st.push(`ADD COLUMN "Added by" SELECT('Muse':purple, 'Duet':blue)`);
      else if (!str.slice(ab, ab + 400).includes(A.name)) st.push(`ALTER COLUMN "Added by" SET SELECT('Muse':purple, 'Duet':blue)`);
      if (st.length) await mcp.callTool("Notion", "notion-update-data-source", { data_source_id: notionCfg.ds, statements: st.join("; ") });
    } catch (e) { return false; }
    notionCfg = Object.assign({}, notionCfg, { [colsKey(k)]: true }); col && col.doc("_notion").set(notionCfg).catch(() => {});
    return true;
  }
  function ensureAgentsCols() { return AGENT_KEYS.reduce((p, k) => p.then(() => ensureAgentCols(k)), Promise.resolve()); }
  const agentPullCols = () => notionCfg ? [...AGENT_KEYS.filter(k => notionCfg[colsKey(k)]).flatMap(k => [AGENTS[k].name + " status", AGENTS[k].name + " result"]), ...(AGENT_KEYS.some(k => notionCfg[colsKey(k)]) ? ["Added by"] : [])] : [];
  function agentFromRow(t, row) {
    const k = agentOf(t); if (!k || !notionCfg || !notionCfg[colsKey(k)]) return "";
    const A = AGENTS[k], m = t[k];
    const st = agStates(A)[String(row[A.name + " status"] || "")], res = cleanText(String(row[A.name + " result"] || ""), 4000);
    // Once a task is finished, only an updated result from the agent is taken (it stays finished).
    if (t.status === "complete" || (m.state === "done" && st === "done")) {
      if (st !== "done" || !res || res === (m.result || "")) return "";
      t[k] = Object.assign({}, m, { result: res, at: Date.now() }); t.result = res; save(t); return "changed";
    }
    if (!st || st === "for" || (st === m.state && res === (m.result || ""))) return "";
    t[k] = Object.assign({}, m, { state: st, result: res, at: Date.now() });
    if (st === "done") { Object.assign(t, { [k + "Done"]: true, status: "done", result: res || A.name + " marked this done.", yourPart: "", note: "", finishedAt: Date.now() }); toast(A.name + " finished #" + pad(t.num) + ": " + t.title + "."); }
    else if (st === "needs") { t.status = "flagged"; t.note = ""; t[k].result = res || "Open the task in Notion to see what " + A.name + " needs."; toast(guardrailText(res) != null ? A.name + " stopped at a guardrail on #" + pad(t.num) + ". It's waiting for you." : A.name + " has a question about #" + pad(t.num) + "."); }
    save(t); return "changed";
  }
  async function agentWrite(t, props) {
    await mcp.callTool("Notion", "notion-update-page", { page_id: t.notionId, command: "update_properties", properties: props });
  }
  async function handToAgent(k, t, answer) {
    const A = AGENTS[k];
    if (agentBusy.has(t.id)) return;
    const other = agentOf(t); if (other && other !== k) { toast("This task is with " + AGENTS[other].name + ". Take it back first."); return; }
    if (!mcp || !notionCfg) { toast(A.name + " works through Notion. Click Copy tasks to Notion first."); return; }
    if (!t.notionId) { toast("This task isn't in Notion yet. Try again in a minute."); notionQueue(t.id, 500); return; }
    agentBusy.add(t.id); render();
    try {
      if (!(await ensureAgentCols(k))) throw { code: "no_columns" };
      const note = answer ? "Answer from you: " + answer : "";
      await agentWrite(t, { [A.name + " status"]: "For " + A.name, [A.name + " result"]: note });
      const cur = tasks.get(t.id) || t;
      // Keep the helpers off it while it's with the agent.
      if (cur.status === "queued" || cur.status === "inbox" || cur.status === "flagged" || SUGGEST.has(cur.status)) cur.status = "your_turn";
      cur[k] = { state: "for", result: note, at: Date.now() }; cur.note = "";
      save(cur); toast(answer ? "Sent your answer to " + A.name + "." : "Handed to " + A.name + ". It shows up in Notion as For " + A.name + ".");
    } catch (e) { toast(e && e.code === "no_columns" ? "Couldn't add the " + A.name + " columns in Notion. Try again." : mcpMessage(e, "Notion")); }
    finally { agentBusy.delete(t.id); render(); }
  }
  async function takeBackFromAgent(t) {
    const k = agentOf(t); if (!k || agentBusy.has(t.id) || !t.notionId) return;
    const A = AGENTS[k];
    agentBusy.add(t.id); render();
    try {
      await agentWrite(t, { [A.name + " status"]: null });
      const cur = tasks.get(t.id) || t; cur[k] = null; if (cur.status === "flagged") { cur.status = "your_turn"; cur.note = ""; }
      save(cur); toast("Taken back from " + A.name + ".");
    } catch (e) { toast(mcpMessage(e, "Notion")); }
    finally { agentBusy.delete(t.id); render(); }
  }
  // Kept for the parts of the app that talk about Muse by name.
  const handToMuse = (t, answer) => handToAgent("muse", t, answer);
  // Keep it: the task stays with you and the app, as if it hadn't been suggested.
  function keepFromMuse(t) { t.status = t.pile === "me" ? "your_turn" : "queued"; save(t); toast(t.status === "queued" ? "Queued for the quick Doer. Press Get it Done." : "Kept on your list."); }
  const agentAsks = t => { const k = agentOf(t); return !!(k && t[k].state === "needs" && t.status !== "complete"); };
  const museAsks = agentAsks;
  // The agent's question, with the answer box, right in Waiting for your OK.
  function agentAnswerRow(t, idPrefix) {
    const k = agentOf(t), A = AGENTS[k], busyNow = agentBusy.has(t.id);
    const ans = h("input", { type: "text", id: idPrefix + t.id, placeholder: "Your answer for " + A.name, "aria-label": "Your answer for " + A.name, maxlength: "600", class: "museans hold" });
    const send = () => { const v = cleanText(ans.value, 600); if (!v) { toast("Write your answer first."); ans.focus(); return; } handToAgent(k, t, v); };
    ans.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); send(); } });
    ans.addEventListener("blur", () => { if (pendingRender) setTimeout(() => { if (!document.activeElement || !document.activeElement.classList.contains("hold")) render(); }, 0); });
    return h("div", { class: "btns" }, ans,
      h("button", { class: "btn primary", type: "button", disabled: busyNow, text: busyNow ? "Sending…" : "Send to " + A.name, onclick: send }),
      h("button", { class: "btn", type: "button", disabled: busyNow, text: "Take it back", onclick: () => takeBackFromAgent(t) }));
  }
  function museAskItem(t) {
    const k = agentOf(t);
    return h("div", { class: "ok-item" },
      h("div", { class: "lbl" }, h("span", { class: "num", text: "#" + pad(t.num) }), h("span", { text: t.title })),
      kinds(t),
      h("p", { class: "museq", text: AGENTS[k].name + " asks: " + (t[k].result || "open the task in Notion to see what it needs.") }),
      agentAnswerRow(t, k + "Ok-"),
      h("div", { class: "btns" }, h("button", { class: "btn", type: "button", onclick: () => showTask(t.id), text: "Open" })));
  }
  const duetBtn = t => h("button", { class: "btn", type: "button", disabled: agentBusy.has(t.id), text: "Hand to Duet instead", onclick: () => handToAgent("duet", t) });
  // The Sorter's recommendation comes first; the other options sit beside it. Nothing moves until you click.
  const SUGGEST = new Set(["team_suggest", "muse_suggest", "duet_suggest"]);
  const ROUTE_NAME = { team: "the team", muse: "Muse", duet: "Duet" };
  const routeOf = t => t.status.replace("_suggest", "");
  const ROUTE_WHY = { team: "It needs research with current facts, and the team starts right away.", muse: "It needs Instagram, Facebook or WhatsApp.", duet: "It's an errand on websites or your own accounts." };
  const routeText = t => "Recommended: " + ROUTE_NAME[routeOf(t)] + ". " + (t.routeWhy || ROUTE_WHY[routeOf(t)]) + (routeOf(t) === "team" && t.teamBrief ? " Brief: " + t.teamBrief : "") + " Nothing goes anywhere until you choose.";
  function routeButtons(t) {
    const rec = routeOf(t), busyNow = agentBusy.has(t.id) || teamBusy.has(t.id), agentsOk = !!(notionCfg && mcp);
    const opt = { team: t.pile !== "me" ? ["Send to team", () => sendToTeam(t)] : null,
      muse: agentsOk ? ["Hand to Muse", () => handToAgent("muse", t)] : null,
      duet: agentsOk ? ["Hand to Duet", () => handToAgent("duet", t)] : null };
    const order = [rec, ...["team", "duet", "muse"].filter(x => x !== rec)].filter(x => opt[x]);
    return [...order.map((x, i) => h("button", { class: "btn" + (i === 0 ? " primary" : ""), type: "button", disabled: busyNow, text: opt[x][0] + (i === 0 ? " (recommended)" : ""), onclick: opt[x][1] })),
      h("button", { class: "btn", type: "button", text: t.pile === "me" ? "Keep it" : "Quick Doer instead", onclick: () => keepFromMuse(t) })];
  }
  function museBlock(t) {
    if (demo || !notionCfg || !mcp || t.team || t.status === "team") return null;
    const k = agentOf(t), busyNow = agentBusy.has(t.id);
    if (SUGGEST.has(t.status) && !k) return h("div", { class: "block" }, h("span", { class: "eyebrow", text: "The Sorter recommends " + ROUTE_NAME[routeOf(t)] }),
      h("p", { class: "yours", text: routeText(t) }), h("div", { class: "btns" }, routeButtons(t)));
    if (!k) {
      if (t.status === "complete" || t.status === "done" || busy.has(t.id)) return null;
      return h("div", { class: "btns" }, AGENT_KEYS.map(a => h("button", { class: "btn", type: "button", disabled: busyNow, text: busyNow ? "Handing over…" : "Hand to " + AGENTS[a].name, onclick: () => handToAgent(a, t) })));
    }
    const A = AGENTS[k], m = t[k];
    const kids = [h("span", { class: "eyebrow", text: A.name + " · " + museStateText(m.state) })];
    if (m.result && m.state !== "done") kids.push(h("p", { class: m.state === "needs" ? "note" : "wrote", text: m.result }));
    if (m.state === "needs" && t.status !== "complete") kids.push(agentAnswerRow(t, k + "Ans-"));
    else if (m.state === "for" || m.state === "working") {
      kids.push(h("div", { class: "btns" }, h("button", { class: "btn", type: "button", disabled: busyNow, text: "Take it back", onclick: () => takeBackFromAgent(t) })));
    }
    return h("div", { class: "block" }, kids);
  }

