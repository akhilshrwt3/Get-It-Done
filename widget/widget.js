// Get It Done, the iPhone widget. Reads your Notion copy of the tasks and ticks Done there.
// It is NOT part of index.html: see widget/README.md. Put your own Notion view id in VIEW below.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);

const { gray, t, second, hero, round, main, quiet, root } = system({ ground: { light: "#3F41C4", dark: "#1B1C4A" }, well: { light: "#5557D2", dark: "#2B2D66" }, ink: "#FFFFFF", gray: "#FFFFFFCC", accent: "#FFC93C", muted: "#FFFFFFB3" });
const VIEW = "view://YOUR-VIEW-ID", LATE_INK = "#FFC2B8", FAINT = "#FFFFFF40", YELLOW = "#FFC93C";
const EVERY = 30, STALE = 2 * EVERY * 60000, KEEP = 24, SOON = 30 * 60000, LEFT = { maxWidth: "infinity", frameAlign: "leading" }, P = { privacy: true };
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const str = v => (typeof v === "string" ? v.trim() : "");
const pageOf = u => (/^https:\/\/app\.notion\.com\/p\/([0-9a-f]{32})$/.exec(str(u).split("?")[0]) ?? [])[1];
const sum = o => Object.values(o ?? {}).reduce((a, b) => a + b, 0);

// What a render needs, for the chosen life area.
const viewOf = ctx => {
  const s = ctx.state, area = settingsOf(ctx).category, all = area === "All", mine = x => all || x.area === area, today = dayOf(ctx.now, ctx.timeZone);
  const day = x => dayOf(x.due, ctx.timeZone), time = x => (x.timed ? new Date(x.due).getTime() : 0);
  // First what is late or today, in the order of the clock, then the days to come. Weeks late goes last.
  const rank = x => { const n = day(x) - today; return isNaN(n) ? 4e6 : n < -7 ? 5e6 - n : n * 1e4 + (x.timed ? (time(x) / 60000) % 1440 / 1440 : 1); };
  const list = s.tasks.filter(mine).sort((x, y) => rank(x) - rank(y) || time(x) - time(y));
  const left = [...list, ...s.rest.filter(mine)].filter(x => day(x) <= today).length, doneOn = d => (all ? sum(s.done[d]) : s.done[d]?.[area] ?? 0);
  return { area, all, today, day, time, list, left, doneOn, done: doneOn(today), total: left + doneOn(today), more: s.cut ? "+" : "" };
};
const clock = (ctx, ms) => formatOf(ctx.locale, { hour: "numeric", minute: "2-digit", hour12: ctx.units?.hours !== 24, timeZone: ctx.timeZone }).format(new Date(ms));
const when = (ctx, v, x) => { const n = v.day(x) - v.today;
  if (isNaN(n)) return "No date";
  if (n < 0) return count(-n, "day") + " late";
  if (!n) return x.timed ? (v.time(x) < ctx.now ? "Late, " : "") + clock(ctx, v.time(x)) : "Today";
  return n === 1 ? "Tomorrow" : sayDay(v.today + n, ctx.locale, n < 7 ? { weekday: "long" } : { month: "short", day: "numeric" }); };
const isLate = (ctx, v, x) => v.day(x) < v.today || (v.day(x) === v.today && x.timed && v.time(x) < ctx.now);

// The day strip: 1 tile for each task of today, a filled one is done. Too many for tiles: 1 bar.
const strip = (v, w, h) => { const fit = Math.floor((w + 4) / (Math.min(h, 16) + 4)), n = v.total, wide = n ? (w - 4 * (n - 1)) / n : 0;
  if (n && n <= fit) return HStack({ spacing: 4, height: h, ...LEFT, label: "Tasks of today" }, Array.from({ length: n }, (_, i) => RoundedRectangle({ radius: Math.min(6, h / 3), fill: i < v.done ? YELLOW : FAINT, width: wide, height: h, ...P })));
  return ZStack({ align: "leading", width: w, height: h, clip: "capsule", label: "Tasks of today" }, Rectangle({ fill: FAINT, width: w, height: h }), v.done ? Rectangle({ fill: YELLOW, width: Math.max(h, w * v.done / n), height: h, ...P }) : null); };

const again = o => round("arrow-clockwise", "Refresh", "refresh", {}, o);
const key = (ctx, x, width = 88) => { const on = ctx.state.armed?.id === x.id && ctx.state.armed.until > ctx.now;
  return (on ? main : quiet)(on ? "Tap again" : "Done", "done", { id: x.id }, { width, height: 32, padding: 0, font: 13 }); };
const due = (ctx, v, x, o) => second(when(ctx, v, x), 13, { ...P, color: isLate(ctx, v, x) ? LATE_INK : gray, ...o });
const row = (ctx, v, h) => x => HStack({ spacing: 12, height: h, maxWidth: "infinity" },
  VStack({ align: "leading", spacing: 4, height: h, ...LEFT }, t(x.name, 13, "semibold", { ...P, ...LEFT }),
    HStack({ spacing: 4, ...LEFT }, due(ctx, v, x, { fixedSize: true }), x.area && v.all ? second("· " + x.area, 13, P) : null)), key(ctx, x));
