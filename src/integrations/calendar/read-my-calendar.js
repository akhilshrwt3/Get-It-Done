  /* ---------- Your Google Calendar → tasks ---------- */
  // When it's on, the app reads your calendar every 5 minutes while it's open and adds your own events for the
  // next few days as tasks with their times ("only I can do it", no helpers). They already are in Calendar, so
  // the app makes no second reminder for them, and it never changes or deletes your events. An event you move
  // or rename moves or renames its task (unless you changed the task here); an event you delete takes its open
  // task with it. A task you delete here isn't added again. The app's own reminders and check-ins, declined
  // invitations, cancelled events and working-location entries are skipped.
  let calTimer = 0, calBusy = false, calOpen = false, calLast = 0, calErr = "";
  const calCfg = () => Object.assign({ on: false, days: 2, ignore: [] }, settings.calImport || {});
  function calSoon(ms) { clearTimeout(calTimer); calTimer = setTimeout(calRead, ms); }
  // Same thing, added twice by different routes (your calendar, Muse or Duet in Notion): same day and time,
  // and the shorter name's main words nearly all in the other.
  const STOP = new Set(["a", "an", "the", "to", "for", "of", "on", "in", "at", "with", "and", "my", "your", "attend", "join", "go", "do"]);
  const nameWords = x => new Set(String(x || "").toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 1 && !STOP.has(w)));
  function sameThing(a, title, due, time) {
    if (!a || a.status === "complete" || (a.due || "") !== (due || "") || (a.time || "") !== (time || "")) return false;
    const A = nameWords(a.title || a.text), B = nameWords(title);
    if (!A.size || !B.size) return false;
    let n = 0; for (const w of A) if (B.has(w)) n++;
    return n / Math.min(A.size, B.size) >= 0.6;
  }
  const findSame = (title, due, time, skip) => [...tasks.values()].find(x => x !== skip && sameThing(x, title, due, time)) || null;
  const isDeclined = e => Array.isArray(e.attendees) && e.attendees.some(a => a && a.self && a.responseStatus === "declined");
  function calFields(e) {
    const s = e.start || {}, title = cleanText(String(e.summary || ""), 200) || "Calendar event";
    if (s.dateTime) { const d = new Date(s.dateTime); if (isNaN(d)) return null; return { title, due: ymd(d), time: two(d.getHours()) + ":" + two(d.getMinutes()) }; }
    if (DATE_RE.test(s.date || "")) return { title, due: s.date, time: "" };
    return null;
  }
  async function calRead() {
    const cfg = calCfg();
    clearTimeout(calTimer);
    if (!cfg.on || !mcp || !col || demo) return;
    if (calBusy) { calSoon(60000); return; }
    calBusy = true;
    try {
      const today = ymd(new Date()), end = dayPlus(today, Math.max(1, Math.min(14, cfg.days)));
      const events = []; let token = "";
      for (let i = 0; i < 4; i++) {
        const input = { startTime: today + "T00:00:00", endTime: end + "T00:00:00", pageSize: 250, orderBy: "startTime" };
        if (token) input.pageToken = token;
        const p = nParse(await mcp.callTool("Google Calendar", "list_events", input)).obj || {};
        events.push(...(Array.isArray(p) ? p : p.events || p.items || []).filter(e => e && typeof e === "object"));
        token = !Array.isArray(p) && typeof p.nextPageToken === "string" ? p.nextPageToken : "";
        if (!token) break;
      }
      const ignore = new Set(cfg.ignore || []), seen = new Set(), dupes = [];
      const have = new Map([...tasks.values()].filter(t => t.fromCal && t.fromCal.id).map(t => [t.fromCal.id, t]));
      let added = 0;
      for (const e of events) {
        const id = eventIdOf(e);
        if (!id || fromApp(e) || e.status === "cancelled" || isDeclined(e)) continue;
        if (e.eventType && !/^(default|fromGmail|from_gmail)$/i.test(String(e.eventType))) continue;
        const f = calFields(e); if (!f) continue;
        seen.add(id);
        if (ignore.has(id)) continue;
        const t = have.get(id), link = eventLink(e);
        if (!t && findSame(f.title, f.due, f.time)) { ignore.add(id); dupes.push(id); continue; }
        if (!t) {
          const n = newTask(f.title);
          Object.assign(n, { text: f.title, pile: "me", area: Array.isArray(e.attendees) && e.attendees.length > 1 ? "work" : "home", status: "your_turn", quick: true, weight: "light",
            due: f.due, dueAuto: false, time: f.time, fromCal: { id, url: link, title: f.title, due: f.due, time: f.time, at: Date.now() } });
          tasks.set(n.id, n); save(n); added++;
        } else if (t.status !== "complete") {
          // Follow changes made in Calendar, unless you've changed the task here since it was added.
          const fc = t.fromCal, untouched = t.title === fc.title && t.due === fc.due && (t.time || "") === fc.time;
          if (untouched && (fc.title !== f.title || fc.due !== f.due || fc.time !== f.time)) {
            Object.assign(t, { title: f.title, text: f.title, due: f.due, time: f.time }); t.fromCal = Object.assign({}, fc, { title: f.title, due: f.due, time: f.time, url: link || fc.url }); save(t);
          }
        }
      }
      // An event deleted from Calendar takes its open task with it (one moved outside the days read comes back when it's near).
      for (const [id, t] of have) if (!seen.has(id) && t.status !== "complete" && t.due >= today && t.due < end) remove(t, true);
      // Events already on your list (for example added by Duet or Muse) are remembered so they aren't checked again.
      if (dupes.length) { const c = calCfg(); saveSettings({ calImport: Object.assign({}, c, { ignore: [...(c.ignore || []).filter(x => !dupes.includes(x)), ...dupes].slice(-300) }) }); }
      calErr = ""; calLast = Date.now();
      if (added) toast("Added " + plural(added, "task") + " from your Google Calendar.");
    } catch (e) { calErr = mcpMessage(e, "Google Calendar"); }
    finally { calBusy = false; renderCal(); if (calCfg().on) calSoon(5 * 60000); }
  }
  function renderCal(force) {
    const chip = $("calChip"), panel = $("calPanel");
    const can = !!(mcp && col && !demo), cfg = calCfg();
    chip.hidden = !can; panel.hidden = !can || !calOpen;
    if (!can) return;
    chip.setAttribute("aria-expanded", String(calOpen)); chip.classList.toggle("err", !!(cfg.on && calErr));
    chip.title = calErr || (cfg.on ? "Your own Google Calendar events are added as tasks" : "Add your Google Calendar events as tasks");
    const n = [...tasks.values()].filter(t => t.fromCal && t.status !== "complete").length;
    chip.replaceChildren(...kidsOf(cfg.on ? h("i", { class: "ndot" }) : null, cfg.on ? "From Calendar · " + (calErr ? "couldn't read" : plural(n, "task")) : "Read my Calendar"));
    chip.onclick = () => { calOpen = !calOpen; renderCal(); };
    if (!calOpen || (!force && panel.contains(document.activeElement))) return;
    const on = h("input", { type: "checkbox", id: "calOn", checked: cfg.on });
    on.addEventListener("change", () => { saveSettings({ calImport: Object.assign({}, calCfg(), { on: on.checked }) }); if (on.checked) { toast("Reading your Google Calendar…"); calSoon(100); } else { clearTimeout(calTimer); toast("Stopped reading your calendar. Tasks already added stay."); } renderCal(true); $("calOn")?.focus(); });
    const days = h("select", { id: "calDays" }, [[2, "Today and tomorrow"], [3, "Next 3 days"], [7, "Next 7 days"]].map(([v, l]) => h("option", { value: String(v), selected: cfg.days === v, text: l })));
    days.addEventListener("change", () => { saveSettings({ calImport: Object.assign({}, calCfg(), { days: Number(days.value) }) }); if (calCfg().on) calSoon(100); renderCal(true); $("calDays")?.focus(); });
    panel.replaceChildren(...kidsOf(
      h("label", { for: "calOn" }, on, "Add my Google Calendar events as tasks"),
      h("label", { for: "calDays" }, "Read", days),
      cfg.on ? h("button", { class: "btn", type: "button", text: calBusy ? "Reading…" : "Read now", disabled: calBusy, onclick: () => calSoon(0) }) : null,
      h("button", { class: "btn", type: "button", text: "Close", onclick: () => { calOpen = false; renderCal(); } }),
      h("p", { class: "hint", text: (calErr ? "Last try: " + calErr + " " : calLast ? "Last read " + new Date(calLast).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + ". " : "")
        + "While the app is open it reads your calendar every 5 minutes and adds your own events as tasks with their times. They're already in Calendar, so no second reminder is made, and the app never changes or deletes your events. Moving or renaming an event updates its task; deleting the event removes its open task. A task you delete here isn't added again. The app's own reminders and declined invitations are skipped." })));
  }

