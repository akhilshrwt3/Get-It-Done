  /* ---------- History: day, week, month, year ---------- */
  let period = "week";
  try { period = localStorage.getItem("gid.period") || "week"; } catch (e) {}
  const PERIODS = [["day", "Today"], ["week", "This week"], ["month", "This month"], ["year", "This year"]];
  function buckets(p, start) {
    const out = [];
    if (p === "day") for (let i = 0; i < 24; i += 3) out.push({ label: two(i) + ":00", from: new Date(start.getFullYear(), start.getMonth(), start.getDate(), i), to: new Date(start.getFullYear(), start.getMonth(), start.getDate(), i + 3) });
    if (p === "week") for (let i = 0; i < 7; i++) { const a = new Date(start); a.setDate(a.getDate() + i); const b = new Date(a); b.setDate(b.getDate() + 1); out.push({ label: a.toLocaleDateString(undefined, { weekday: "short" }), from: a, to: b }); }
    if (p === "month") { const days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate(); for (let i = 1; i <= days; i++) out.push({ label: String(i), from: new Date(start.getFullYear(), start.getMonth(), i), to: new Date(start.getFullYear(), start.getMonth(), i + 1) }); }
    if (p === "year") for (let m = 0; m < 12; m++) out.push({ label: new Date(start.getFullYear(), m, 1).toLocaleDateString(undefined, { month: "short" }), from: new Date(start.getFullYear(), m, 1), to: new Date(start.getFullYear(), m + 1, 1) });
    return out;
  }
  function renderHistory() {
    $("periods").replaceChildren(...kidsOf(...PERIODS.map(([k, label]) => h("button", { class: "chip", type: "button", "aria-pressed": String(period === k),
      onclick: () => { period = k; try { localStorage.setItem("gid.period", k); } catch (e) {} renderHistory(); } }, label))));
    const start = periodStart(period).getTime();
    // Unfinished tasks belong to today, so anything left over from earlier days rolls forward (see GidLogic.dayOf).
    const nowTs = Date.now();
    const { done, all: allIn } = historySets(tasks.values(), start, nowTs);
    const pct = allIn.length ? Math.round(done.length / allIn.length * 100) : 0, left = allIn.length - done.length;
    const mins = done.reduce((s, t) => s + (t.minutes || 0), 0), f = fmt(mins);
    const byPile = k => done.filter(t => t.pile === k).length;
    const areaCounts = AREAS.map(a => [a, done.filter(t => t.area === a).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
    $("histTiles").replaceChildren(...kidsOf(
      h("div", { class: "tile t-blue" }, h("span", { class: "eyebrow", text: "All tasks" }), h("b", { text: String(allIn.length) }),
        h("p", { text: left ? plural(left, "task") + " still to do" : allIn.length ? "Everything is done" : "Nothing added yet" })),
      h("div", { class: "tile t-mint" }, h("span", { class: "eyebrow", text: "Completed" }), h("b", { text: done.length + " of " + allIn.length }),
        h("div", { class: "meter", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct), "aria-label": "Completed" }, h("i", { style: "width:" + pct + "%" })),
        h("p", { text: pct + "% done" })),
      h("div", { class: "tile t-paper" }, h("span", { class: "eyebrow", text: "Time saved" }), h("b", { text: f.v + " " + f.u })),
      h("div", { class: "tile t-yellow" }, h("span", { class: "eyebrow", text: "Who did it" }),
        h("p", { text: byPile("agent") + " by the agent · " + byPile("together") + " together · " + byPile("me") + " by you" })),
      h("div", { class: "tile t-pink" }, h("span", { class: "eyebrow", text: "Life areas" }),
        h("p", { text: areaCounts.length ? areaCounts.map(([a, n]) => a[0].toUpperCase() + a.slice(1) + " " + n).join(" · ") : "Nothing yet" }))));
    const bs = buckets(period, new Date(start));
    // Each column pairs all tasks (added or finished in that slot) with the ones completed in it.
    const inB = (ts, b) => ts >= b.from.getTime() && ts < b.to.getTime();
    for (const b of bs) {
      b.n = done.filter(t => inB(doneTime(t), b)).length;
      b.all = allIn.filter(t => inB(dayOf(t, nowTs), b)).length;
    }
    const max = Math.max(1, ...bs.map(b => b.all));
    const ht = n => (n ? Math.max(4, Math.round(n / max * 82)) : 3) + "%";
    const bcol = (cls, n) => h("span", { class: "bcol" }, h("span", { class: "v", text: n ? String(n) : "" }), h("i", { class: cls, style: "height:" + ht(n) }));
    const chart = $("histChart"); chart.className = "chart p-" + period;
    chart.replaceChildren(...kidsOf(...bs.map(b => h("div", { class: "bar" + (b.all ? "" : " zero"), title: b.label + ": " + b.n + " completed of " + b.all },
      h("span", { class: "pair" }, bcol("all", b.all), bcol("fin", b.n)),
      h("span", { class: "lbl", text: b.label })))));
    if (!allIn.length) { $("histList").replaceChildren(...kidsOf(h("div", { class: "empty", text: "Nothing added " + PERIODS.find(p => p[0] === period)[1].toLowerCase() + " yet. Tasks show up here with their status and stay forever." }))); return; }
    const groups = new Map();
    // Every task, under the day it was finished (if complete) or added, in the same order as the piles above:
    // Agent does it, then We do it together, then Only I can do it, each in its own order. Unsorted ones last.
    const pos = new Map(); let k = 0;
    for (const key of Object.keys(PILES)) for (const x of pileSorted(key)) pos.set(x.id, k++);
    for (const t of [...allIn].sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9) || a.num - b.num)) {
      const d = new Date(dayOf(t, nowTs));
      const isToday = ymd(d) === ymd(new Date(nowTs));
      const key = period === "year" ? d.toLocaleDateString(undefined, { month: "long", year: "numeric" })
        : (isToday ? "Today · " : "") + d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    $("histList").replaceChildren(...kidsOf(...[...groups].map(([key, list]) => h("div", { class: "day" },
      h("div", { class: "day-hd" }, h("h3", { text: key }), h("span", { class: "count", text: list.filter(t => t.status === "complete").length + " of " + plural(list.length, "task") + " done" })),
      h("ul", null, list.map(t => h("li", { class: "p-" + (t.pile || "agent") + (t.status === "complete" ? " is-done" : "") },
        h("button", { type: "button", class: "hist-item", onclick: () => showTask(t.id) },
          h("span", { class: "title", text: t.title || t.text }),
          statusPill(t),
          t.area ? h("span", { class: "area", text: t.area }) : null,
          t.minutes && t.status === "complete" ? h("span", { class: "mins", text: "+" + t.minutes + " min" }) : null))))))));
  }