const smallRow = (ctx, v, h) => x => VStack({ align: "leading", spacing: 0, height: h, ...LEFT }, VStack({ align: "leading", spacing: 6, ...LEFT }, t(x.name, 13, "semibold", { ...P, lineLimit: 2, lineGap: 0, textAlign: "leading", ...LEFT }), due(ctx, v, x, { minHeight: 16 })),
  Spacer({ minLength: 0 }), key(ctx, x, ctx.width - 40));
const rows = (ctx, v, title, room, most, o = {}) => { const small = ctx.family === "small", n = Math.max(1, Math.min(most, v.list.length)), h = small ? room : Math.min(o.tall ?? 60, Math.floor(room / n));
  return List({ id: "tasks", spacing: 0 }, Header({ height: o.head ?? 32, padding: { trailing: o.pad ?? 0 } }, t(title, o.font ?? 15, "semibold", { minScale: 0.8, contentTransition: "numericText", accentable: true, ...LEFT })), v.list.map((small ? smallRow : row)(ctx, v, h))); };

const headline = v => (v.left ? count(v.left + v.more, "task") + " left" : "All done");
const top = (v, w, refresh = true) => VStack({ align: "leading", spacing: 8, ...LEFT }, ZStack({ align: "topTrailing", maxWidth: "infinity" },
  VStack({ align: "leading", spacing: 2, ...LEFT }, second(v.all ? "Today" : v.area + " today", 15, { height: 19 }), t(headline(v), 34, "bold", { height: 42, minScale: 0.7, contentTransition: "numericText", accentable: true })), refresh ? again({ frameAlign: "topTrailing" }) : null), strip(v, w, 16));
const week = (ctx, v, h) => VStack({ align: "leading", spacing: 8, ...LEFT }, t("Done in 7 days", 15, "semibold"),
  HStack({ align: "bottom", spacing: 8, maxWidth: "infinity" }, (() => { const days = Array.from({ length: 7 }, (_, i) => v.today - 6 + i), max = Math.max(4, ...days.map(v.doneOn));
    return days.map(d => VStack({ spacing: 4, maxWidth: "infinity" }, second(String(v.doneOn(d)), 13, P), RoundedRectangle({ radius: 4, fill: v.doneOn(d) ? (d === v.today ? YELLOW : "#FFFFFFB3") : FAINT, maxWidth: "infinity", height: Math.max(4, v.doneOn(d) / max * h), ...P }), second(sayDay(d, ctx.locale, { weekday: "short" }), 13))); })()));

const calm = (ctx, v, whole = true) => { const s = ctx.state, small = ctx.family === "small", [big, note, icon] = !s.at ? (ctx.loadError ? ["No tasks now", "Not loaded", "cloud-slash"] : ["Opening", "One moment", "list-checks"]) : ["All done", v.all || small ? "No open tasks" : "No open " + v.area + " tasks", "check-circle"];
  return VStack({ align: "leading", spacing: 8, ...FULL, frameAlign: "leading" }, HStack({ align: "top", maxWidth: "infinity" }, Icon(icon, { font: small ? 28 : 34, style: "fill", color: YELLOW }), Spacer(), whole ? again({ frameAlign: "topTrailing" }) : null), whole ? Spacer({ minLength: 0 }) : null, hero(note, big, small ? 17 : 28)); };

