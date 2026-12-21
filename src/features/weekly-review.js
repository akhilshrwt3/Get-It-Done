  /* ---------- Weekly review ---------- */
  // Claude reads the last 7 days (what you finished, which routines held, what kept slipping) and writes a
  // short review with a plan for next week. The latest one is kept in the "_review" record.
  let review = null, reviewBusy = false, reviewOpen = false;
  function weekFacts() {
    const all = [...tasks.values()], today = ymd(new Date()), from = dayPlus(today, -6);
    const days = [];
    for (let d = from; d <= today; d = dayPlus(d, 1)) {
      const s = new Date(d + "T00:00:00").getTime(), e = s + 864e5;
      days.push({ day: d, done: all.filter(t => t.status === "complete" && doneTime(t) >= s && doneTime(t) < e).map(t => t.title || t.text) });
    }
    const routines = all.filter(t => t.repeatUntil && !t.repeatOf).map(t => {
      const r = repeatStreak(t, all);
      return { task: t.title || t.text, repeats: repeatLabel(t.repeatDays), until: t.repeatUntil, streak: r.streak,
        last7: r.last7.map(x => x.day.slice(5) + ":" + x.state).join(" ") };
    });
    const slipping = all.filter(t => t.status !== "complete" && !t.repeatOf && (dueDays(t.due) ?? 0) < 0)
      .map(t => ({ task: t.title || t.text, due: t.due, overdueDays: -dueDays(t.due) }));
    const minutes = all.filter(t => t.status === "complete" && doneTime(t) >= new Date(from + "T00:00:00").getTime()).reduce((n, t) => n + (t.minutes || 0), 0);
    return { from, to: today, days, routines, slipping, minutesSavedByHelpers: minutes };
  }
  async function writeReview() {
    if (!sample || reviewBusy) { if (!sample) toast("Open this page on claude.ai to write a review."); return; }
    reviewBusy = true; reviewOpen = true; renderReview();
    const facts = weekFacts();
    try {
      const out = await sample(`You write a short weekly review for one person's to-do app. Use only the facts below; never invent tasks or numbers.

Facts (JSON): ${JSON.stringify(facts)}

Write plain text, under 200 words, warm and direct, using the person's task names. Exactly these four parts, each a line on its own followed by "- " bullets:
Done this week
Routines
Slipping
Next week
In Routines, say which repeating tasks held up (streaks, days done) and which were missed. In Slipping, name overdue or often-missed tasks. In Next week, give 2 to 4 concrete suggestions, like moving a task to a better time or making a routine weekdays only. No headings with # and no bold.`, { modelTier: "default" });
      const text = cleanText(out && out.text, 4000);
      if (!text) throw { code: "empty" };
      review = { text, at: Date.now(), from: facts.from, to: facts.to };
      if (col) col.doc("_review").set(review).catch(() => {});
    } catch (e) {
      toast(e && e.code === "rate_limited" ? "You've reached your Claude usage limit for now. Try again later." : "Couldn't write the review this time. Try again.");
    } finally { reviewBusy = false; renderReview(); }
  }
  function renderReview() {
    const el = $("review");
    if (demo || (!sample && !review)) { el.hidden = true; return; }
    el.hidden = false;
    const stale = !review || ymd(new Date(review.at)) !== ymd(new Date());
    const head = h("div", { class: "review-hd" },
      h("div", null, h("h3", { text: "Weekly review" }),
        review ? h("span", { class: "when", text: "For " + shortDay(review.from) + " to " + shortDay(review.to) + ", written " + new Date(review.at).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" }) }) :
          h("span", { class: "when", text: "Claude looks at your last 7 days and suggests a plan for next week." })),
      h("span", { class: "btns" },
        review ? h("button", { class: "btn", type: "button", "aria-expanded": String(reviewOpen), text: reviewOpen ? "Hide" : "Show", onclick: () => { reviewOpen = !reviewOpen; renderReview(); } }) : null,
        sample ? h("button", { class: "btn primary", type: "button", disabled: reviewBusy, text: reviewBusy ? "Writing…" : stale ? "Write this week's review" : "Write it again", onclick: writeReview }) : null));
    // Section names on their own line get bold; everything stays plain text.
    const body = () => h("div", { class: "body" }, review.text.split("\n").filter(l => l.trim()).map(l =>
      /^- /.test(l.trim()) ? h("p", { class: "rv-li", text: l.trim().slice(2) }) : h("p", { class: "rv-h", text: l.trim() })));
    el.replaceChildren(...kidsOf(head, reviewOpen && review && !reviewBusy ? body() : null));
  }

