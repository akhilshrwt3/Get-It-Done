  /* ---------- Your own order in each pile ---------- */
  // New tasks sit at the top in the usual order; once you move a task, its place is remembered. Finished tasks stay at the bottom.
  const autoCmp = (a, b) => (ORDER[a.status] ?? 5) - (ORDER[b.status] ?? 5) || (dueDays(a.due) ?? 9999) - (dueDays(b.due) ?? 9999) || b.num - a.num;
  function pileSorted(key) {
    return [...tasks.values()].filter(t => t.pile === key).sort((a, b) =>
      (a.status === "complete") - (b.status === "complete") ||
      (a.order == null ? 0 : 1) - (b.order == null ? 0 : 1) ||
      (a.order != null && b.order != null ? a.order - b.order : 0) ||
      autoCmp(a, b));
  }
  function move(t, dir) {
    const full = pileSorted(t.pile).filter(x => x.status !== "complete");
    const visible = full.filter(inFilter);
    const i = visible.indexOf(t), other = visible[i + dir];
    if (i < 0 || !other) return;
    const changed = new Set();
    full.forEach((x, k) => { if (x.order !== k * 10) { x.order = k * 10; changed.add(x); } });
    [t.order, other.order] = [other.order, t.order];
    changed.add(t); changed.add(other);
    for (const x of changed) save(x);
    render(true);
    document.getElementById("mv" + (dir < 0 ? "u" : "d") + "-" + t.id)?.focus();
  }

  function renderPiles() {
    const all = [...tasks.values()].filter(t => t.pile && inFilter(t));
    $("piles").replaceChildren(...kidsOf(...Object.entries(PILES).map(([key, p]) => {
      // The piles show what's current: every open task (overdue ones too), and finished tasks only if
      // they're due today or later, or were finished today. Older finished tasks stay in What you got done.
      const inArea = pileSorted(key).filter(inFilter);
      const todayStart = periodStart("day").getTime();
      const resting = t => restingRepeatIn(t, tasks.values());
      const repView = filter === "repeat", todayDay = ymd(new Date());
      const current = t => repView ? (t.status !== "complete" || t.repeatUntil >= todayDay || doneTime(t) >= todayStart) : ((t.repeatOf || resting(t)) && t.id !== open) ? false : t.status !== "complete" || (dueDays(t.due) ?? -1) >= 0 || doneTime(t) >= todayStart || t.id === open;
      const list = inArea.filter(current);
      const restingN = repView ? 0 : inArea.filter(t => resting(t) && t.id !== open).length;
      const older = repView ? 0 : inArea.filter(t => t.status === "complete" && !list.includes(t)).length;
      const openCount = list.filter(t => t.status !== "complete" && !restingRepeatIn(t, tasks.values())).length;
      return h("section", { class: "pile", "data-pile": key },
        h("div", { class: "pile-hd" },
          h("div", { class: "row" }, h("h2", null, h("i"), p.name), h("span", { class: "count", text: openCount + " open" })),
          h("p", { text: p.hint })),
        list.length ? list.map(card) : h("div", { class: "empty", text: repView ? "No repeating tasks in this pile." : older ? "All done here. Nothing open or due today." : tasks.size ? "Nothing here yet" : "Add a task above, then press Get it Done" }),
        restingN ? h("p", { class: "rested", text: "↻ " + (restingN === 1 ? "1 repeating task is" : restingN + " repeating tasks are") + " done for today. Back tomorrow." }) : null,
        older ? h("button", { class: "older", type: "button", text: "See your earlier finished tasks ↓", title: "They're listed in What you got done, further down",
          onclick: () => document.querySelector(".history")?.scrollIntoView({ behavior: "smooth", block: "start" }) }) : null);
    })));
  }
  function okItem(t, approved) {
    if (museAsks(t)) return museAskItem(t);
    const copyBtn = h("button", { class: "btn", type: "button", text: "Copy" });
    copyBtn.addEventListener("click", () => copy(t.result, copyBtn));
    const btns = demo ? [...links(t), copyBtn] : SUGGEST.has(t.status) ? routeButtons(t)
      : approved
      ? [...links(t), copyBtn, h("button", { class: "btn primary", type: "button", onclick: () => markComplete(t), text: "Mark sent" })]
      : [h("button", { class: "btn primary", type: "button", onclick: e => approve(t, e.currentTarget), text: approveLabel(t) }), copyBtn];
    btns.push(h("button", { class: "btn", type: "button", onclick: () => showTask(t.id), text: "Open" }));
    return h("div", { class: "ok-item" },
      h("div", { class: "lbl" }, h("span", { class: "num", text: "#" + pad(t.num) }), h("span", { text: t.okLabel || t.title })),
      kinds(t),
      h("p", { class: SUGGEST.has(t.status) ? "museq" : "", text: SUGGEST.has(t.status) ? routeText(t) : t.result }),
      h("div", { class: "btns" }, btns));
  }
  function renderOk() {
    const byNum = (a, b) => a.num - b.num;
    const list = [...tasks.values()].filter(t => (t.status === "needs_ok" || SUGGEST.has(t.status) || museAsks(t)) && !busy.has(t.id)).sort(byNum);
    const sent = [...tasks.values()].filter(t => t.status === "approved").sort(byNum);
    const badge = $("okCount"); badge.textContent = String(list.length); badge.classList.toggle("zero", !list.length);
    const out = [];
    out.push(list.length ? h("div", null, list.map(t => okItem(t, false)))
      : h("div", { class: "ok-empty", text: "Nothing needs your OK right now. Drafts that would go to someone else land here first." }));
    if (sent.length) out.push(h("div", { class: "ok-group", text: "Approved, ready for you to send" }), h("div", null, sent.map(t => okItem(t, true))));
    $("okList").replaceChildren(...kidsOf(...out));
  }