// No Link: a widget with a connector can't link to claude.ai, so a tap opens Claude itself.
widget = {
  layout: 2,
  settings: { category: { title: "Category", type: "list", choices: ["All", "Work", "Home", "Family", "Money", "Health"], default: "All" } },
  initialState: { tasks: [], rest: [], done: {}, cut: false, at: 0, armed: null }, refreshMinutes: EVERY,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    const s = ctx.state, start = Date.now(), today = dayOf(ctx.now, ctx.timeZone), openRows = [], done = {}; let cursor = null, more = true;
    // The view has the latest due day first. 4 pages at most.
    for (let page = 0; page < 4 && more && (!page || Date.now() - start < 9000); page++) {
      const { data: d } = await connector.call("notion-query-data-sources", { data: { mode: "view", view_url: VIEW, page_size: 100, filter_properties: ["Task", "Done", "Status", "Due", "Life area", "Completed on"], ...(cursor ? { start_cursor: cursor } : {}) } });
      if (!d || !Array.isArray(d.results)) throw new Error("notion-query-data-sources gave another shape");
      for (const r of d.results) { const id = pageOf(r?.url), name = str(r?.Task), area = str(r?.["Life area"]), at = str(r?.["date:Due:start"]);
        if (!id || !name || r.Status === "Deleted in app" || /^[^A-Za-z0-9]*guardrail(\s+alert)?\s*[:\-\u2013\u2014]/i.test(name)) continue;
        if (r.Done === "__YES__" || r.Done === true) { const day = dayOf(str(r["date:Completed on:start"]) || at, ctx.timeZone); if (day > today - 7 && day <= today) { done[day] ??= {}; done[day][area || "None"] = (done[day][area || "None"] ?? 0) + 1; } }
        else openRows.push({ id, name: name.slice(0, 120), area, due: at, timed: Number(r["date:Due:is_datetime"]) === 1 }); }
      cursor = str(d.next_cursor); more = !!(d.has_more && cursor);
    }
    const near = x => { const n = dayOf(x.due, ctx.timeZone) - today; return isNaN(n) ? 1e6 : n < -7 ? 2e6 - n : n; };
    openRows.sort((x, y) => near(x) - near(y));
    Object.assign(s, { tasks: openRows.slice(0, KEEP), rest: openRows.slice(KEEP, KEEP + 300).map(x => ({ due: x.due, area: x.area })), done, cut: more, at: ctx.now });
  },
  timeline(ctx) { const v = viewOf(ctx), times = v.list.filter(x => x.timed && v.time(x) > ctx.now).slice(0, 3).flatMap(x => [v.time(x) - SOON, v.time(x) + 1000]);
    return [...new Set([ctx.state.armed?.until, new Date(ctx.now).setHours(24, 0, 1, 0), ...times])].filter(x => x > ctx.now).sort((x, y) => x - y).map(at => ({ at, state: { armed: null } })); },
  relevantNow(ctx) { const v = viewOf(ctx); return v.list.some(x => x.timed && v.time(x) - SOON <= ctx.now && v.time(x) > ctx.now); },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    // The first call can send nothing and throw with confirm: true.
    async done(ctx, a) { const s = ctx.state, x = s.tasks.find(y => y.id === a.id);
      if (!x) return;
      try { await connector.call("notion-update-page", { page_id: x.id, command: "update_properties", properties: { Done: "__YES__" } }); } catch (e) { if (!e.confirm) throw e; s.armed = { id: x.id, until: ctx.now + 20000 }; return; }
      const today = dayOf(ctx.now, ctx.timeZone), k = x.area || "None";
      s.tasks = s.tasks.filter(y => y.id !== x.id); s.armed = null;
      s.done[today] ??= {}; s.done[today][k] = (s.done[today][k] ?? 0) + 1;
    },
  },
  render(ctx) {
    const f = ctx.family, v = viewOf(ctx), W = ctx.width - 40, H = ctx.height - 32, base = { ...root, align: "leading", padding: { horizontal: 4 } }, wide = f === "extraWide", xl = f === "extraLarge";
    if (!v.list.length && !wide && (f === "small" || f === "medium" || !ctx.state.at)) return VStack({ ...base, padding: 4, spacing: 0 }, calm(ctx, v));
    if (f === "small") return VStack({ ...base, spacing: 2 }, strip(v, W, 6), rows(ctx, v, v.left ? v.left + v.more + " left" : "All done", H - 36, 1, { head: 28 }));
    const corner = again({ frameAlign: "trailing" });
    if (f === "medium") return VStack({ ...base, spacing: 2 }, strip(v, W, 6), ZStack({ align: "topTrailing", ...FULL }, rows(ctx, v, v.left ? count(v.left + v.more, v.all ? "task" : v.area + " task") + " left" : "All done", H - 40, 2, { pad: 36 }), corner));
    const list = (room, most, o) => (v.list.length ? rows(ctx, v, "Next up", room, most, { font: 17, ...o }) : calm(ctx, v, false));
    if (wide) return HStack({ ...base, padding: 4, spacing: 32, align: "top" }, VStack({ align: "leading", spacing: 0, ...FULL }, top(v, (W - 32) / 2, false), Spacer({ minLength: 0 }), week(ctx, v, 110)), ZStack({ align: "topTrailing", ...FULL }, list(H - 40, 5, { pad: 36 }), corner));
    return VStack({ ...base, padding: { horizontal: 4, top: 4 }, spacing: 8 }, top(v, W), list(H - 131 - (xl ? 106 : 0), xl ? 5 : 4), xl ? week(ctx, v, 56) : null);
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const v = viewOf(ctx); return Gauge({ value: v.done, max: Math.max(1, v.total), valueLabel: ctx.state.at ? String(v.left) : "–", label: "Tasks left", style: "circularCapacity", ...P }); },
    rectangular: ctx => { const v = viewOf(ctx), x = v.list[0]; return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text(!ctx.state.at ? "Tasks" : v.left ? count(v.left + v.more, "task") + " left" : "All done", { font: 15, weight: "semibold", lineLimit: 1 }), Text(x ? x.name : "No open tasks", { ...P, font: 15, lineLimit: 1 }), x ? Text(when(ctx, v, x), { ...P, font: 15, lineLimit: 1, color: "secondary" }) : null); },
    inline: ctx => { const v = viewOf(ctx); return Text(!ctx.state.at ? "Tasks" : v.left ? count(v.left + v.more, "task") + " left today" : "All tasks done today", { lineLimit: 1 }); },
  },
};
