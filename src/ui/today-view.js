  /* ---------- Today: one list of what's on today, in time order ---------- */
  // Open tasks due today or earlier (or with no date), timed ones first by time, then what you've finished today.
  let view = "today", todayOpen = null, todayEdit = null;
  try { view = localStorage.getItem("gid.view") === "piles" ? "piles" : "today"; } catch (e) {}
  function setView(v) {
    view = v; try { localStorage.setItem("gid.view", v); } catch (e) {}
    showTab(v);
    render(true);
  }
  $("viewToday").addEventListener("click", () => setView("today"));
  $("viewPiles").addEventListener("click", () => setView("piles"));
  function todayRow(t, all) {
    const rested = restingRepeatIn(t, all), isDone = t.status === "complete", isBusy = busy.has(t.id);
    const now = new Date(), hhmm = two(now.getHours()) + ":" + two(now.getMinutes()), d = dueDays(t.due);
    const late = !isDone && (d != null && (d < 0 || (d === 0 && t.time && t.time < hhmm)));
    const tick = h("button", { class: "tick" + (isDone || rested ? " on" : ""), type: "button", disabled: isBusy || demo, text: isDone || rested ? "✓" : "",
      "aria-label": (isDone ? "Put back on the list: " : "Mark complete: ") + (t.title || t.text),
      onclick: () => (isDone ? reopen(t) : rested ? undoRepeatDay(t) : markComplete(t)) });
    const acts = [];
    if (!isDone && t.reminderUrl) acts.push(h("a", { class: "btn", href: t.reminderUrl, target: "_blank", rel: "noopener", text: "Reminder" }));
    else if (!isDone && t.fromCal && safeLink(t.fromCal.url, /(^|\.)google\.com$/)) acts.push(h("a", { class: "btn", href: safeLink(t.fromCal.url, /(^|\.)google\.com$/), target: "_blank", rel: "noopener", text: "Calendar" }));
    if (!isDone && !isBusy && !demo) acts.push(h("button", { class: "btn", type: "button", title: "Move it to tomorrow", text: "Tomorrow", onclick: () => snooze(t) }));
    if (!isDone && !demo) acts.push(timerButton(t));
    if (!isDone && !isBusy && !demo && !t.repeatOf) acts.push(h("button", { class: "btn", type: "button", "aria-expanded": String(todayEdit === t.id), text: todayEdit === t.id ? "Close" : "Edit",
      onclick: () => { todayEdit = todayEdit === t.id ? null : t.id; todayOpen = null; render(true); document.getElementById("te-title-" + t.id)?.focus(); } }));
    const meta = [
      h("span", { class: "area", text: PILES[t.pile] ? PILES[t.pile].name : "New" }),
      // "Your turn" is the normal state here, so only the states that need attention get a tag.
      isDone || ["your_turn", "done"].includes(t.status) ? null : statusPill(t),
      late && d < 0 ? h("span", { class: "due late", text: dueText(t.due) }) : null,
      repeatChip(t), timerChip(t), streakChip(t.repeatOf ? (all.find(x => x.id === t.repeatOf) || t) : t)
    ];
    const doneAt = isDone ? new Date(doneTime(t)) : null;
    return h("li", { class: "trow p-" + (t.pile || "none") + (isDone ? " done" : "") },
      tick,
      isDone ? h("span", { class: "tm any", text: "Done " + two(doneAt.getHours()) + ":" + two(doneAt.getMinutes()) })
        : h("span", { class: "tm" + (t.time ? "" : " any") + (late ? " late" : ""), text: t.time || "Any time", title: late ? "Its time has passed" : "" }),
      h("div", { class: "tmain" },
        h("button", { class: "ttl", type: "button", "aria-expanded": String(todayOpen === t.id), text: t.title || t.text,
          onclick: () => { todayOpen = todayOpen === t.id ? null : t.id; todayEdit = null; render(true); } }),
        h("span", { class: "tmeta" }, meta)),
      acts.length ? h("div", { class: "tacts" }, acts) : null,
      todayEdit === t.id ? h("div", { class: "tdetail" }, rowEditForm(t, "te")) : todayOpen === t.id && t.result ? h("div", { class: "tdetail" }, detail(t)) : null,
      timerPick === t.id && !isDone ? timerPicker(t) : null);
  }
  function renderToday() {
    $("viewToday").setAttribute("aria-pressed", String(view === "today"));
    $("viewPiles").setAttribute("aria-pressed", String(view === "piles"));
    $("todayView").hidden = view !== "today";
    $("mainPiles").hidden = view === "today";
    if (view !== "today") return;
    const all = [...tasks.values()], todayStart = periodStart("day").getTime();
    const order = { agent: 0, together: 1, me: 2 };
    const open = all.filter(t => t.status !== "complete" && !t.repeatOf && !restingRepeatIn(t, all) && (dueDays(t.due) ?? 0) <= 0)
      .sort((a, b) => (a.time ? 0 : 1) - (b.time ? 0 : 1) || (a.time || "").localeCompare(b.time || "") || (dueDays(a.due) ?? 0) - (dueDays(b.due) ?? 0) ||
        (order[a.pile] ?? 3) - (order[b.pile] ?? 3) || (a.order ?? 1e9) - (b.order ?? 1e9) || a.num - b.num);
    const done = all.filter(t => t.status === "complete" && doneTime(t) >= todayStart).sort((a, b) => doneTime(a) - doneTime(b));
    const total = open.length + done.length, pct = total ? Math.round(done.length / total * 100) : 0;
    const head = h("div", { class: "today-hd" },
      h("div", null, h("span", { class: "eyebrow", text: new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) }), h("h2", { text: "Today" })),
      h("div", { class: "today-count" }, h("span", { text: open.length + " left · " + done.length + " done" }),
        h("div", { class: "meter", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct), "aria-label": "Done today" }, h("i", { style: "width:" + pct + "%" }))));
    const kids = [head];
    if (!total) kids.push(h("div", { class: "empty", text: all.length ? "Nothing on today. Add a task above, or see tomorrow's in All piles." : "Add a task above, then press Get it Done." }));
    if (open.length) kids.push(h("ul", { class: "tlist" }, open.map(t => todayRow(t, all))));
    else if (done.length) kids.push(h("div", { class: "empty", text: "All done for today. Nice work." }));
    if (done.length) kids.push(h("p", { class: "tsep", text: "Done today" }), h("ul", { class: "tlist" }, done.map(t => todayRow(t, all))));
    $("todayView").replaceChildren(...kidsOf(...kids));
  }

