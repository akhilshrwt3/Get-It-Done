  /* ---------- Evening check-in ---------- */
  // One daily 9 pm event in Google Calendar. Its note lists what's still open today and is refreshed while the
  // app is open, so the 9 pm pop-up shows what's left. Kept in the "_settings" record.
  let settings = {}, ckBusy = false, ckTimer = 0;
  function openToday() {
    const all = [...tasks.values()];
    return all.filter(t => t.status !== "complete" && !t.repeatOf && !restingRepeatIn(t, all) && (dueDays(t.due) ?? 0) <= 0)
      .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  }
  function checkinNote() {
    const list = openToday(), now = new Date();
    const when = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) + ", " + two(now.getHours()) + ":" + two(now.getMinutes());
    return (list.length ? "Still open today:\n" + list.slice(0, 25).map(t => "- " + (t.title || t.text) + (t.time ? " (" + t.time + ")" : "")).join("\n")
      : "Everything's done for today. Nice work.") + "\n\nAs of " + when + ". Open Get It Done to tick things off or move them to tomorrow.";
  }
  const noteCore = s => String(s || "").split("\n\nAs of")[0];
  function saveSettings(patch) {
    settings = Object.assign({}, settings, patch);
    if (col) col.doc("_settings").set(settings).catch(() => {});
  }
  let ckOpen = false;
  const ckTime = () => (settings.checkin && TIME_RE.test(settings.checkin.time || "")) ? settings.checkin.time : "21:00";
  const plus15 = hhmm => { const [a, b] = hhmm.split(":").map(Number), m = Math.min(a * 60 + b + 15, 23 * 60 + 59); return two(Math.floor(m / 60)) + ":" + two(m % 60); };
  const ckLabel = hhmm => { const [a, b] = hhmm.split(":").map(Number); return ((a % 12) || 12) + (b ? ":" + two(b) : "") + (a < 12 ? " am" : " pm"); };
  // Which days the check-in comes: every day, weekdays, weekends, days you pick, or one date only.
  // Stored on the check-in as days (null = every day) and once (a YYYY-MM-DD, or "" when it repeats).
  const ckDays = ck => (ck && !ck.once ? cleanDays(ck.days) : null);
  const ckRuleKey = ck => ck ? (ck.once ? "once:" + ck.once : "days:" + (ckDays(ck) || []).join(",")) : "";
  // A one-date check-in whose day has passed counts as no check-in.
  const ckLive = () => { const ck = settings.checkin; return ck && !(ck.once && ck.once < ymd(new Date())) ? ck : null; };
  function ckWhen(ck) {
    if (ck.once) return ck.once === ymd(new Date()) ? "today" : shortDay(ck.once);
    const d = ckDays(ck); return d ? daysWords(d) : "";
  }
  // "weekdays", "weekends" or "Mon, Sat"
  const daysWords = d => { const l = repeatLabel(d); return l === "Weekdays" || l === "Weekends" ? l.toLowerCase() : l; };
  function ckInput(time, rule) {
    const first = rule.once || nextRepeatDay(ymd(new Date()), rule.days, "") || ymd(new Date());
    const input = { summary: "Get It Done: what's left today", startTime: first + "T" + time + ":00", endTime: first + "T" + plus15(time) + ":00",
      description: checkinNote(), notificationLevel: "NONE", overrideReminders: [{ method: "popup", minutes: 0 }] };
    if (!rule.once) input.recurrenceData = [rruleFor(rule.days)];
    return { input, first };
  }
  async function addCheckin(time, rule) {
    if (!mcp || !col || ckBusy) return;
    if (!TIME_RE.test(time || "")) { toast("Pick a time for the check-in."); return; }
    if (rule.bad) { toast(rule.bad); return; }
    ckBusy = true; renderCheckin();
    try {
      const old = settings.checkin, wasLive = !!ckLive();
      const { input, first } = ckInput(time, rule);
      const r = await mcp.callTool("Google Calendar", "create_event", input);
      const pl = (r && r.payload) || {};
      saveSettings({ checkin: { eventId: eventIdOf(pl), url: eventLink(pl), note: noteCore(input.description), at: Date.now(), time, startDay: first, days: rule.days, once: rule.once } });
      // A check-in on other days replaces the old one, so only one is ever in Calendar.
      if (old && old.eventId && old.eventId !== eventIdOf(pl)) { try { await deleteEvent(old.eventId); } catch (e) {} }
      ckOpen = false;
      toast(rule.once ? "Added a check-in for " + (rule.once === ymd(new Date()) ? "today" : shortDay(rule.once)) + " at " + ckLabel(time) + "."
        : (wasLive ? "Check-in now at " : "Added a check-in at ") + ckLabel(time) + " " + (rule.days ? "on " + daysWords(rule.days) : "every day") + ".");
    } catch (e) { toast(mcpMessage(e, "Google Calendar")); }
    finally { ckBusy = false; renderCheckin(); }
  }
  // Same days, new time: the same event moves. New days: the old event is replaced (Calendar can't change its repeat).
  async function saveCheckin(time, rule) {
    const ck = ckLive();
    if (!ck) return addCheckin(time, rule);
    if (!mcp || ckBusy) return;
    if (!TIME_RE.test(time || "")) { toast("Pick a time for the check-in."); return; }
    if (rule.bad) { toast(rule.bad); return; }
    if (ckRuleKey(rule) !== ckRuleKey(ck)) return addCheckin(time, rule);
    if (time === ckTime()) { ckOpen = false; renderCheckin(); return; }
    if (!ck.eventId) { toast("This check-in can't be moved from here. Change its time in Google Calendar."); return; }
    ckBusy = true; renderCheckin();
    try {
      const day = ck.once || (DATE_RE.test(ck.startDay || "") ? ck.startDay : ymd(new Date(ck.at || Date.now())));
      await mcp.callTool("Google Calendar", "update_event", { eventId: ck.eventId, startTime: day + "T" + time + ":00", endTime: day + "T" + plus15(time) + ":00", notificationLevel: "NONE" });
      saveSettings({ checkin: Object.assign({}, ck, { time, startDay: day }) });
      ckOpen = false;
      toast("Check-in moved to " + ckLabel(time) + (ck.once ? "." : " " + (ckDays(ck) ? "on " + daysWords(ckDays(ck)) : "every day") + "."));
    } catch (e) { toast(mcpMessage(e, "Google Calendar")); }
    finally { ckBusy = false; renderCheckin(); }
  }
  async function removeCheckin() {
    const ck = settings.checkin;
    if (!ck || !mcp || ckBusy) return;
    ckBusy = true; renderCheckin();
    try {
      if (ck.eventId) await deleteEvent(ck.eventId);
      saveSettings({ checkin: null }); ckOpen = false;
      toast("Check-in removed from Google Calendar.");
    } catch (e) { toast(mcpMessage(e, "Google Calendar").replace("couldn't save it", "couldn't remove it")); }
    finally { ckBusy = false; renderCheckin(); }
  }
  async function refreshCheckin() {
    const ck = ckLive();
    if (!ck || !ck.eventId || !mcp || demo || ckBusy) return;
    const note = checkinNote();
    if (noteCore(note) === ck.note) return;
    ckBusy = true;
    try {
      await mcp.callTool("Google Calendar", "update_event", { eventId: ck.eventId, description: note, notificationLevel: "NONE" });
      saveSettings({ checkin: Object.assign({}, ck, { note: noteCore(note), at: Date.now() }) });
    } catch (e) { /* Tried again on the next change. */ }
    finally { ckBusy = false; }
  }
  function renderCheckin() {
    const chip = $("checkinChip"), panel = $("ckPanel"), ck = ckLive();
    const can = !!(mcp && col && !demo);
    chip.hidden = !can;
    panel.hidden = !can || !ckOpen;
    if (!can) return;
    chip.setAttribute("aria-expanded", String(ckOpen));
    chip.disabled = ckBusy;
    chip.title = ck ? "Check-in in Google Calendar. Its note lists what's still open that day. Click to change it." : "A Calendar reminder listing what's still open";
    const when = ck ? ckWhen(ck) : "";
    chip.replaceChildren(...kidsOf(...(ck ? [h("i", { class: "ndot" }), "Check-in · " + ckLabel(ckTime()) + (when ? " · " + when : "")] : [ckBusy ? "Adding check-in…" : "Add check-in"])));
    chip.onclick = () => { ckOpen = !ckOpen; renderCheckin(); if (ckOpen) $("ckTime")?.focus(); };
    if (ckOpen && !panel.contains(document.activeElement)) {
      const t = h("input", { id: "ckTime", type: "time", value: ck ? ckTime() : "21:00", "aria-label": "Check-in time" });
      const cur = ckDays(ck), curKey = (cur || []).join(",");
      const mode = ck && ck.once ? "once" : !cur ? "daily" : curKey === "1,2,3,4,5" ? "weekdays" : curKey === "0,6" ? "weekends" : "custom";
      const sel = h("select", { id: "ckMode", "aria-label": "Which days" },
        [["daily", "Every day"], ["weekdays", "Weekdays (Mon–Fri)"], ["weekends", "Weekends"], ["custom", "Pick days"], ["once", "One day only"]].map(([v, l]) => h("option", { value: v, selected: v === mode, text: l })));
      const boxes = [1, 2, 3, 4, 5, 6, 0].map(n => h("input", { type: "checkbox", id: "ckD" + n, value: String(n), checked: !!(cur && cur.includes(n)) }));
      const dayRow = h("div", { class: "daypick", role: "group", "aria-label": "Days for the check-in" },
        boxes.map(b => h("label", { class: "dayopt", for: b.id }, b, DAY_SHORT[Number(b.value)])));
      const date = h("input", { id: "ckDate", type: "date", min: ymd(new Date()), value: ck && ck.once ? ck.once : ymd(new Date()), "aria-label": "Check-in date" });
      const dateLab = h("label", { for: "ckDate" }, "On", date);
      const sync = () => { dayRow.hidden = sel.value !== "custom"; dateLab.hidden = sel.value !== "once"; };
      sel.addEventListener("change", sync); sync();
      const rule = () => {
        const m = sel.value;
        if (m === "once") return DATE_RE.test(date.value) && date.value >= ymd(new Date()) ? { days: null, once: date.value } : { bad: "Pick today or a later date." };
        if (m === "custom") { const d = boxes.filter(b => b.checked).map(b => Number(b.value)); return d.length ? { days: cleanDays(d), once: "" } : { bad: "Pick at least one day." }; }
        return { days: m === "weekdays" ? WEEKDAYS.slice() : m === "weekends" ? WEEKENDS.slice() : null, once: "" };
      };
      const go = () => saveCheckin(t.value, rule());
      t.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); go(); } });
      const u = ck ? safeLink(ck.url, /(^|\.)google\.com$/) : "";
      panel.replaceChildren(...kidsOf(
        h("label", { for: "ckTime" }, "At", t),
        h("label", { for: "ckMode" }, "Repeat", sel),
        dateLab, dayRow,
        h("button", { class: "btn primary", type: "button", disabled: ckBusy, text: ckBusy ? "Saving…" : ck ? "Save" : "Add check-in", onclick: go }),
        u ? h("a", { class: "btn", href: u, target: "_blank", rel: "noopener", text: "Open in Calendar" }) : null,
        ck ? h("button", { class: "btn warn", type: "button", disabled: ckBusy, text: "Turn off", onclick: removeCheckin }) : null,
        h("button", { class: "btn", type: "button", text: "Cancel", onclick: () => { ckOpen = false; renderCheckin(); } }),
        h("p", { class: "hint", text: ck ? "A new time moves your check-in. New days replace it with one for those days." : "Adds one event to Google Calendar on the days you choose. Its note lists what's still open that day and updates while this app is open." })));
    }
    if (ck) { clearTimeout(ckTimer); ckTimer = setTimeout(refreshCheckin, 20000); }
  }


