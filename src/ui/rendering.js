  /* ---------- Rendering ---------- */
  function statusPill(t) {
    let [label, tone] = STATUS[t.status] || STATUS.inbox;
    { const ak = agentOf(t); if (t.status === "done" && ak && t[ak].state === "done") label = "Done by " + AGENTS[ak].name; }
    return h("span", { class: "pill " + tone }, h("span", { class: "dot" }), label);
  }
  function copy(text, btn) {
    const done = () => { const o = btn.textContent; btn.textContent = "Copied"; setTimeout(() => (btn.textContent = o), 1400); };
    try {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    } catch (e) { fallbackCopy(text, done); }
  }
  function fallbackCopy(text, done) {
    const ta = h("textarea", { style: "position:fixed;opacity:0" }); ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { toast("Select the text and copy it by hand."); }
    ta.remove();
  }

  function optionsRow(t) {
    const sel = (id, label, value, options, onChange) => {
      const s = h("select", { id, class: "hold" }, options.map(([v, l]) => h("option", { value: v, selected: v === value, text: l })));
      s.addEventListener("change", () => onChange(s.value));
      s.addEventListener("blur", () => { if (pendingRender) render(); });
      return h("label", { class: "opt", for: id }, label, s);
    };
    const pileSel = sel("pile-" + t.id, "Pile", t.pile, Object.entries(PILES).map(([k, p]) => [k, p.name]), v => {
      if (!PILES[v] || v === t.pile) return;
      t.pile = v; t.order = null;
      if (t.status === "done" || t.status === "your_turn") t.status = v === "agent" ? "done" : "your_turn";
      save(t); render(true); toast("Moved to " + PILES[v].name + ".");
    });
    const areaSel = sel("area-" + t.id, "Life area", t.area, AREAS.map(a => [a, a[0].toUpperCase() + a.slice(1)]), v => {
      if (!AREAS.includes(v) || v === t.area) return;
      t.area = v; save(t); render(true); toast("Life area changed to " + v + ".");
    });
    const dueIn = h("input", { id: "due-" + t.id, class: "hold", type: "date", value: t.due || "" });
    dueIn.addEventListener("change", () => {
      const v = dueIn.value; t.due = DATE_RE.test(v) ? v : ""; t.dueAuto = false; save(t); render(true);
      remFailed.delete(t.id);
      if (t.due && t.time) ensureReminder(t, true);
      else if (t.reminderDone) { if (t.repeatUntil) ensureSeries(t, true); else clearReminder(t, true); }
      else toast(t.due ? dueText(t.due) + "." : "Due date cleared.");
    });
    dueIn.addEventListener("blur", () => { if (pendingRender) render(); });
    const timeIn = h("input", { id: "time-" + t.id, class: "hold", type: "time", value: t.time || "" });
    timeIn.addEventListener("change", () => {
      const v = timeIn.value; t.time = TIME_RE.test(v) ? v : ""; remFailed.delete(t.id); save(t); render(true);
      if (t.time && t.due) ensureReminder(t, true);
      else if (t.reminderDone) { if (t.repeatUntil) ensureSeries(t, true); else clearReminder(t, true); }
      else if (t.time) toast("Add a due date too, then the reminder goes into Google Calendar.");
    });
    timeIn.addEventListener("blur", () => { if (pendingRender) render(); });
    return h("div", { class: "opts" }, pileSel, areaSel, h("label", { class: "opt", for: "due-" + t.id }, "Due date", dueIn), h("label", { class: "opt", for: "time-" + t.id }, "Time", timeIn));
  }

  function editForm(t) {
    const title = h("input", { id: "et-" + t.id, class: "edit-field hold", type: "text", value: t.title || t.text, maxlength: "120", "aria-label": "Task name" });
    const kids = [h("div", { class: "block" }, h("span", { class: "eyebrow", text: "Task name" }), title)];
    let body = null;
    if (t.result) {
      body = h("textarea", { id: "er-" + t.id, class: "edit-field hold", "aria-label": "What the agent made" });
      body.value = t.result;
      kids.push(h("div", { class: "block" }, h("span", { class: "eyebrow", text: "What the agent made" }), body));
      if (t.gmailDone) kids.push(h("p", { class: "wrote", text: "The Gmail draft is already saved. Changes here won't reach it, so edit it in Gmail too." }));
    }
    const doSave = () => {
      t.title = title.value.trim().slice(0, 120) || t.title;
      if (body) {
        t.result = body.value.trim().slice(0, 8000) || t.result;
        if (t.email && !t.gmailDone) t.email.body = t.result;
      }
      editing = null; save(t); render(true);
      if (t.reminderDone && needsReminder(t)) ensureReminder(t, true); else toast("Saved your changes.");
    };
    kids.push(h("div", { class: "btns" },
      h("button", { class: "btn primary", type: "button", text: "Save changes", onclick: doSave }),
      h("button", { class: "btn", type: "button", text: "Cancel", onclick: () => { editing = null; render(true); } })));
    return h("div", { class: "detail" }, kids);
  }

  function detail(t) {
    const isBusy = busy.has(t.id) || t.status === "team";
    if (editing === t.id && !isBusy) return editForm(t);
    const kids = [];
    if (t.text && t.text !== t.title) kids.push(h("p", { class: "wrote", text: "You wrote: " + t.text }));
    if (!isBusy && t.pile && !demo) kids.push(optionsRow(t));
    if (t.note) kids.push(h("p", { class: "note", text: t.note }));
    if (t.reminderNote && !reminderSynced(t)) kids.push(h("p", { class: "note", text: (t.reminderDone ? "Reminder not updated: " : "Reminder not added: ") + t.reminderNote }));
    const k = kinds(t); if (k) kids.push(k);
    const tb = teamBlock(t); if (tb) kids.push(tb);
    const mb = museBlock(t); if (mb) kids.push(mb);
    if (t.result) {
      const copyBtn = h("button", { class: "btn", type: "button", text: "Copy" });
      copyBtn.addEventListener("click", () => copy(t.result, copyBtn));
      const wk = agentOf(t), who = wk && t[wk].state === "done" ? "What " + AGENTS[wk].name + " did" : "What the agent made";
      kids.push(h("div", { class: "block" }, h("span", { class: "eyebrow", text: who }), h("pre", { class: "result" }, ...linkified(t.result)), h("div", { class: "btns" }, copyBtn)));
    }
    if (t.yourPart) kids.push(h("div", { class: "block" }, h("span", { class: "eyebrow", text: "Your part" }), h("p", { class: "yours", text: t.yourPart })));
    if (t.result && demo) kids.push(h("p", { class: "minrow", text: "Time saved: " + (t.minutes || 0) + " min" }));
    else if (t.result) {
      const inp = h("input", { id: "min-" + t.id, class: "min-input hold", type: "number", min: "0", max: "600", step: "5", value: String(t.minutes || 0), "aria-label": "Minutes saved" });
      inp.addEventListener("change", () => { t.minutes = Math.max(0, Math.min(600, Math.round(Number(inp.value) || 0))); t.minutesEdited = true; save(t); toast("Time saved updated."); });
      inp.addEventListener("blur", () => { if (pendingRender) render(); });
      kids.push(h("label", { class: "minrow", for: "min-" + t.id }, "Time saved", inp, "min"));
    }
    const btns = [];
    if (demo) { btns.push(...links(t)); if (btns.length) kids.push(h("div", { class: "btns" }, btns)); return h("div", { class: "detail" }, kids); }
    if (!isBusy && t.status === "needs_ok") btns.push(h("button", { class: "btn primary", type: "button", onclick: e => approve(t, e.currentTarget), text: approveLabel(t) }));
    btns.push(...links(t));
    if (needsReminder(t) && !remBusy.has(t.id))
      btns.push(h("button", { class: "btn", type: "button", text: t.reminderDone ? "Update reminder in Calendar" : "Add reminder to Calendar", onclick: () => { remFailed.delete(t.id); ensureReminder(t, true); } }));
    if (!isBusy && t.status !== "complete" && t.status !== "inbox") btns.push(h("button", { class: "btn" + (t.status === "needs_ok" ? "" : " primary"), type: "button", onclick: () => markComplete(t), text: "Mark complete" }));
    if (!isBusy && t.status === "complete") btns.push(h("button", { class: "btn", type: "button", onclick: () => reopen(t), text: "Reopen" }));
    if (!isBusy && t.pile && t.status !== "inbox" && !running) btns.push(h("button", { class: "btn", type: "button", onclick: () => { editing = null; Object.assign(t, { status: "queued", result: "", yourPart: "", needsOk: false, okLabel: "", note: "", email: null, event: null, gmailDone: false, gmailUrl: "", calendarDone: false, remove: null, removeDone: false, team: null }); save(t); toast("Queued again. Press Get it Done."); }, text: "Redo" }));
    if (!isBusy) {
      const del = h("button", { class: "btn warn" + (armed === t.id ? " armed" : ""), type: "button", text: armed === t.id ? "Click again to delete" : "Delete" });
      del.addEventListener("click", () => { if (armed === t.id) { armed = null; open = null; remove(t); toast("Deleted."); } else { armed = t.id; render(); } });
      btns.push(del);
    }
    kids.push(h("div", { class: "btns" }, btns));
    return h("div", { class: "detail" }, kids);
  }

  // Approve is the only place anything reaches Gmail or Calendar. Emails stay drafts; events invite nobody.
  async function approve(t, btn) {
    if (t.remove && t.remove.length && !t.removeDone) {
      if (!mcp) { toast("Google Calendar only works when this page is open on claude.ai."); return; }
      if (btn) { btn.disabled = true; btn.textContent = "Deleting…"; }
      const r = await removeReminders(t);
      if (!r.ok) {
        toast(r.msg);
        if (btn) { btn.disabled = false; btn.textContent = approveLabel(t); }
        render(); return;
      }
      t = tasks.get(t.id) || t;
      if (!t.email && !t.event) { t.status = "approved"; save(t); toast(plural(r.count, "reminder") + " deleted from Google Calendar."); return; }
    }
    if (t.email || t.event) {
      if (!mcp) { toast("Gmail and Calendar only work when this page is open on claude.ai."); return; }
      if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
      let where = "Gmail";
      try {
        if (t.email && !t.gmailDone) {
          const input = { subject: t.email.subject, body: t.email.body };
          if (t.email.to.length) input.to = t.email.to;
          const r = await mcp.callTool("Gmail", "create_draft", input);
          const p = (r && r.payload) || {};
          t.gmailDone = true; t.gmailUrl = safeLink(p.viewUrl, /(^|\.)google\.com$/); save(t);
        }
        where = "Google Calendar";
        if (t.event && !t.calendarDone) {
          const r = await upsertEvent(t, "calendar", eventInput(t.event));
          if (!r) { toast("This event is already being added. Check back in a minute."); if (btn) { btn.disabled = false; btn.textContent = approveLabel(t); } render(); return; }
          t = r.task; t.calendarDone = true; if (r.url) t.calendarUrl = r.url; save(t);
        }
      } catch (e) {
        toast(mcpMessage(e, where));
        if (btn) { btn.disabled = false; btn.textContent = approveLabel(t); }
        render(); return;
      }
    }
    t.status = "approved"; save(t);
    const bits = [];
    if (t.email) bits.push("Draft saved in Gmail, not sent");
    if (t.event) bits.push("added to your calendar, no invites sent");
    toast(bits.length ? bits.join(", ") + "." : "Approved. Nothing was sent: copy it and send it yourself.");
  }
  function kinds(t) {
    const out = [];
    if (t.email) out.push(h("span", { class: "kind mail", text: "Gmail draft" + (t.email.to.length ? " to " + t.email.to.join(", ") : "") + (t.gmailDone ? " · saved" : "") }));
    if (t.event) out.push(h("span", { class: "kind cal", text: "Calendar · " + eventWhen(t.event) + (t.calendarDone ? " · added" : "") }));
    if (t.team && t.team.state) out.push(h("span", { class: "kind team", text: "Team · " + teamStateText(t.team) }));
    if (t.remove && t.remove.length) out.push(h("span", { class: "kind cal", text: "Calendar · delete " + plural(t.remove.length, "reminder") + (t.removeDone ? " · deleted" : "") }));
    const ak = agentOf(t);
    if (ak && t[ak].state) out.push(h("span", { class: "kind muse", text: AGENTS[ak].name + " · " + museStateText(t[ak].state) }));
    else if (t.addedBy && AGENT_KEYS.some(k => AGENTS[k].name === t.addedBy)) out.push(h("span", { class: "kind muse", text: "Added by " + t.addedBy }));
    if (t.fromCal) out.push(h("span", { class: "kind rem", text: "From your Google Calendar" + (t.time ? " · " + reminderWhen(t) : "") }));
    else if (t.time && t.due) out.push(h("span", { class: "kind rem", text: "Reminder · " + reminderWhen(t) + (reminderOff(t) && !t.reminderDone ? " · deleted from Calendar" : remBusy.has(t.id) ? (t.reminderDone ? " · updating…" : " · adding…") : reminderSynced(t) ? " · in Google Calendar" : t.reminderDone ? " · Calendar not updated yet" : " · not added yet") }));
    return out.length ? h("div", { class: "kinds" }, out) : null;
  }
  function links(t) {
    const out = [];
    if (t.gmailUrl) out.push(h("a", { class: "btn", href: t.gmailUrl, target: "_blank", rel: "noopener", text: "Open draft in Gmail" }));
    if (t.calendarUrl) out.push(h("a", { class: "btn", href: t.calendarUrl, target: "_blank", rel: "noopener", text: "Open in Calendar" }));
    if (t.reminderUrl) out.push(h("a", { class: "btn", href: t.reminderUrl, target: "_blank", rel: "noopener", text: "Open reminder" }));
    const cu = t.fromCal && safeLink(t.fromCal.url, /(^|\.)google\.com$/);
    if (cu) out.push(h("a", { class: "btn", href: cu, target: "_blank", rel: "noopener", text: "Open in Calendar" }));
    return out;
  }

  // Each card has a tick, Open reminder and Edit right on it, so you don't need to open the task.
  function card(t, idx, list) {
    const isOpen = open === t.id, isBusy = busy.has(t.id), isDone = t.status === "complete", rested = restingRepeatIn(t, tasks.values());
    const isEditing = cardEdit === t.id && !isBusy;
    const tick = h("button", { class: "tick", type: "button", disabled: isBusy || demo,
      "aria-label": (isDone ? "Put back on the list: " : rested ? "Not done today after all: " : "Mark complete: ") + (t.title || t.text), text: isDone || rested ? "✓" : "",
      onclick: () => (isDone ? reopen(t) : rested ? undoRepeatDay(t) : markComplete(t)) });
    if (isDone || rested) tick.classList.add("on");
    const acts = [];
    if (!isDone && list && !demo) {
      const canUp = idx > 0, canDown = idx < list.length - 1 && list[idx + 1].status !== "complete";
      acts.push(h("span", { class: "mvs" },
        h("button", { id: "mvu-" + t.id, class: "btn mv", type: "button", disabled: !canUp, "aria-label": "Move up: " + (t.title || t.text), text: "↑", onclick: () => move(t, -1) }),
        h("button", { id: "mvd-" + t.id, class: "btn mv", type: "button", disabled: !canDown, "aria-label": "Move down: " + (t.title || t.text), text: "↓", onclick: () => move(t, 1) })));
    }
    if (!isDone && t.reminderUrl) acts.push(h("a", { class: "btn", href: t.reminderUrl, target: "_blank", rel: "noopener", text: "Open reminder" }));
    if (!isDone && !rested && !isBusy && !demo) acts.push(h("button", { class: "btn", type: "button", title: "Move it to tomorrow", text: "Tomorrow", onclick: () => snooze(t) }));
    if (!isDone && !demo) acts.push(timerButton(t));
    if (!isBusy && !demo) acts.push(h("button", { class: "btn", type: "button", "aria-expanded": String(isEditing), text: isEditing ? "Close" : "Edit",
      onclick: () => { cardEdit = isEditing ? null : t.id; ledgerEdit = null; render(true); if (!isEditing) document.getElementById("ce-title-" + t.id)?.focus(); } }));
    return h("article", { class: "task s-" + t.status + (isOpen ? " open" : "") },
      h("div", { class: "card-top" }, tick, h("button", { class: "task-head", type: "button", "aria-expanded": String(isOpen), onclick: () => { open = isOpen ? null : t.id; armed = null; editing = null; render(true); } },
        h("span", { class: "t" }, h("span", { class: "num", text: "#" + pad(t.num) }), h("span", { class: "title", text: t.title || t.text })),
        h("span", { class: "meta" },
          t.area ? h("span", { class: "area", text: t.area }) : null,
          restingRepeatIn(t, tasks.values()) ? h("span", { class: "pill good" }, h("span", { class: "dot" }), "Done for today") : statusPill(t),
          dueChip(t),
          repeatChip(t),
          timerChip(t),
          streakChip(t),
          filter === "repeat" ? weekDots(t) : null,
          SAVED.has(t.status) && t.minutes ? h("span", { class: "mins", text: "+" + t.minutes + " min" }) : null))),
      acts.length ? h("div", { class: "card-acts" }, acts) : null,
      isEditing ? h("div", { class: "card-edit" }, rowEditForm(t, "ce")) : null,
      timerPick === t.id && !isDone ? timerPicker(t) : null,
      isOpen ? detail(t) : null);
  }

  const ORDER = { flagged: 0, needs_ok: 1, doing: 2, checking: 2, your_turn: 3, queued: 4, approved: 5, done: 6, complete: 9 };
  // While you're typing in a task's fields, background updates wait so your typing isn't lost.
  function render(force) {
    const ae = document.activeElement;
    if (!force && ae && ae.classList && ae.classList.contains("hold")) { pendingRender = true; renderTop(); renderNext(); return; }
    pendingRender = false;
    renderTop(); renderNext(); renderFilters(); renderInbox(); renderPiles(); renderOk(); renderHelpers(); renderHistory(); renderNotion(); renderToday(); renderTemplates(); renderReview(); renderCheckin(); renderUsage(); renderCal(); renderGuardrails();
    if (tasks.size) pruneTimers();
    renderTimers();
  }

