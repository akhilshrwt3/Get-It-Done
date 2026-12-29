  /* ---------- Due dates + up next ---------- */
  function dueChip(t) {
    const d = dueDays(t.due);
    if (d == null || t.status === "complete") return null;
    return h("span", { class: "due" + (d < 0 ? " late" : d <= 1 ? " soon" : ""), text: dueText(t.due) + (t.time ? ", " + t.time : "") });
  }
  const NEXT_WHY = {
    needs_ok: "Waiting for your OK before it goes anywhere.",
    flagged: "The Checker wants you to take a look.",
    your_turn: "The agent did its part. Yours is ready.",
    approved: "Approved. Send it yourself, then mark it complete.",
    done: "Finished by the agent. Read it and mark it complete.",
    queued: "Press Get it Done to start it."
  };
  function pickNext() { return window.GidLogic.pickNext(tasks.values(), busy, new Date()); }
  function renderNext() {
    const el = $("next"), t = pickNext();
    el.hidden = !t;
    if (!t) { el.replaceChildren(...kidsOf()); return; }
    const late = t.time && (dueDays(t.due) < 0 || (dueDays(t.due) === 0 && t.time < two(new Date().getHours()) + ":" + two(new Date().getMinutes())));
    const due = late ? "Was due " + (dueDays(t.due) === 0 ? "at " + t.time : dueText(t.due).replace(/^Overdue by /, "") + " ago, " + t.time) + " and isn't done yet"
      : dueText(t.due) + (t.due && t.time ? ", " + t.time : "");
    el.replaceChildren(...kidsOf(
      h("span", { class: "tagline", text: "Up next" }),
      h("div", { class: "what" }, h("b", { text: t.title || t.text }), h("span", { class: "why", text: (due ? due + ". " : "") + NEXT_WHY[t.status] })),
      h("button", { class: "btn primary", type: "button", text: "Open it", onclick: () => showTask(t.id) })));
  }
  function showTask(id) {
    open = id; filter = "all"; setView("piles");
    document.querySelector(".task.open")?.scrollIntoView({ behavior: "smooth", block: PHONE.matches ? "start" : "center" });
  }

