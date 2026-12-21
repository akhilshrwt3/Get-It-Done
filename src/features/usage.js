  /* ---------- Usage ---------- */
  // Effective tokens for each section. The app's own Claude calls (Sorter, Doer, Checker) get no usage back,
  // so they are estimated from what is sent and received (about 4 characters a token, output weighted 5×,
  // silent thinking not counted): treat them as ±20%. Helpers report their measured usage in Notion.
  // Kept 14 days in "_usage", per task on the task, and copied to Notion. Your real total is on claude.ai.
  const ROLES = ["sorter", "doer", "checker", "helpers"];
  const ROLE_NAME = { sorter: "Sorter", doer: "Doer", checker: "Checker", helpers: "Helpers", other: "Other" };
  let usage = {}, useTimer = 0, usageOpen = false, usageDirty = false, usageFlushAt = 0;
  const fmtTok = n => n >= 10000 ? Math.round(n / 1000) + "k" : n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(Math.round(n));
  function dayRec(d) {
    const days = usage.days || {};
    return Object.assign({ claude: 0, team: 0, helpers: 0, est: {}, meas: {} }, days[d]);
  }
  function putDay(d, rec) {
    const days = Object.assign({}, usage.days || {}); days[d] = rec;
    for (const key of Object.keys(days).sort().slice(0, -14)) delete days[key];
    usage = Object.assign({}, usage, { days }); usageDirty = true;
    if (col) { clearTimeout(useTimer); useTimer = setTimeout(() => { col.doc("_usage").set(usage).catch(() => {}); usageToNotion(); }, 1500); }
    renderUsage();
  }
  function countUse(k, n = 1) { const d = ymd(new Date()), r = dayRec(d); r[k] = (r[k] || 0) + n; putDay(d, r); }
  function addEst(role, n) { const d = ymd(new Date()), r = dayRec(d); r.est = Object.assign({}, r.est); r.est[role] = (r.est[role] || 0) + n; putDay(d, r); }
  // Per-task usage. Helper usage is recomputed from the parts (measured); the rest add up (estimated).
  function addTaskUsage(t, role, n) {
    const u = Object.assign({ sorter: 0, doer: 0, checker: 0, helpers: 0, helpersReported: true }, t.usage);
    if (role === "helpers") {
      const parts = (t.team && t.team.parts) || [];
      const sum = parts.reduce((a, p) => a + (partUsage(p) || 0), 0), before = u.helpers || 0;
      u.helpers = sum; u.helpersReported = parts.every(p => !p.runs || partUsage(p) != null);
      if (sum > before) { const d = ymd(new Date()), r = dayRec(d); r.meas = Object.assign({}, r.meas); r.meas.helpers = (r.meas.helpers || 0) + (sum - before); putDay(d, r); }
    } else u[role] = Math.round((u[role] || 0) + n);
    t.usage = u;
  }
  const estChars = v => typeof v === "string" ? v.length : JSON.stringify(v === undefined ? "" : v).length;
  function recordCall(role, taskIds, input, output) {
    const n = Math.round(estChars(input) / 4 + 5 * estChars(output) / 4);
    addEst(role, n);
    const ids = (taskIds || []).filter(id => tasks.has(id));
    for (const id of ids) addTaskUsage(tasks.get(id), role, n / ids.length);
  }
  function wrapSample(s) {
    if (!s) return null;
    const split = (opts = {}) => { const { role = "other", taskIds = [], ...rest } = opts; return [role, taskIds, rest]; };
    const w = (input, opts) => { const [role, ids, rest] = split(opts); countUse("claude"); return s(input, rest).then(r => { recordCall(role, ids, input, r && r.text); return r; }); };
    w.json = (input, opts) => { const [role, ids, rest] = split(opts); countUse("claude"); return s.json(input, rest).then(v => { recordCall(role, ids, input, v); return v; }); };
    w.limits = (...a) => (s.limits ? s.limits(...a) : Promise.resolve({}));
    return w;
  }
  function rangeTotals(n) {
    const out = { est: {}, meas: 0, claude: 0, helpers: 0, team: 0 };
    for (let i = 0; i < n; i++) {
      const r = dayRec(dayPlus(ymd(new Date()), -i));
      for (const [k, v] of Object.entries(r.est || {})) out.est[k] = (out.est[k] || 0) + v;
      out.meas += (r.meas && r.meas.helpers) || 0; out.claude += r.claude || 0; out.helpers += r.helpers || 0; out.team += r.team || 0;
    }
    out.estSum = Object.values(out.est).reduce((a, b) => a + b, 0);
    return out;
  }
  const rangeText = (meas, est) => est ? fmtTok(meas + est * 0.8) + "–" + fmtTok(meas + est * 1.2) : fmtTok(meas);
  function usageLine(u) {
    const est = (u.sorter || 0) + (u.doer || 0) + (u.checker || 0);
    return ["sorter", "doer", "checker"].filter(k => u[k]).map(k => ROLE_NAME[k] + " ~" + fmtTok(u[k]) + " est.").join(" · ")
      + (u.helpers ? " · Helpers " + fmtTok(u.helpers) + " measured" + (u.helpersReported === false ? " (some not reported)" : "") : "")
      + " · total " + rangeText(u.helpers || 0, est) + " (estimates ±20%)";
  }
  function renderUsage(force) {
    const chip = $("usageChip"), panel = $("usagePanel");
    const can = !!(sample && col && !demo);
    chip.hidden = !can; panel.hidden = !can || !usageOpen;
    if (!can) return;
    const cfg = teamCfg(), today = rangeTotals(1);
    chip.setAttribute("aria-expanded", String(usageOpen));
    chip.textContent = "Team & usage · " + modeCfg().label + " · " + rangeText(today.meas, today.estSum) + " today" + (cfg.paused ? " · team paused" : "");
    chip.onclick = () => { usageOpen = !usageOpen; renderUsage(); };
    if (!usageOpen || (!force && panel.contains(document.activeElement))) return;
    const week = rangeTotals(7);
    const roleRows = range => {
      const vals = { sorter: range.est.sorter || 0, doer: range.est.doer || 0, checker: range.est.checker || 0, other: range.est.other || 0, helpers: range.meas };
      const max = Math.max(1, ...Object.values(vals));
      const total = range.meas + range.estSum;
      return h("div", { class: "ubars" }, ["sorter", "doer", "checker", "helpers", "other"].filter(k => k !== "other" || vals.other).map(k =>
        h("div", { class: "ubar" }, h("span", { class: "ul", text: ROLE_NAME[k] }),
          h("span", { class: "ut" }, h("i", { style: "width:" + Math.round(vals[k] / max * 100) + "%" })),
          h("span", { class: "uv", text: (k === "helpers" ? fmtTok(vals[k]) + " measured" : "~" + fmtTok(vals[k]) + " est.") + (total ? " · " + Math.round(vals[k] / total * 100) + "%" : "") }))));
    };
    const stat = (n, l) => h("div", { class: "ustat" }, h("b", { text: String(n) }), h("span", { text: l }));
    const sel = (id, label, key, opts) => {
      const s = h("select", { id }, opts.map(v => h("option", { value: String(v), selected: cfg[key] === v, text: String(v) })));
      s.addEventListener("change", () => { saveSettings({ team: Object.assign({}, cfg, { [key]: Number(s.value) }) }); toast("Saved."); redrawUsage(id); });
      return h("label", { for: id }, label, s);
    };
    const modeSel = h("select", { id: "modeSel" }, Object.entries(MODES).map(([k, v]) => h("option", { value: k, selected: k === modeKey(), text: v.label + (k === "balanced" ? " (default)" : "") })));
    modeSel.addEventListener("change", () => { saveSettings({ mode: modeSel.value }); toast(MODES[modeSel.value].label + " mode on."); redrawUsage("modeSel"); });
    const pause = h("input", { type: "checkbox", id: "teamPause", checked: !!cfg.paused });
    pause.addEventListener("change", () => { saveSettings({ team: Object.assign({}, cfg, { paused: pause.checked }) }); toast(pause.checked ? "Team paused. Running helpers finish; nothing new starts." : "Team back on."); redrawUsage("teamPause"); });
    const since = Date.now() - 7 * 864e5;
    const top = [...tasks.values()].filter(x => x.usage && (x.finishedAt || x.created || 0) >= since)
      .map(x => ({ x, tot: (x.usage.helpers || 0) + (x.usage.sorter || 0) + (x.usage.doer || 0) + (x.usage.checker || 0) }))
      .sort((a, b) => b.tot - a.tot).slice(0, 5);
    const m = modeCfg();
    panel.replaceChildren(...kidsOf(
      h("div", { class: "ulimits" }, h("label", { for: "modeSel" }, "Mode", modeSel),
        h("span", { class: "hint inline", text: m.label + ": helpers up to " + m.searches + " searches and " + m.words + " words each" + (m.checkSkipSimple ? "; Checker skips simple items" : "") + "." })),
      h("div", { class: "ustats" },
        stat(rangeText(today.meas, today.estSum), "tokens today"),
        stat(rangeText(week.meas, week.estSum), "tokens, last 7 days"),
        stat(today.claude, "Claude calls today"),
        stat(teamToday() + " of " + cfg.perDay, "team tasks today"),
        stat(today.helpers, "helper runs today")),
      h("h3", { class: "uh", text: "Today by section" }), roleRows(today),
      h("h3", { class: "uh", text: "Last 7 days by section" }), roleRows(week),
      top.length ? h("h3", { class: "uh", text: "Tasks that used the most, last 7 days" }) : null,
      top.length ? h("ol", { class: "utop" }, top.map(({ x }) => h("li", null, h("b", { text: "#" + pad(x.num) + " " + (x.title || x.text) }), " — " + usageLine(x.usage)))) : null,
      h("div", { class: "ulimits" },
        sel("limHelpers", "Helpers per task", "helpers", [1, 2, 3]),
        sel("limFix", "Fix rounds", "fixRounds", [0, 1, 2]),
        sel("limDay", "Team tasks per day", "perDay", [0, 1, 2, 3, 5]),
        h("label", { for: "teamPause" }, pause, "Pause the team")),
      h("button", { class: "btn", type: "button", text: "Close", onclick: () => { usageOpen = false; renderUsage(); } }),
      h("p", { class: "hint", text: "Effective tokens: output counts about 5×, cache reads about 0.1×, cache writes about 2× a regular input token. Helpers are measured; the Sorter, Doer and Checker are estimates (±20%), so totals show a range. These are this app's own counts: your real Claude usage is on claude.ai under Settings, Usage." })));
  }

  function redrawUsage(focusId) { renderUsage(true); const el = $(focusId); if (el) el.focus(); }

