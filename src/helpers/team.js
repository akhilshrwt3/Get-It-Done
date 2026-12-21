  /* ---------- The team: Sorter → Doer (manager) → helpers → Checker ---------- */
  // For big tasks the Sorter suggests the team and writes a brief; nothing starts until you click Send to team.
  // The Doer, here in the app, splits the work into parts, makes one Notion row per part and starts one helper
  // per part as a Claude scheduled task. Each helper writes its findings into its row, reports its measured
  // usage there and sets Status to Done. The Doer reads those flags, checks each part is complete (free rules,
  // no Claude) and sends an incomplete part back once. Then the Doer combines the parts into a report and the
  // Checker reviews it, naming only the parts that need fixing (your fix-round limit). Those helpers redo their
  // part, and the Checker updates only the affected sections. A free code check flags figures in the report
  // that aren't in the findings. Then you get a Calendar pop-up. Helpers only research and write.
  const TEAM_DEF = { helpers: 2, fixRounds: 1, perDay: 2, paused: false };
  const teamCfg = () => Object.assign({}, TEAM_DEF, settings.team || {});
  // Saver / Balanced / Best: which model answers each job, and how much each helper may do.
  const MODES = {
    saver:    { label: "Saver", sorter: { modelTier: "quick" }, doLight: { modelTier: "quick" }, doNormal: { modelTier: "quick" }, check: { modelTier: "default" }, checkSkipSimple: true,
                plan: { modelTier: "quick" }, combine: { modelTier: "default" }, teamCheck: { modelTier: "default" }, searches: 2, words: 200 },
    balanced: { label: "Balanced", sorter: { modelTier: "quick" }, doLight: { modelTier: "quick" }, doNormal: { modelTier: "default" }, check: { modelTier: "default" }, checkSkipSimple: false,
                plan: { modelTier: "quick" }, combine: { modelTier: "default" }, teamCheck: { modelTier: "complex", effort: "low" }, searches: 3, words: 300 },
    best:     { label: "Best", sorter: { modelTier: "quick" }, doLight: { modelTier: "default" }, doNormal: { modelTier: "complex", effort: "low" }, check: { modelTier: "default" }, checkSkipSimple: false,
                plan: { modelTier: "default" }, combine: { modelTier: "complex", effort: "low" }, teamCheck: { modelTier: "complex", effort: "medium" }, searches: 5, words: 400 }
  };
  const modeKey = () => (MODES[settings.mode] ? settings.mode : "balanced");
  const modeCfg = () => MODES[modeKey()];
  const RUNNING_STATES = new Set(["working", "fixing"]);
  const USAGE_COLS = ["Requests", "Input tokens", "Cache writes", "Cache reads", "Output tokens"];
  const P_SCHEMA = `CREATE TABLE ("Part" TITLE, "Status" SELECT('Assigned':gray, 'Done':green, 'Fix needed':orange, 'Failed':red), "Task" RICH_TEXT, "Task no" NUMBER, "Part no" NUMBER, "Round" NUMBER, "Fix note" RICH_TEXT, "Requests" NUMBER, "Input tokens" NUMBER, "Cache writes" NUMBER, "Cache reads" NUMBER, "Output tokens" NUMBER, "App ID" RICH_TEXT COMMENT 'Used by Get It Done. Please leave it as it is.')`;
  const teamBusy = new Set();
  let teamTimer = 0;
  function teamStateText(tm) {
    return ({ planning: "Doer planning", working: "helpers working", fixing: "fixing after review", combining: "Doer combining", checking: "Checker reviewing",
      patching: "Checker updating the report", checked: "done and checked", concerns: "checked, with concerns", failed: "stopped", stuck: "taking too long" })[tm.state] || tm.state;
  }
  const teamToday = () => [...tasks.values()].filter(x => x.team && x.team.startedDay === ymd(new Date())).length;
  function teamBlock(t) {
    if (SUGGEST.has(t.status)) return null;
    const tm = t.team; if (!tm) return null;
    const pst = p => p.accepted ? ["Done", "done"] : p.status === "Fix needed" ? ["Fixing", "fix"] : p.status === "Failed" ? ["Failed", "bad"] : p.status === "Done" ? ["Checking", ""] : ["Working", ""];
    const kids = [h("span", { class: "eyebrow", text: "Team · " + teamStateText(tm) }), h("p", { class: "wrote", text: "Brief: " + (tm.brief || "") })];
    if (tm.parts && tm.parts.length) kids.push(h("ul", { class: "teamparts" }, tm.parts.map(p => {
      const [l, c] = pst(p), u = nSafe(p.url), used = partUsage(p);
      return h("li", null, h("span", { class: "pst " + c, text: l }), h("span", { text: "Helper " + p.no + ": " + p.title }),
        h("span", { class: "muted", text: used == null ? (p.accepted ? "usage not reported" : "") : fmtTok(used) + " tokens, measured" }),
        u ? h("a", { href: u, target: "_blank", rel: "noopener", text: "Notion" }) : null);
    })));
    if (tm.note) kids.push(h("p", { class: tm.state === "checked" && !/Check these figures/.test(tm.note) ? "wrote" : "note", text: (tm.state === "checked" ? "Checker: " : "") + tm.note }));
    if (t.usage) kids.push(h("p", { class: "wrote", text: "Usage: " + usageLine(t.usage) }));
    const b = [];
    if ((tm.state === "stuck" || tm.state === "failed") && !teamBusy.has(t.id)) {
      b.push(h("button", { class: "btn primary", type: "button", text: "Ask the helpers again", onclick: () => teamRetry(t) }));
      if (tm.state === "stuck") b.push(h("button", { class: "btn", type: "button", text: "Stop the team", onclick: () => teamStop(t) }));
    } else if (RUNNING_STATES.has(tm.state)) b.push(h("button", { class: "btn", type: "button", text: "Stop the team", onclick: () => teamStop(t) }));
    if (b.length) kids.push(h("div", { class: "btns" }, b));
    return h("div", { class: "block" }, kids);
  }
  const trigIdOf = r => (nParse(r).str.match(/\btrig_[A-Za-z0-9]+/) || [])[0] || "";
  async function teamEnv() {
    if (settings.teamEnv) return settings.teamEnv;
    const { str } = nParse(await mcp.callTool("Claude Code Remote", "list_environments", {}));
    const env = (str.match(/\benv_[A-Za-z0-9]+/) || str.match(/\bccpool_[A-Za-z0-9]+/) || [])[0];
    if (!env) throw { code: "no_environment" };
    saveSettings({ teamEnv: env }); return env;
  }
  const dsFrom = str => (str.match(/collection:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/) || [])[1];
  const nUrlFrom = str => (str.match(/https:\/\/(?:app\.notion\.com|www\.notion\.so)\/[^\s"'\\?)<]+/) || [])[0] || "";
  async function partsDb() {
    if (notionCfg.parts && notionCfg.parts.ds && notionCfg.parts.v === 2) return notionCfg.parts;
    const { str } = nParse(await mcp.callTool("Notion", "notion-create-database", { title: "Get It Done · Team work",
      description: "One row per helper's part of a team task in the Get It Done app. Helpers write their findings and their measured usage in their row.", schema: P_SCHEMA }));
    const ds = dsFrom(str); if (!ds) throw { code: "no_database" };
    notionCfg = Object.assign({}, notionCfg, { parts: { ds, url: nSafe(nUrlFrom(str)), v: 2 } });
    await col.doc("_notion").set(notionCfg);
    return notionCfg.parts;
  }
  function helperPrompt(t, p, n) {
    const m = modeCfg();
    return `You are a helper on the "Get It Done" team, working on your own on one part of a bigger task. Nobody is watching, so don't ask questions: do the work.

Your part (${p.no} of ${n}): ${p.title}
What to find out and write: ${p.ask}
The whole task, for context only: ${t.team.brief}

Steps:
1. Research your part with at most ${m.searches} web searches. Prefer reliable sources (government, industry bodies, established news and research). Stop as soon as you have enough.
2. Write your findings into the body of this Notion page, replacing what is there: ${p.url}
   Be as short as your part allows and never more than ${m.words} words. Use "- " bullets. Give each figure with its date. End with a line "Sources" followed by the links you used.
3. Read this session's measured token usage (the explain-usage skill gives the measured totals) and write the totals into the page's number properties "Requests", "Input tokens", "Cache writes", "Cache reads" and "Output tokens". Never estimate or guess these: if you can't read measured usage, leave them empty.
4. Set the page's "Status" property to "Done". If you really cannot do your part, write why in the page and set "Status" to "Failed".

Rules you must follow:
- Search the web with topic words only. Never put a person's name, email, phone number, address or any other personal detail into a search.
- Don't send, post, share or publish anything, and don't email anyone. Don't change who can see any Notion page.
- Don't read or change any Notion page other than the one above.
- Don't create files, scheduled tasks or anything else.`;
  }
  async function sendToTeam(t) {
    if (teamBusy.has(t.id) || !SUGGEST.has(t.status)) return;
    if (!t.teamBrief) t.teamBrief = cleanText(t.title + (t.text && t.text !== t.title ? ". " + t.text : ""), 800);
    const cfg = teamCfg();
    if (!mcp || !sample || !col) { toast("The team only works when this page is open on claude.ai."); return; }
    if (!notionCfg) { toast("The team works through Notion. Click Copy tasks to Notion first."); return; }
    if (cfg.paused) { toast("The team is paused. Turn it back on in Team & usage."); return; }
    if (teamToday() >= cfg.perDay) { toast("You've used today's " + plural(cfg.perDay, "team task") + ". Send it tomorrow, or change the limit in Team & usage."); return; }
    teamBusy.add(t.id);
    t.status = "team"; t.team = { brief: t.teamBrief, state: "planning", parts: [], round: 0, startedDay: ymd(new Date()), startedAt: Date.now(), mode: modeKey() };
    save(t); countUse("team"); helperStart("doer", t, "Planning the team: " + t.title);
    try {
      const plan = await sample.json(
`You are the Doer, the manager of a small research and writing team in a personal to-do helper. Split the task below into at most ${cfg.helpers} separate parts, one per helper. Each helper works alone in the background with a few web searches and writes a short summary of findings; you will combine them later.

Task: ${JSON.stringify(t.title)}
Brief from the Sorter: ${JSON.stringify(t.team.brief)}

Rules:
- Use fewer parts if the task is small. Parts must not overlap.
- Each part's "ask" says exactly what to find out, in 1 to 2 sentences, with the scope (place, time period, which figures).
- Leave out personal details such as names, addresses, phone numbers or emails.

Reply with only a JSON object: {"parts": [{"title": "short name", "ask": "..."}]}`, Object.assign({}, modeCfg().plan, { cache: false, role: "doer", taskIds: [t.id] }));
      const parts = (Array.isArray(plan && plan.parts) ? plan.parts : []).map(x => ({ title: cleanText(x && x.title, 80), ask: cleanText(x && x.ask, 500) }))
        .filter(x => x.title && x.ask).slice(0, Math.max(1, Math.min(4, cfg.helpers)));
      if (!parts.length) throw { code: "no_plan" };
      const pdb = await partsDb(), env = await teamEnv();
      t.team.parts = [];
      for (const [i, x] of parts.entries()) {
        const page = { properties: { "Part": x.title, "Status": "Assigned", "Task": t.title, "Task no": t.num, "Part no": i + 1, "Round": 0, "App ID": t.id },
          content: "Waiting for helper " + (i + 1) + ".\n\nWhat to find out: " + x.ask };
        const ref = nPageRef(await mcp.callTool("Notion", "notion-create-pages", { parent: { data_source_id: pdb.ds }, pages: [page], allow_async: false }));
        if (!ref.pid) throw { code: "no_page_id" };
        t.team.parts.push({ no: i + 1, title: x.title, ask: x.ask, pid: ref.pid, url: nSafe(ref.url) || ref.url, status: "Assigned", trig: "", runs: 0, redo: 0, accepted: false, usage: {} });
      }
      save(t);
      for (const p of t.team.parts) {
        const r = await mcp.callTool("Claude Code Remote", "create_trigger", { name: "Get It Done helper · #" + pad(t.num) + " part " + p.no,
          prompt: helperPrompt(t, p, t.team.parts.length), initiation: "human_request", environment_id: env, notifications: {} });
        p.trig = trigIdOf(r);
        if (!p.trig) throw { code: "no_trigger" };
        await fireHelper(p, "");
      }
      t.team.state = "working"; t.team.workingSince = Date.now(); save(t);
      toast(plural(t.team.parts.length, "helper") + " started on #" + pad(t.num) + ". You'll get a Calendar pop-up when it's done and checked.");
      teamWatchSoon(60000);
    } catch (e) {
      const why = e && e.code === "no_plan" ? "The Doer couldn't split this task. Try rewording it."
        : e && e.code === "no_environment" ? "Couldn't find where to run the helpers. Open claude.ai/code once, then try again."
        : e && (e.code === "no_trigger" || e.code === "no_page_id" || e.code === "no_database") ? "Couldn't set up the helpers. Try again."
        : e && e.code ? mcpMessage(e, "the team") : "Couldn't start the team. Try again.";
      if (t.team && t.team.parts.some(p => p.trig)) { t.team.state = "stuck"; t.team.note = why; }
      else { t.status = "team_suggest"; t.team = null; }
      save(t); toast(why);
    } finally { teamBusy.delete(t.id); helperEnd("doer", t, "Planned #" + pad(t.num)); }
  }
  async function fireHelper(p, text) {
    await mcp.callTool("Claude Code Remote", "fire_trigger", text ? { trigger_id: p.trig, text } : { trigger_id: p.trig });
    p.runs = (p.runs || 0) + 1; p.accepted = false; countUse("helpers");
  }
  // Measured usage a helper wrote into its row, weighted the way usage is metered:
  // cache reads about 0.1×, cache writes about 2×, output about 5× a regular input token.
  function rowUsage(r) {
    const v = USAGE_COLS.map(k => r[k]);
    if (v.every(x => x === null || x === undefined || x === "")) return null;
    const [req, inp, cw, cr, out] = v.map(x => Math.max(0, Number(x) || 0));
    return { req, inp, cw, cr, out, eff: Math.round(inp + 2 * cw + 0.1 * cr + 5 * out) };
  }
  function partUsage(p) {
    const runs = Object.values(p.usage || {}).filter(Boolean);
    return runs.length ? runs.reduce((a, u) => a + (u.eff || 0), 0) : null;
  }
  async function partRows(t) {
    const pdb = notionCfg && notionCfg.parts; if (!pdb) return [];
    const { obj } = nParse(await mcp.callTool("Notion", "notion-query-data-sources", { data: { mode: "rows", data_source_url: "collection://" + pdb.ds, limit: 20,
      filter_properties: ["Part no", "Status", "Round", ...USAGE_COLS],
      filter: { type: "group", operator: "and", filters: [{ type: "property", property: "App ID", propertyType: "text", operator: "string_is", value: { type: "exact", value: t.id } }] } } }));
    return ((obj && (obj.results || obj.rows)) || []).filter(r => r && typeof r === "object");
  }
  async function partText(p) {
    const { obj, str } = nParse(await mcp.callTool("Notion", "notion-fetch", { id: p.pid }));
    let txt = obj && typeof obj.text === "string" ? obj.text : str;
    const m = txt.match(/<content>([\s\S]*?)<\/content>/); if (m) txt = m[1];
    return txt.replace(/<[^>]{1,200}>/g, " ").replace(/[ \t]+\n/g, "\n").trim().slice(0, 6000);
  }
  // The Doer's free completeness check on a finished part: no Claude involved.
  function partProblem(text, words) {
    if (!text || /^Waiting for helper/i.test(text) || text.split(/\s+/).length < 20) return "Your page is empty or still has the placeholder. Write your findings into it.";
    const n = text.split(/\s+/).filter(Boolean).length;
    if (n > Math.round(words * 1.25) + 40) return "Your findings are about " + n + " words; keep them under " + words + " words.";
    if (!/sources/i.test(text) || !/https?:\/\//.test(text)) return "Add a \"Sources\" line with the links you used.";
    if (/\d/.test(text) && !/\b(19|20)\d\d\b/.test(text)) return "Give each figure with its date (at least the year).";
    return "";
  }
  function teamWatchSoon(ms) { clearTimeout(teamTimer); teamTimer = setTimeout(teamWatch, ms); }
  async function teamWatch() {
    const active = [...tasks.values()].filter(x => x.status === "team" && x.team);
    if (!active.length || !mcp || !sample || !notionCfg) return;
    for (const t of active) {
      if (teamBusy.has(t.id)) continue;
      const tm = t.team;
      if (tm.state === "planning" && Date.now() - tm.startedAt > 10 * 60000) { t.status = "team_suggest"; t.team = null; save(t); continue; }
      // Combining, checking or patching cut short (the page was reloaded): pick it up again.
      if (tm.state === "combining" || tm.state === "checking" || tm.state === "patching") { teamNext(t); continue; }
      if (!RUNNING_STATES.has(tm.state)) continue;
      teamBusy.add(t.id);
      let handoff = false;
      try {
        const rows = await partRows(t), words = MODES[tm.mode || "balanced"].words;
        let changed = false;
        for (const r of rows) {
          const p = tm.parts.find(x => x.no === Number(r["Part no"])); if (!p) continue;
          const st = String(r.Status || "");
          if (st && st !== p.status) { p.status = st; changed = true; }
          if (st !== "Done" || p.accepted) continue;
          // A part just finished: record its measured usage, read it once, and check it's complete.
          p.usage = Object.assign({}, p.usage, { ["run" + p.runs]: rowUsage(r) });
          const text = await partText(p), problem = partProblem(text, words);
          if (problem && !p.redo) {
            p.redo = 1; p.status = "Fix needed";
            await mcp.callTool("Notion", "notion-update-page", { page_id: p.pid, command: "update_properties", properties: { "Status": "Fix needed", "Fix note": problem } });
            await fireHelper(p, "The team manager sent your part back because it isn't complete yet: " + problem + "\nRead your page, finish it, update the page, report your usage again and set \"Status\" to \"Done\". The same rules apply.");
          } else { p.text = text; p.accepted = true; if (problem) p.note = problem; }
          changed = true;
        }
        if (changed) { addTaskUsage(t, "helpers", null); save(t); }
        if (tm.parts.length && tm.parts.every(p => p.accepted)) { handoff = true; continue; }
        if (tm.parts.some(p => p.status === "Failed")) { tm.state = "failed"; tm.note = "A helper couldn't do its part. Read its Notion row, then ask the helpers again."; save(t); }
        else if (Date.now() - (tm.workingSince || tm.startedAt) > 90 * 60000) { tm.state = "stuck"; tm.note = "The helpers are taking longer than 90 minutes."; save(t); }
      } catch (e) { /* Tried again on the next round. */ }
      finally { teamBusy.delete(t.id); if (handoff) teamNext(t); }
    }
    if ([...tasks.values()].some(x => x.status === "team" && x.team && RUNNING_STATES.has(x.team.state))) teamWatchSoon(60000);
  }
  const renderReport = rep => (rep.sections || []).map(s => s.title + "\n" + s.text).join("\n\n") + (rep.sources && rep.sources.length ? "\n\nSources\n" + rep.sources.map(x => "- " + x).join("\n") : "");
  function cleanSections(v) {
    return (Array.isArray(v) ? v : []).map(x => ({ title: cleanText(x && x.title, 80), text: cleanText(x && x.text, 3000) })).filter(x => x.title && x.text).slice(0, 12);
  }
  // Free code check: every figure in the report should appear in the helpers' findings.
  function unmatchedFigures(report, found) {
    const norm = s => s.replace(/(\d),(?=\d)/g, "$1");
    const src = norm(found.map(f => f.findings || "").join(" "));
    const nums = [...new Set((norm(report).match(/\d+(?:\.\d+)?%?/g) || []).filter(n => n.replace(/\D/g, "").length >= 2))];
    return nums.filter(n => !src.includes(n.replace(/%$/, "")));
  }
  // What happens next once every part is in: combine and review, or (after a fix) update the fixed sections.
  async function teamNext(t) {
    if (teamBusy.has(t.id)) return;
    teamBusy.add(t.id);
    const tm = t.team, cfg = teamCfg(), m = MODES[tm.mode || "balanced"];
    const found = tm.parts.map(p => ({ part: p.no, title: p.title, ask: p.ask, findings: p.text || "" }));
    try {
      if (!tm.report || tm.state === "combining") {
        tm.state = "combining"; save(t); helperStart("doer", t, "Combining the team's work: " + t.title);
        const out = await sample.json(
`You are the Doer, manager of a small team in a personal to-do helper. Your helpers each researched one part of the task below. Combine their findings into one clear report.

Task: ${JSON.stringify(t.title)}
What the person typed: ${JSON.stringify(t.text)}
Brief from the Sorter: ${JSON.stringify(tm.brief)}
The helpers' findings: ${JSON.stringify(found)}

Rules:
- One section per main point, each with a short title and plain-text body ("- " bullets are fine, no other markdown). Under ${m.words * tm.parts.length + 150} words in all.
- Keep figures exactly as the helpers gave them, with their dates. Don't add facts that aren't in the findings. Note where helpers disagree or something is missing.
- "sources": the helpers' source links.
- Leave out personal details such as names, addresses, phone numbers or emails.

Reply with only a JSON object: {"sections": [{"title": "...", "text": "..."}], "sources": ["https://..."], "your_part": "what the person may still want to do, or \\"\\"", "minutes_saved": 60}`,
          Object.assign({}, m.combine, { cache: false, role: "doer", taskIds: [t.id] }));
        helperEnd("doer", t, "Combined #" + pad(t.num));
        const sections = cleanSections(out && out.sections);
        if (!sections.length) throw { code: "invalid_json" };
        tm.report = { sections, sources: (Array.isArray(out.sources) ? out.sources : []).map(x => cleanText(x, 300)).filter(x => /^https?:\/\//.test(x)).slice(0, 20) };
        tm.yourPart = cleanText(out.your_part, 600); tm.minutes = Math.max(0, Math.min(600, Math.round(Number(out.minutes_saved) || 0)));
        tm.state = "checking"; save(t);
      }
      if (tm.state === "checking") {
        helperStart("checker", t, "Reviewing the team's report: " + t.title);
        const chk = await sample.json(
`You are the Checker in a personal to-do helper. Review the team's report before it goes to the person.

Task: ${JSON.stringify(t.title)}
What the person typed: ${JSON.stringify(t.text)}
Brief the Sorter gave the team: ${JSON.stringify(tm.brief)}
The helpers' parts and findings: ${JSON.stringify(found)}
The Doer's report: ${JSON.stringify(tm.report)}

Check:
- Does the report do what the person asked and what the brief says, with nothing important missing?
- Is every figure backed by the findings, with a date and a source?
- Privacy: does it contain personal details (names of private people, emails, phone numbers, addresses)? That is a fail.

Reply with only a JSON object: {"pass": true, "note": "one short sentence for the person", "fixes": [{"part": 1, "fix": "what that helper must fix"}], "report_fix": ""}
"fixes": problems in a helper's findings, by part number. "report_fix": problems only in how the report was put together. Both empty when pass is true.`,
          Object.assign({}, m.teamCheck, { cache: false, role: "checker", taskIds: [t.id] }));
        helperEnd("checker", t, "Checked #" + pad(t.num));
        const fixes = (Array.isArray(chk && chk.fixes) ? chk.fixes : []).map(f => ({ no: Number(f && f.part), fix: cleanText(f && f.fix, 400) })).filter(f => f.fix && tm.parts.some(p => p.no === f.no));
        const rfix = cleanText(chk && chk.report_fix, 400), pass = !!(chk && chk.pass === true);
        tm.checkNote = cleanText(chk && chk.note, 300);
        if (!pass && (tm.round || 0) < cfg.fixRounds && (fixes.length || rfix)) {
          tm.round = (tm.round || 0) + 1; tm.fixes = fixes; tm.reportFix = rfix;
          tm.note = "The Checker sent it back: " + (tm.checkNote || "some parts need fixing.");
          if (fixes.length) {
            for (const f of fixes) {
              const p = tm.parts.find(x => x.no === f.no);
              await mcp.callTool("Notion", "notion-update-page", { page_id: p.pid, command: "update_properties", properties: { "Status": "Fix needed", "Fix note": f.fix, "Round": tm.round } });
              p.status = "Fix needed"; p.redo = 1;
              await fireHelper(p, "This is a fix round. The Checker sent your part back: " + f.fix + "\nRead your page, fix what the Checker asked, update the page, report this session's usage and set \"Status\" to \"Done\" again. The same rules apply.");
            }
            tm.state = "fixing"; tm.workingSince = Date.now(); save(t); teamWatchSoon(60000);
            return;
          }
          tm.state = "patching"; save(t);
        } else return finishTeam(t, pass, pass ? tm.checkNote : (tm.checkNote || rfix || "see the report."));
      }
      if (tm.state === "fixing" || tm.state === "patching") {
        // Only the fixed parts and the report go back to the Checker, and only changed sections come back.
        tm.state = "patching"; save(t); helperStart("checker", t, "Updating the report: " + t.title);
        const fixed = (tm.fixes || []).map(f => found.find(x => x.part === f.no) && Object.assign({}, found.find(x => x.part === f.no), { what_was_wrong: f.fix }));
        const out = await sample.json(
`You are the Checker in a personal to-do helper. You sent parts of the team's report back for fixes. Update only the sections of the report that these fixes affect.

Task: ${JSON.stringify(t.title)}
The current report: ${JSON.stringify(tm.report)}
${fixed.length ? "The fixed parts, with their new findings: " + JSON.stringify(fixed) : ""}
${tm.reportFix ? "Fix in how the report was put together: " + tm.reportFix : ""}

Rules: keep figures exactly as the findings give them, with dates. Don't add facts that aren't in the findings. Leave out personal details.
Reply with only a JSON object: {"sections": [{"title": "exact title of a section to replace, or a new title to add", "text": "..."}], "sources_add": ["https://..."], "pass": true, "note": "one short sentence for the person"}`,
          Object.assign({}, m.teamCheck, { cache: false, role: "checker", taskIds: [t.id] }));
        helperEnd("checker", t, "Updated #" + pad(t.num));
        for (const s of cleanSections(out && out.sections)) {
          const i = tm.report.sections.findIndex(x => x.title.toLowerCase() === s.title.toLowerCase());
          if (i >= 0) tm.report.sections[i] = s; else tm.report.sections.push(s);
        }
        for (const u of (Array.isArray(out && out.sources_add) ? out.sources_add : []).map(x => cleanText(x, 300)).filter(x => /^https?:\/\//.test(x)))
          if (!tm.report.sources.includes(u)) tm.report.sources.push(u);
        const pass = !!(out && out.pass === true);
        return finishTeam(t, pass, cleanText(out && out.note, 300) || tm.checkNote);
      }
    } catch (e) {
      helperEnd("doer", t, ""); helperEnd("checker", t, "");
      tm.state = "stuck"; tm.note = "Couldn't finish combining or checking: " + (e && e.code ? mcpMessage(e, "Claude") : "try again."); save(t);
    } finally { teamBusy.delete(t.id); render(); }
  }
  function finishTeam(t, pass, note) {
    const tm = t.team, found = tm.parts.map(p => ({ findings: p.text || "" }));
    const report = renderReport(tm.report), odd = unmatchedFigures(report, found);
    Object.assign(t, { result: report.slice(0, 14000), yourPart: tm.yourPart || "", finishedAt: Date.now() });
    if (!t.minutesEdited) t.minutes = tm.minutes || 0;
    const extra = odd.length ? " Check these figures, which aren't in the helpers' findings: " + odd.slice(0, 8).join(", ") + "." : "";
    if (pass) { tm.state = "checked"; tm.note = (note || "") + extra; t.status = t.pile === "agent" ? "done" : "your_turn"; }
    else { tm.state = "concerns"; tm.note = "The Checker still has concerns: " + (note || "see the report.") + extra; t.status = "flagged"; t.note = tm.note; }
    addTaskUsage(t, "helpers", null);
    save(t); teamNotify(t, pass && !odd.length);
  }
  async function teamNotify(t, pass) {
    const msg = (pass ? "Done and checked: " : "Needs a look: ") + t.title;
    toast(msg + ".");
    if (!mcp) return;
    const d = new Date(Date.now() + 2 * 60000), start = ymd(d) + "T" + two(d.getHours()) + ":" + two(d.getMinutes()) + ":00";
    const e = new Date(d.getTime() + 5 * 60000), end = ymd(e) + "T" + two(e.getHours()) + ":" + two(e.getMinutes()) + ":00";
    try {
      await mcp.callTool("Google Calendar", "create_event", { summary: msg.slice(0, 120), startTime: start, endTime: end, notificationLevel: "NONE",
        description: "From Get It Done: your team finished this task. Open the app" + (nSafe(t.notionUrl) ? " or the Notion page: " + nSafe(t.notionUrl) : "") + " to read the report.",
        overrideReminders: [{ method: "popup", minutes: 0 }] });
    } catch (e) { /* The in-app message is enough. */ }
  }
  async function teamRetry(t) {
    const tm = t.team; if (!tm || teamBusy.has(t.id)) return;
    if (!tm.parts.length || tm.parts.some(p => !p.trig)) { t.status = "team_suggest"; t.team = null; save(t); toast("Back as a suggestion. Click Send to team to start again."); return; }
    teamBusy.add(t.id);
    try {
      for (const p of tm.parts.filter(p => !p.accepted)) {
        await fireHelper(p, "Your earlier run didn't finish. Do your part now, following the same steps and rules.");
        p.status = "Assigned";
      }
      tm.state = "working"; tm.workingSince = Date.now(); tm.note = ""; save(t); teamWatchSoon(60000);
      toast("Asked the helpers again.");
    } catch (e) { toast(mcpMessage(e, "the team")); }
    finally { teamBusy.delete(t.id); render(); }
  }
  function teamStop(t) {
    if (!t.team) return;
    t.team.state = "failed"; t.team.note = "You stopped the team. Helpers already running may still finish their Notion rows.";
    t.status = "flagged"; t.note = t.team.note; save(t);
  }

