  /* ---------- One Calendar event per task ---------- */
  // Each task owns at most one reminder event and one approved event. Their ids are kept on the task in
  // your saved tasks, so an edit updates the same event and a retry never adds a second one.
  // Before a create, Calendar is searched for the task's reference, which is written into the event's description,
  // so an event the task lost track of is reused. The task is also marked pending (saved, so other tabs and
  // devices see it too), in case the page closes or the call fails after Calendar already made the event.
  const TAB = uid(), PENDING_MS = 2 * 60 * 1000;
  function idFromLink(url) {
    try {
      const eid = new URL(url).searchParams.get("eid"); if (!eid) return "";
      let b = eid.replace(/-/g, "+").replace(/_/g, "/"); while (b.length % 4) b += "=";
      return atob(b).split(" ")[0] || "";
    } catch (e) { return ""; }
  }
  function eventIdOf(p) {
    if (!p || typeof p !== "object") return "";
    const ev = p.event && typeof p.event === "object" ? p.event : p;
    const id = ev.id || ev.eventId || p.id || p.eventId;
    return typeof id === "string" && id ? id : idFromLink(ev.htmlLink || p.htmlLink);
  }
  const eventLink = p => safeLink(p && (p.htmlLink || (p.event && p.event.htmlLink)), /(^|\.)google\.com$/);
  const eventRef = (t, kind) => "gid-" + t.id + "-" + kind;
  // Tasks saved before ids were kept only have the event's link, which carries its id.
  const storedEventId = (t, kind) => t[kind + "EventId"] || (kind === "reminder" ? (t.reminderDone ? idFromLink(t.reminderUrl) : "") : idFromLink(t.calendarUrl));
  async function findEvent(ref, day) {
    const next = new Date(day + "T00:00:00"); next.setDate(next.getDate() + 1);
    const r = await mcp.callTool("Google Calendar", "list_events", { fullText: ref, startTime: day + "T00:00:00", endTime: ymd(next) + "T00:00:00", pageSize: 10 });
    const p = (r && r.payload) || {};
    const list = (Array.isArray(p) ? p : p.events || p.items || []).filter(e => e && typeof e === "object");
    const hit = list.find(e => String(e.description || "").includes(ref)) || (list.length === 1 && list[0].description == null ? list[0] : null);
    return hit ? { id: eventIdOf(hit), url: eventLink(hit) } : null;
  }
  // Returns { task, id, url } once the event exists and matches input, or null when another tab or device is already creating it.
  async function upsertEvent(t, kind, input) {
    const ref = eventRef(t, kind), pk = kind + "Pending", ik = kind + "EventId";
    input = { ...input, description: (input.description ? input.description + "\n\n" : "") + "Get It Done ref: " + ref };
    const cur = () => tasks.get(t.id);
    let id = storedEventId(t, kind), url = "";
    const pend = t[pk];
    if (!id) {
      if (pend && pend.tab !== TAB && Date.now() - pend.at < PENDING_MS) return null;
      try {
        const found = await findEvent(ref, pend ? pend.day : input.startTime.slice(0, 10));
        if (found && found.id) ({ id, url } = found);
      } catch (e) {
        // After a create that may have gone through we can't tell without the lookup, so we only go on when the
        // page simply isn't allowed to look. With no such create, a failed lookup doesn't hold the event up.
        if (pend && (!e || e.code !== "not_granted")) throw e;
      }
    }
    if (id) {
      const { allDay, ...rest } = input;
      const r = await mcp.callTool("Google Calendar", "update_event", { eventId: id, allDay: !!allDay, ...rest });
      const x = cur(); if (!x) return null;
      x[ik] = id; x[pk] = null;
      return { task: x, id, url: eventLink((r && r.payload) || {}) || url };
    }
    const base = cur() || t;
    base[pk] = { at: Date.now(), tab: TAB, day: input.startTime.slice(0, 10) }; save(base);
    let r;
    try { r = await mcp.callTool("Google Calendar", "create_event", input); }
    catch (e) {
      // These codes mean Calendar never got the request, so a retry can create without looking first.
      const x = cur(); if (x && e && STOP_CODES.has(e.code)) { x[pk] = null; save(x); }
      throw e;
    }
    const p = (r && r.payload) || {};
    const x = cur(); if (!x) return null;
    id = eventIdOf(p);
    x[ik] = id || ""; x[pk] = null;
    return { task: x, id, url: eventLink(p) };
  }
