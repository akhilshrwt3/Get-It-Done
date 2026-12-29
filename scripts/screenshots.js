// Takes the README screenshots (docs/images/screenshot-board.png, screenshot-history.png and screenshot-phone.png) from the built index.html,
// with a fake claude runtime: storage seeded with made-up tasks, and Notion answering with two guardrail rows.
// Needs Playwright with Chromium (not a dependency of the app). Run: node scripts/screenshots.js docs/images
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..', 'docs', 'images'));
const NOW = new Date('2026-12-24T16:20:00');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1360, height: 1000 }, deviceScaleFactor: 2, timezoneId: 'UTC', locale: 'en-US' });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    const at = (n, hh, mm) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(hh, mm || 0, 0, 0); return d.getTime(); };
    const base = { text: "", result: "", yourPart: "", needsOk: false, okLabel: "", minutes: 0, note: "", dueAuto: false, created: at(0, 8) };
    let n = 0;
    const T = o => Object.assign({}, base, { id: "t" + (++n), num: n, text: o.title.toLowerCase() }, o);
    const tasks = [
      T({ title: "Email the landlord about the heating", pile: "together", area: "home", status: "needs_ok", due: day(0), minutes: 10, needsOk: true, okLabel: "Email to landlord",
        result: "Hi Priya,\n\nThe heating in the flat has stopped working since Tuesday. Could someone take a look this week? I am home after 6 pm on weekdays.\n\nThanks,\nSam",
        email: { to: ["landlord@example.com"], subject: "Heating not working", body: "" }, yourPart: "Check it reads right, then save it as a Gmail draft and send it yourself." }),
      T({ title: "Call the bank about the card fee", pile: "me", area: "money", status: "your_turn", due: day(0), time: "17:30", minutes: 5, reminderDone: true,
        result: "Call script:\n1. Ask why the annual fee went up.\n2. Ask for it to be waived or for a no-fee card.", yourPart: "Make the call." }),
      T({ title: "Go for an evening walk", pile: "me", area: "health", status: "your_turn", due: day(0), time: "19:00", repeatUntil: day(10), repeatDays: [1, 2, 3, 4, 5], reminderDone: true }),
      T({ title: "Summarise how to compare savings accounts", pile: "agent", area: "money", status: "done", due: day(0), minutes: 20, finishedAt: at(0, 11),
        result: "Compare the interest rate after any bonus ends, how often interest is paid, withdrawal limits, and whether the account is protected by a deposit scheme." }),
      T({ title: "Buy two tickets for Saturday's concert", pile: "together", area: "family", status: "flagged", due: day(5), minutes: 15,
        muse: { state: "needs", at: at(0, 15, 40), result: "Guardrail: I stopped before paying. Two seats in row F are in the cart at the venue's site; the checkout link is ready. Finish the payment yourself, or tell me to look for other seats." } }),
      T({ title: "Book a table for Friday dinner", pile: "together", area: "family", status: "your_turn", due: day(4), minutes: 10,
        duet: { state: "working", at: at(0, 15, 55), result: "" } }),
      T({ title: "Compare three laptops for video editing", pile: "agent", area: "work", status: "team_suggest", due: day(0), teamBrief: "Compare three current laptops for 4K video editing: CPU, GPU, RAM, screen and price. A short table-style summary with sources.",
        routeWhy: "It needs research with current prices, and the team starts right away." }),
      T({ title: "Reply to Riya's WhatsApp about Sunday lunch", pile: "me", area: "family", status: "your_turn", due: day(0), addedBy: "Muse", quick: true, weight: "light" }),
      T({ title: "Plan a family weekend trip", pile: "together", area: "family", status: "your_turn", due: day(0), minutes: 25,
        result: "Three options within two hours by train, with a rough budget for each.", yourPart: "Pick one and check the dates with everyone." }),
      T({ title: "Draft the weekly team update", pile: "agent", area: "work", status: "complete", due: day(0), minutes: 25, completedAt: at(0, 12, 30), finishedAt: at(0, 12) }),
      T({ title: "Write birthday wishes for Riya", pile: "agent", area: "family", status: "complete", due: day(0), minutes: 10, completedAt: at(0, 13, 30), finishedAt: at(0, 13) }),
      T({ title: "Cancel the unused gym membership", pile: "together", area: "money", status: "complete", due: day(-1), minutes: 20, completedAt: at(-1, 18), finishedAt: at(-1, 17), duet: null, duetDone: true, result: "Duet found the cancellation page and prepared the form; you submitted it." }),
      T({ title: "Pay the electricity bill", pile: "me", area: "money", status: "complete", due: day(-4), minutes: 5, completedAt: at(-4, 10) })
    ];
    const docs = new Map(tasks.map(t => [t.id, t]));
    docs.set("_notion", { ds: "11111111-2222-3333-4444-555555555555", url: "https://www.notion.so/0123456789abcdef0123456789abcdef", museCols: true, duetCols: true });
    docs.set("_settings", { checkin: { time: "21:00", days: [1, 2, 3, 4, 5], once: "", eventId: "ck1" }, calImport: { on: true, days: 2, ignore: [] }, mode: "balanced" });
    let subs = [];
    const snap = (changes) => ({ metadata: { fromCache: false }, docChanges: () => changes });
    const col = {
      onSnapshot(cb) { subs.push(cb); setTimeout(() => cb(snap([...docs].map(([id, d]) => ({ type: "added", doc: { id, data: () => JSON.parse(JSON.stringify(d)) } })))), 50); return () => {}; },
      doc(id) { return { set: async v => { docs.set(id, v); }, delete: async () => { docs.delete(id); } }; }
    };
    let pg = 0;
    const hex = () => (++pg).toString(16).padStart(32, "a");
    const guardRows = [
      { url: "https://www.notion.so/" + "b".repeat(31) + "1", "Task": "Guardrail: Stopped before paying for two concert tickets for Saturday. The seats are in the cart; the checkout link is on the task.", "Done": "__NO__", "Added by": "Muse" },
      { url: "https://www.notion.so/" + "b".repeat(31) + "2", "Task": "⚠️ Guardrail: The restaurant's booking form asked for your phone number to hold Friday's table. I didn't enter it.", "Done": "__NO__", "Added by": "Duet" }
    ];
    const mcp = { async callTool(server, tool, args) {
      if (tool === "notion-create-pages") { const id = hex(); return JSON.stringify({ pages: [{ id: id.slice(0, 8) + "-" + id.slice(8, 12) + "-" + id.slice(12, 16) + "-" + id.slice(16, 20) + "-" + id.slice(20), url: "https://www.notion.so/" + id }] }); }
      if (tool === "notion-query-data-sources") return JSON.stringify({ results: (args.data.limit || 0) > 5 ? guardRows : [] });
      if (tool === "notion-fetch") return "Muse status Muse result Duet status Duet result Added by Muse Duet Sorter tokens (est.) Helper tokens (measured) Estimate margin";
      if (tool === "list_events") return JSON.stringify({ events: [] });
      return "{}";
    } };
    const sample = Object.assign(async () => ({ text: "" }), { json: async () => ({}), limits: async () => ({}) });
    window.claude = { use: async k => ({ db: { collection: () => col }, user: { name: async () => "Sam Rivera", id: async () => "u1" }, sample, mcp }[k] || null) };
  });

  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await p.waitForTimeout(500);
  await p.clock.runFor(6000);
  await p.waitForTimeout(800);
  await p.evaluate(() => { const t = document.getElementById("toast"); if (t) t.classList.remove("show"); });
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  const box = sel => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { y: r.top + scrollY, b: r.bottom + scrollY }; }, sel);
  const today = await box('#todayView'), rail = await box('.rail'), hist = await box('.history');
  await p.screenshot({ path: OUT + '/screenshot-board.png', fullPage: true, clip: { x: 0, y: 0, width: 1360, height: today.b + 24 } });
  await p.screenshot({ path: OUT + '/screenshot-history.png', fullPage: true, clip: { x: 0, y: rail.y - 24, width: 1360, height: hist.b - rail.y + 48 } });
  // The phone layout: the same page on a narrow screen.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => { document.querySelector(".hero-top").scrollLeft = 0; window.scrollTo(0, document.getElementById("composer").offsetTop - 12); });
  await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/screenshot-phone.png' });
  console.log('height', H, 'errors', errs);
  await b.close();
})();
