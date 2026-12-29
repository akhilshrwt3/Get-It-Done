  /* ---------- Guardrail alerts ---------- */
  // Muse and Duet never book, pay, send or submit anything for you. When one of them stops at that line (or its
  // guardrail watch finds something that crossed it), it adds a row to your Notion database whose Task starts with
  // "Guardrail:". The read-back turns that row into an alert at the top of the page, never into a task, so the
  // Sorter, Doer, Checker and team never see it. Alerts are kept in "_guardrails". Dismissing one ticks its row
  // Done in Notion so it isn't raised again; the app changes nothing else on the row.
  let guardrails = [];
  function saveGuardrails() { if (col) col.doc("_guardrails").set({ list: guardrails }).catch(() => {}); }
  // Called by the Notion read-back for a row the app doesn't know yet. "" when it isn't an alert,
  // "seen" when it is one already noted (or already ticked Done), "alert" when it's new.
  function guardrailRow(row, f, pid) {
    const text = guardrailText(f.title);
    if (text == null) return "";
    if (f.done || guardrails.some(a => a.pid === pid)) return "seen";
    const by = String(row["Added by"] || "");
    const a = { pid, text: text.slice(0, 600), by: AGENT_KEYS.some(k => AGENTS[k].name === by) ? by : "",
      url: nSafe(String(row.url || "").split("?")[0]), at: Date.now() };
    guardrails = addGuardrail(guardrails, a); saveGuardrails(); renderGuardrails();
    toast("Guardrail alert" + (a.by ? " from " + a.by : "") + ": " + a.text.slice(0, 120), true);
    return "alert";
  }
  function dismissGuardrails(pids) {
    if (demo) { readOnly(); return; }
    const set = new Set(pids), now = Date.now();
    guardrails = guardrails.map(a => set.has(a.pid) && !a.dismissedAt ? Object.assign({}, a, { dismissedAt: now }) : a);
    saveGuardrails(); renderGuardrails();
    if (notionCfg && mcp) for (const pid of set) mcp.callTool("Notion", "notion-update-page", { page_id: pid, command: "update_properties", properties: { "Done": "__YES__" } }).catch(() => {});
  }
  function guardWhen(ts) {
    const d = new Date(ts), time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return ymd(d) === ymd(new Date()) ? "Today " + time : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " " + time;
  }
  function renderGuardrails() {
    const box = $("guardrails"); if (!box) return;
    const open = openGuardrails(guardrails);
    box.hidden = !open.length; tabBadge("today", open.length);
    if (!open.length) { box.replaceChildren(); return; }
    const who = [...new Set(open.map(a => a.by).filter(Boolean))].join(" and ") || "Muse or Duet";
    const items = open.map(a => h("li", { class: "guard-item" },
      h("div", { class: "guard-meta" }, a.by ? h("span", { class: "kind " + (a.by === "Duet" ? "duet" : "muse"), text: a.by }) : null,
        h("span", { class: "guard-when", text: guardWhen(a.at) })),
      h("p", { class: "guard-text", text: a.text }),
      h("div", { class: "btns" },
        a.url ? h("a", { class: "btn", href: a.url, target: "_blank", rel: "noopener", text: "Open in Notion" }) : null,
        h("button", { class: "btn", type: "button", text: "Dismiss", onclick: () => dismissGuardrails([a.pid]) }))));
    box.replaceChildren(
      h("div", { class: "guard-hd" },
        h("span", { class: "guard-icon", "aria-hidden": "true", text: "!" }),
        h("div", null,
          h("h2", { text: open.length === 1 ? "Guardrail alert" : open.length + " guardrail alerts" }),
          h("p", { class: "guard-sub", text: who + " flagged a step that only you should take: a booking, payment, message, form or your personal details. Check it, finish it yourself if you want it done, then dismiss." })),
        open.length > 1 ? h("button", { class: "btn", type: "button", text: "Dismiss all", onclick: () => dismissGuardrails(open.map(a => a.pid)) }) : null),
      h("ul", { class: "guard-list" }, items));
  }
