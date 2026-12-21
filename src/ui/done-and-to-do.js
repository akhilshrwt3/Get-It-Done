  /* ---------- Done and still to do ---------- */
  function markComplete(t) { if (t.status !== "complete" && repeatsAfterToday(t)) return finishRepeatDay(t); if (t.status !== "complete") t.prevStatus = t.status; t.status = "complete"; t.completedAt = Date.now(); save(t); toast("Marked complete. It stays in your history."); }
  // Reopening puts a task back exactly where it was: waiting for your OK, approved, or your turn.
  function reopen(t) {
    // A finished day of a repeating task: unticking it brings the repeating task back for that day.
    if (t.repeatOf) {
      const parent = tasks.get(t.repeatOf);
      if (parent && parent.status !== "complete") {
        remove(t);
        const today = ymd(new Date());
        parent.due = t.due && t.due >= today ? t.due : today;
        save(parent); toast("Back on " + (parent.due === today ? "today's list." : shortDay(parent.due) + "."));
        return;
      }
    }
    const prev = t.prevStatus;
    let s;
    if (prev && STATUS[prev] && !["complete", "doing", "checking"].includes(prev)) s = prev;
    else if (t.needsOk && (t.gmailDone || t.calendarDone)) s = "approved";
    else if (t.needsOk && t.result) s = "needs_ok";
    else s = t.result ? (t.pile === "agent" ? "done" : "your_turn") : (t.pile ? "queued" : "inbox");
    t.status = s; t.completedAt = null; t.prevStatus = null; save(t);
    toast(s === "needs_ok" ? "Back in Waiting for your OK." : s === "approved" ? "Back on your list. The draft is still in Gmail." : "Back on your list.");
  }
  // Edit form on a task card: name, day, time, pile and life area in one go.
  function rowEditForm(t, prefix) {
    const id = s => (prefix || "le") + "-" + s + "-" + t.id;
    const f = {
      title: h("input", { id: id("title"), class: "edit-field hold", type: "text", maxlength: "120", value: t.title || t.text }),
      due: h("input", { id: id("due"), class: "hold", type: "date", value: t.due || "" }),
      time: h("input", { id: id("time"), class: "hold", type: "time", value: t.time || "" }),
      until: h("input", { id: id("until"), class: "hold", type: "date", value: t.repeatUntil || "", min: t.due || "" })
    };
    // Which days it repeats on: every day, weekdays, weekends, or days you pick.
    const cur = cleanDays(t.repeatDays), curKey = (cur || []).join(",");
    const mode = !cur ? "daily" : curKey === "1,2,3,4,5" ? "weekdays" : curKey === "0,6" ? "weekends" : "custom";
    f.mode = h("select", { id: id("mode"), class: "hold" },
      [["daily", "Every day"], ["weekdays", "Weekdays (Mon–Fri)"], ["weekends", "Weekends"], ["custom", "Pick days"]].map(([v, l]) => h("option", { value: v, selected: v === mode, text: l })));
    f.dayBoxes = [1, 2, 3, 4, 5, 6, 0].map(n => h("input", { type: "checkbox", class: "hold", id: id("d" + n), value: String(n), checked: !!(cur && cur.includes(n)) }));
    const dayRow = h("div", { class: "daypick", role: "group", "aria-label": "Days it repeats on" },
      f.dayBoxes.map(b => h("label", { class: "dayopt", for: b.id }, b, ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][Number(b.value)])));
    dayRow.hidden = mode !== "custom";
    f.mode.addEventListener("change", () => { dayRow.hidden = f.mode.value !== "custom"; });
    f.dayRow = dayRow;
    f.due.addEventListener("change", () => { f.until.min = f.due.value || ""; });
    const opts = [h("label", { class: "opt", for: id("due") }, "Due date", f.due), h("label", { class: "opt", for: id("time") }, "Time", f.time),
      h("label", { class: "opt", for: id("until"), title: "Leave empty for a one-off task" }, "Repeat until", f.until),
      h("label", { class: "opt", for: id("mode") }, "Repeat on", f.mode)];
    if (t.pile) {
      f.pile = h("select", { id: id("pile"), class: "hold" }, Object.entries(PILES).map(([k, p]) => h("option", { value: k, selected: k === t.pile, text: p.name })));
      f.area = h("select", { id: id("area"), class: "hold" }, AREAS.map(a => h("option", { value: a, selected: a === t.area, text: a[0].toUpperCase() + a.slice(1) })));
      opts.unshift(h("label", { class: "opt", for: id("pile") }, "Pile", f.pile), h("label", { class: "opt", for: id("area") }, "Life area", f.area));
    }
    f.title.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); saveRowEdit(t, f); } });
    return h("div", { class: "row-edit" },
      h("label", { class: "opt", for: id("title") }, "Task name", f.title),
      h("div", { class: "opts" }, opts),
      f.dayRow,
      h("p", { class: "wrote", text: "To repeat a task, pick its last day in \"Repeat until\" and which days in \"Repeat on\". Each time you tick it, it comes back on its next day. With a time, it gets a repeating reminder in Google Calendar." }),
      t.reminderDone && !t.repeatUntil ? h("p", { class: "wrote", text: "This task has a reminder in Google Calendar. A new name, day or time here moves that same reminder." }) : null,
      h("div", { class: "btns" },
        h("button", { class: "btn primary", type: "button", text: "Save changes", onclick: () => saveRowEdit(t, f) }),
        h("button", { class: "btn", type: "button", text: "Cancel", onclick: () => { ledgerEdit = null; cardEdit = null; todayEdit = null; render(true); } })));
  }
  function saveRowEdit(t, f) {
    const title = f.title.value.trim().slice(0, 120);
    if (title) t.title = title;
    const due = DATE_RE.test(f.due.value) ? f.due.value : "", time = TIME_RE.test(f.time.value) ? f.time.value : "";
    let until = DATE_RE.test(f.until.value) ? f.until.value : "";
    if (until && due && until <= due) { if (until < due) { toast("Pick a repeat day after the due date."); return; } until = ""; }
    if (until && !due) { toast("Set a due date to start the repeat from."); return; }
    const m = f.mode.value;
    let days = m === "weekdays" ? [1, 2, 3, 4, 5] : m === "weekends" ? [0, 6] : m === "custom" ? cleanDays(f.dayBoxes.filter(b => b.checked).map(b => Number(b.value))) : null;
    if (until && m === "custom" && !f.dayBoxes.some(b => b.checked)) { toast("Pick at least one day to repeat on."); return; }
    const oldUntil = t.repeatUntil || "", oldDays = daysKey(t.repeatDays), hadSeries = !!t.seriesUntil, oldSeriesDays = t.seriesDays || "";
    const repeatChanged = until !== oldUntil || (until && daysKey(days) !== oldDays);
    t.repeatUntil = until || null;
    t.repeatDays = until ? days : null;
    const whenChanged = due !== (t.due || "") || time !== (t.time || "") || repeatChanged;
    if (due !== (t.due || "")) t.dueAuto = false;
    t.due = due; t.time = time;
    // A repeating task starts on its first day that matches.
    if (until && due && !repeatsOn(due, t.repeatDays)) { const first = nextRepeatDay(due, t.repeatDays, until); if (first) t.due = first; }
    if (f.pile && PILES[f.pile.value] && f.pile.value !== t.pile) {
      t.pile = f.pile.value; t.order = null;
      if (t.status === "done" || t.status === "your_turn") t.status = t.pile === "agent" ? "done" : "your_turn";
    }
    if (f.area && AREAS.includes(f.area.value)) t.area = f.area.value;
    ledgerEdit = null; cardEdit = null; todayEdit = null; remFailed.delete(t.id); save(t); render(true);
    if (until && t.status !== "complete" && !time) {
      if (hadSeries) ensureSeries(t, false);
      toast("Saved. It repeats " + repeatLabel(t.repeatDays).toLowerCase() + " until " + shortDay(until) + ". Add a time to get reminders.");
    }
    else if (until && t.status !== "complete" && seriesNeeded(t)) ensureReminder(t, true);
    else if (until) toast("Saved your changes.");
    else if (hadSeries && mcp) {
      // It stopped repeating: its repeating reminder goes, and a one-off reminder takes over if it has a time.
      dropSeries(t).then(cur => { save(cur); if (needsReminder(cur)) ensureReminder(cur, true); else toast("Saved. It no longer repeats, and its repeating reminder was removed."); })
        .catch(e => toast("Saved, but " + mcpMessage(e, "Google Calendar")));
    }
    else if (needsReminder(t) && (whenChanged || t.reminderDone)) ensureReminder(t, true);
    else if (t.reminderDone && !(t.time && t.due)) clearReminder(t, true);
    else toast("Saved your changes.");
  }
  function renderTop() {
    const all = [...tasks.values()];
    // Same rule as the "This week" tab in history: from Monday, by the time a task was done.
    const weekStart = periodStart("week").getTime();
    const week = all.filter(t => t.status === "complete" && doneTime(t) >= weekStart);
    const f = fmt(week.reduce((s, t) => s + (t.minutes || 0), 0));
    $("weekDone").textContent = week.length + " done";
    $("weekMin").textContent = f.v + " " + f.u;
    const waiting = all.filter(t => t.status === "inbox" || t.status === "queued").length;
    const go = $("go");
    go.classList.toggle("running", running);
    $("goLabel").textContent = running ? "Stop" : "Get it Done";
    let msg;
    if (running) msg = "The helpers are on it. Watch them work below.";
    else if (statusMsg) msg = statusMsg;
    else if (waiting) msg = plural(waiting, "task") + " on the list, ready to go.";
    else msg = all.length ? "All caught up. Add more any time." : "Nothing on the list yet.";
    $("statusText").textContent = msg;
    $("status").classList.toggle("live", running || waiting > 0);
  }
  let userName = "", dayKey = "";
  function renderGreeting(name) {
    if (name != null) userName = name; name = userName; dayKey = ymd(new Date());
    const d = new Date(), hr = d.getHours();
    $("date").textContent = d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    $("hello").textContent = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    if (name) { $("name").textContent = name; $("nameWrap").hidden = false; }
  }
  // "Repeating" shows every task set to repeat daily, including ones already done for today.
  const isRepeatTask = t => !!(t.repeatUntil && !t.repeatOf);
  // Muse's tasks: handed to Muse (now or before) or added by Muse.
  // An agent's tasks: handed to it (now or before) or added by it.
  const isAgentTask = (k, t) => !!(t[k] || t[k + "Done"] || t.addedBy === AGENTS[k].name);
  const inFilter = t => filter === "all" || (filter === "repeat" ? isRepeatTask(t) : AGENTS[filter] ? isAgentTask(filter, t) : t.area === filter);
  function renderFilters() {
    const all = [...tasks.values()];
    const today = ymd(new Date());
    const reps = all.filter(t => isRepeatTask(t) && (t.status !== "complete" || t.repeatUntil >= today)).length;
    if (AGENTS[filter] && !all.some(t => isAgentTask(filter, t))) filter = "all";
    const opts = [["all", "All", all.length], ...AREAS.map(a => [a, a[0].toUpperCase() + a.slice(1), all.filter(t => t.area === a).length]),
      ["repeat", "↻ Repeating", reps], ...AGENT_KEYS.filter(k => all.some(t => isAgentTask(k, t))).map(k => [k, AGENTS[k].name, all.filter(t => isAgentTask(k, t)).length])];
    $("filters").replaceChildren(...kidsOf(...opts.map(([k, label, n]) => h("button", { class: "chip", type: "button", "aria-pressed": String(filter === k),
      onclick: () => { filter = k; try { localStorage.setItem("gid.filter", k); } catch (e) {} render(); } }, label, h("span", { class: "n", text: String(n) })))));
  }
  function renderInbox() {
    const inbox = [...tasks.values()].filter(t => t.status === "inbox").sort((a, b) => a.num - b.num);
    const el = $("inbox"); el.hidden = !inbox.length;
    el.replaceChildren(...kidsOf(...inbox.map(t => h("span", { class: "tag", title: t.text },
      h("span", { class: "tag-text", text: t.text }),
      running ? null : h("button", { class: "x", type: "button", "aria-label": "Remove " + t.text, text: "×", onclick: () => remove(t) })))));
  }
