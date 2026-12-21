  async function runChecker(t, work) {
    const prompt =
`You are the Checker in a personal to-do helper. Check the Doer's work on one task. Be fair but strict.

Task: ${JSON.stringify(t.title)}
What the person typed: ${JSON.stringify(t.text)}
Pile: ${PILES[t.pile].name}. ${PILE_RULE[t.pile]}

Doer's result:
${work.result}

Doer's "your part" for the person: ${JSON.stringify(work.yourPart)}
Doer marked it as needing the person's OK before it goes out: ${work.needsOk}
Gmail draft to save after the person approves: ${work.email ? JSON.stringify(work.email) : "none"}
Calendar event to add after the person approves: ${work.event ? JSON.stringify(work.event) : "none"}
Calendar reminders to delete after the person approves: ${work.remove ? JSON.stringify(work.remove.map(x => ({ title: x.title, when: x.when }))) : "none"}
If there are reminders to delete, they must be exactly the ones the person asked to delete, no more and no fewer.
Today is ${todayText()}. If there is an event, its day and time must match what the person asked for.

Pass it only if all of these are true:
- It does what the task asked, for this pile.
- It is useful and ready to use. Placeholders like [date] are fine.
- It does not claim to have sent, booked, paid, called or looked anything up online.
- Nothing is unsafe, and nothing made up is presented as fact.
Also set needs_ok to true if the result is meant to go to another person or a service.

Reply with only a JSON object: {"pass": true, "note": "", "needs_ok": false}
If pass is false, note says in one or two sentences what to fix.`;
    // Saver mode skips the Checker for simple items that go to nobody else.
    if (modeCfg().checkSkipSimple && !work.email && !work.event && !work.remove && !work.needsOk && t.weight === "light") return { pass: true, note: "", needsOk: false, skipped: true };
    const out = await sample.json(prompt, Object.assign({}, modeCfg().check, { cache: false, signal: ctl.signal, role: "checker", taskIds: [t.id] }));
    return { pass: !!(out && out.pass === true), note: cleanText(out && out.note, 400), needsOk: !!(out && out.needs_ok === true) };
  }

  async function processTask(t) {
    if (stopReason) return;
    busy.add(t.id);
    let fix = "";
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        t.status = "doing"; t.note = ""; save(t);
        helperStart("doer", t, attempt ? "Redoing: " + t.title : t.title);
        let work;
        try { work = await runDoer(t, fix); }
        finally { helperEnd("doer", t, "Finished #" + pad(t.num)); }
        if (t.reminderDone && work.event) work.event = null;
        Object.assign(t, work);
        if (!t.minutesEdited) t.minutes = work.minutes;
        t.status = "checking"; save(t);
        helperStart("checker", t, t.title);
        let chk;
        try { chk = await runChecker(t, work); }
        finally { helperEnd("checker", t, "Checked #" + pad(t.num)); }
        if (chk.pass) {
          t.needsOk = t.needsOk || chk.needsOk;
          t.status = t.needsOk ? "needs_ok" : (t.pile === "agent" ? "done" : "your_turn");
          t.finishedAt = Date.now();
          save(t); return "ok";
        }
        fix = chk.note || "Make it match the task more closely.";
      }
      t.status = "flagged"; t.note = "The Checker wasn't happy: " + fix; save(t);
      return "flagged";
    } catch (e) {
      const code = e && e.code;
      t.status = "queued";
      if (code === "cancelled") { t.note = ""; }
      else if (code === "refused") { t.status = "flagged"; t.note = "Claude couldn't help with this one. Try rewording it."; }
      else if (HARD_STOP.has(code) || code === "rate_limited") { stopReason = code; t.note = ""; }
      else t.note = "Couldn't finish this time. Press Get it Done to try again.";
      save(t); return "error";
    } finally { busy.delete(t.id); }
  }

  async function pool(items, n, fn) {
    const results = []; let i = 0;
    const worker = async () => { while (i < items.length && !stopReason && !ctl.signal.aborted) { const it = items[i++]; results.push(await fn(it)); } };
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
    return results;
  }

  function stopMessage(code) {
    if (code === "rate_limited") return "You've reached your Claude usage limit for now. Try again a bit later.";
    if (code === "not_granted") return "This page isn't allowed to use Claude. Allow it from the page's permissions, then press Get it Done.";
    if (code === "session_expired") return "Your Claude session has expired. Sign in again, then press Get it Done.";
    return "Claude isn't available for this account right now.";
  }

  async function getItDone() {
    if (running) { ctl && ctl.abort(); return; }
    if (!sample) { toast("Open this page on claude.ai to let the helpers work."); return; }
    for (const t of tasks.values()) if ((t.status === "doing" || t.status === "checking") && !busy.has(t.id)) { t.status = "queued"; save(t); }
    const waiting = [...tasks.values()].filter(t => t.status === "inbox" || t.status === "queued");
    if (!waiting.length) { toast("Nothing waiting. Add a task first."); return; }
    running = true; stopReason = null; ctl = new AbortController(); render();
    const tally = { ok: 0, flagged: 0, error: 0 };
    try {
      // Each round: sort what's new, then Doer (2 at a time) and Checker work side by side.
      // Another round only runs if new tasks were added while the helpers worked.
      const tried = new Set();
      for (let round = 0; round < 5 && !stopReason && !ctl.signal.aborted; round++) {
        const inbox = [...tasks.values()].filter(t => t.status === "inbox" && !tried.has(t.id)).sort((a, b) => a.num - b.num).slice(0, 20);
        inbox.forEach(t => tried.add(t.id));
        if (inbox.length) await runSorter(inbox);
        await syncReminders();
        // "Just remind me" tasks skip the Doer and Checker: sorted, dated and timed, then straight onto your list.
        for (const t of [...tasks.values()].filter(t => t.status === "queued" && t.quick)) {
          Object.assign(t, { pile: "me", status: "your_turn", finishedAt: Date.now(), yourPart: t.yourPart || "Just a reminder." });
          save(t); tally.ok = (tally.ok || 0) + 1;
        }
        if (inbox.some(t => t.quick)) await syncReminders();
        const queue = [...tasks.values()].filter(t => t.status === "queued").sort((a, b) => a.num - b.num);
        if (!queue.length && !inbox.length) break;
        const res = await pool(queue, 2, processTask);
        for (const r of res) tally[r] = (tally[r] || 0) + 1;
      }
      const unsorted = [...tasks.values()].filter(t => t.status === "inbox" && tried.has(t.id)).length;
      if (unsorted) say("bot", plural(unsorted, "task") + " couldn't be sorted. Try rewording, then press Get it Done.");
    } catch (e) {
      const code = e && e.code;
      if (HARD_STOP.has(code) || code === "rate_limited") stopReason = code;
      else if (code !== "cancelled") say("bot", "The Sorter couldn't finish. Press Get it Done to try again.");
    } finally {
      running = false;
      const stopped = ctl.signal.aborted;
      helpers.sorter.clear(); helpers.doer.clear(); helpers.checker.clear();
      render();
      if (stopReason) { say("bot", stopMessage(stopReason)); }
      else if (stopped) { say("bot", "Stopped. Unfinished tasks are back in their piles."); }
      else {
        const ok = [...tasks.values()].filter(t => t.status === "needs_ok").length;
        const parts = [plural(tally.ok, "task") + " finished and checked"];
        if (ok) parts.push(ok + " waiting for your OK");
        if (tally.flagged) parts.push(tally.flagged + " need a look");
        if (tally.error) parts.push(tally.error + " couldn't finish");
        say("bot", parts.join(", ") + ".");
      }
    }
  }

