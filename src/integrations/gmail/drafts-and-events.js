  /* ---------- Gmail + Calendar ---------- */
  function todayText() {
    const d = new Date();
    let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    return d.toLocaleDateString("en-GB", { weekday: "long" }) + " " + ymd(d) + ", " + two(d.getHours()) + ":" + two(d.getMinutes()) + (tz ? " (" + tz + ")" : "");
  }
  function cleanEmail(e) {
    if (!e || typeof e !== "object") return null;
    const body = cleanText(e.body, 8000);
    if (!body) return null;
    const to = (Array.isArray(e.to) ? e.to : []).map(x => String(x).trim()).filter(x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)).slice(0, 10);
    return { to, subject: cleanText(e.subject, 200), body };
  }
  function cleanEvent(e) {
    if (!e || typeof e !== "object") return null;
    const date = String(e.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const time = v => (/^\d{2}:\d{2}$/.test(String(v || "")) ? String(v) : "");
    return { title: cleanText(e.title, 200) || "Event", date, start: time(e.start), end: time(e.end),
      location: cleanText(e.location, 200), notes: cleanText(e.notes, 2000) };
  }
  function eventInput(ev) {
    const input = { summary: ev.title, notificationLevel: "NONE" };
    if (!ev.start) {
      const d = new Date(ev.date + "T00:00:00"); d.setDate(d.getDate() + 1);
      Object.assign(input, { allDay: true, startTime: ev.date + "T00:00:00", endTime: ymd(d) + "T00:00:00" });
    } else {
      let end = ev.end;
      if (!end || end <= ev.start) {
        const [hh, mm] = ev.start.split(":").map(Number); const m = Math.min(hh * 60 + mm + 60, 23 * 60 + 59);
        end = two(Math.floor(m / 60)) + ":" + two(m % 60);
      }
      Object.assign(input, { startTime: ev.date + "T" + ev.start + ":00", endTime: ev.date + "T" + end + ":00" });
    }
    if (ev.location) input.location = ev.location;
    if (ev.notes) input.description = ev.notes;
    return input;
  }
  function eventWhen(ev) {
    const d = new Date(ev.date + "T00:00:00");
    const day = d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
    return day + (ev.start ? ", " + ev.start + (ev.end ? " to " + ev.end : "") : ", all day");
  }
  function safeLink(url, host) {
    try { return typeof url === "string" && url.startsWith("https://") && host.test(new URL(url).hostname) ? url : ""; } catch (e) { return ""; }
  }
  function approveLabel(t) {
    if (t.remove && t.remove.length) return t.email || t.event ? "Approve and delete reminders" : "Delete from Calendar";
    if (t.email && t.event) return "Save to Gmail + Calendar";
    if (t.email) return "Save draft to Gmail";
    if (t.event) return "Add to Calendar";
    return "Approve";
  }
  function mcpMessage(e, where) {
    const code = e && e.code;
    if (code === "needs_reauth" || code === "server_not_connected" || code === "server_not_found")
      return where + " isn't connected. Connect it in your claude.ai settings, then click again.";
    if (code === "not_granted" || code === "consent_required" || code === "approval_required")
      return "The page wasn't allowed to use " + where + ". Click again to allow it.";
    if (code === "rate_limited") return where + " is busy. Try again in a minute.";
    return where + " couldn't save it. Check the details and try again.";
  }

