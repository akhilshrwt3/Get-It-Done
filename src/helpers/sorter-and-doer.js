  /* ---------- Claude calls ---------- */
  function cleanText(v, max) { return typeof v === "string" ? v.trim().slice(0, max) : ""; }

  async function runSorter(list) {
    helperStart("sorter", null, "Sorting " + plural(list.length, "new task"));
    const entries = list.map(t => ({ id: t.id, text: t.text }));
    const prompt =
`You are the Sorter in a personal to-do helper. Sort each entry into one pile and one life area.

Piles:
- "agent": Claude can finish it alone in writing (drafts, emails, plans, summaries, lists, explanations from general knowledge).
- "together": Claude can do most of the work, but the person must add details, choose, or do a final step.
- "me": only the person can do it (go somewhere, call, attend, pay, sign, a physical task, a personal conversation). Claude will still help them prepare.

Life areas: "work", "home", "family", "money", "health".

If one entry holds several separate tasks, split it into several rows with the same entry id.
title: a short task name starting with a verb, at most 60 characters, in the person's language.
due: the deadline as YYYY-MM-DD if the entry gives one (work out words like "Friday" or "tomorrow" from today), otherwise "". Today is ${todayText()}.
time: a clock time as HH:MM in 24-hour time if the entry gives one, including "at 3pm", "9:30", "after 8 pm" (20:00), "by 6pm" or "before noon" (12:00), otherwise "".
repeat_until: if the entry says it repeats until a day ("daily till Friday", "every weekday until the 15th", "every day this week"), that last day as YYYY-MM-DD, otherwise "".
repeat_days: with repeat_until, which days: "" for every day, "weekdays", "weekends", or day names like "mon,wed,fri".
weight: "light" for a simple item (a reminder, a short checklist, a quick note), "heavy" for a big piece of work, otherwise "normal".
route: who is the best fit. Most tasks are "doer" (the quick helper drafts it, or it's simply the person's). The others:
- "team": a big task that needs research with current facts or several separate parts, giving a short report with sources (a market study, comparing many options, researching a trip). Starts at once. Never for the "me" pile.
- "muse": needs Instagram, Facebook or WhatsApp. Muse checks only a few times a day.
- "duet": an errand on websites or the person's own accounts, email or calendar that research alone can't do: checking availability for their address, getting quotes, filling forms, preparing a booking, an order, a refund, a cancellation or a subscription change (never paying). Duet checks only a few times a day.
When more than one fits, choose the faster and more efficient one: the quick helper and the team start at once, Muse and Duet only a few times a day.
why: when route isn't "doer", one short sentence for the person on why it's the best fit. Otherwise "".
brief: when route isn't "doer", a brief in 2 to 4 short sentences: the goal, the scope, what the finished result should contain and how to tell it's done well. Leave out personal details such as names, addresses, phone numbers or emails. Otherwise "".

Entries:
${JSON.stringify(entries)}

Reply with only a JSON array of objects like {"entry": "<id>", "title": "...", "pile": "agent", "area": "home", "due": "", "time": "", "repeat_until": "", "repeat_days": "", "weight": "normal", "route": "doer", "why": "", "brief": ""}.`;
    try {
      const out = await sample.json(prompt, Object.assign({}, modeCfg().sorter, { cache: false, signal: ctl.signal, role: "sorter", taskIds: list.map(t => t.id) }));
      if (!Array.isArray(out)) throw { code: "invalid_json" };
      let made = 0;
      for (const t of list) {
        const rows = out.filter(r => r && r.entry === t.id);
        if (!rows.length) continue;
        rows.slice(0, 6).forEach((r, i) => {
          const target = i === 0 ? t : newTask(t.text);
          target.title = cleanText(r.title, 80) || t.text;
          target.pile = PILES[r.pile] ? r.pile : "together";
          target.area = AREAS.includes(r.area) ? r.area : "home";
          applySorterDates(target, r);
          target.weight = ["light", "normal", "heavy"].includes(r.weight) ? r.weight : "normal";
          target.status = "queued";
          const brief = cleanText(r.brief, 800), route = String(r.route || (r.team === true ? "team" : r.muse === true ? "muse" : "doer"));
          // A suggestion only: nothing goes to the team, Muse or Duet until you click.
          const canSuggest = !target.quick && !target.repeatUntil && !agentOf(target);
          if (canSuggest && route === "team" && brief && target.pile !== "me") Object.assign(target, { teamBrief: brief, routeWhy: cleanText(r.why, 240), status: "team_suggest" });
          else if (canSuggest && (route === "muse" || route === "duet") && notionCfg) Object.assign(target, { teamBrief: brief, routeWhy: cleanText(r.why, 240), status: route + "_suggest" });
          // Muse only ever gets a task after you click Hand to Muse: the Sorter can only suggest it.

          save(target); made++;
        });
      }
      helperEnd("sorter", null, "Sorted " + plural(made, "task"));
    } catch (e) { helperEnd("sorter", null, "Couldn't sort this time"); throw e; }
  }

  const PILE_RULE = {
    agent: "Finish the whole task. The result must be ready to use as it is.",
    together: "Do as much of the work as you can, most of it. Then say clearly in your_part what the person still needs to decide, add or do to finish.",
    me: "Only the person can do this, but help them do it. Write a one-line reminder, then a short script (for a call or conversation) or a checklist, whichever helps most. Put the action they must take in your_part."
  };

  async function runDoer(t, fix) {
    const cal = await calendarListFor(t);
    const prompt =
`You are the Doer in a personal to-do helper. Do the task below now, in writing.

Task: ${JSON.stringify(t.title)}
What the person typed: ${JSON.stringify(t.text)}
Life area: ${t.area}
Pile: ${PILES[t.pile].name}. ${PILE_RULE[t.pile]}
${fix ? `\nThe Checker sent your last attempt back. Fix this: ${fix}\nYour last attempt:\n${t.result}\n` : ""}
Rules:
- You can only write. You cannot send, post, book, buy, pay, call or browse the web. Never say you did any of these.
- Anything meant for another person or a service (an email, a message, a post, a form, a booking request) is a draft: set needs_ok to true.
- Don't invent personal facts. Use clear placeholders like [your address] where you need details.
- Plain text only: short paragraphs and "- " bullets, no headings, no bold. Under 300 words.
- minutes_saved: an honest whole-number estimate of the minutes this saves the person.

Gmail and Google Calendar (the person approves before anything is saved there):
Today is ${todayText()}.
- Only if the task asks for an email, add "email": {"to": [], "subject": "...", "body": "..."}. "to" lists only email addresses the person typed, otherwise []. body is the plain-text email, the same text as in result.
${cal.text}- Only if the task asks to schedule a meeting, call or appointment, or to put something in the calendar, add "event": {"title": "...", "date": "YYYY-MM-DD", "start": "HH:MM", "end": "HH:MM", "location": "", "notes": ""}. Use the day and time the person gave, working out words like "tomorrow" from today. Use 24-hour times. Leave start and end "" for an all-day item. If no day was given, leave out "event" and say in your_part that a day is needed. Put names of other people in notes.

Reply with only a JSON object:
{"result": "...", "your_part": "...", "needs_ok": false, "ok_label": "", "minutes_saved": 15}
(plus "email", "event" and/or "remove" only when they apply)
your_part: what the person still has to do, in 1 to 3 short lines, or "" if nothing.
ok_label: a 2 to 5 word name for the draft, like "Email to landlord", or "" if needs_ok is false.`;
    const out = await sample.json(prompt, Object.assign({}, t.weight === "light" ? modeCfg().doLight : modeCfg().doNormal, { cache: false, signal: ctl.signal, role: "doer", taskIds: [t.id] }));
    const result = cleanText(out && out.result, 6000);
    if (!result) throw { code: "invalid_json" };
    const email = cleanEmail(out.email), event = cleanEvent(out.event), remove = cleanRemove(out.remove, cal.list);
    return {
      result,
      yourPart: cleanText(out.your_part, 600),
      needsOk: out.needs_ok === true || !!email || !!event || !!remove,
      okLabel: cleanText(out.ok_label, 60) || (remove ? "Delete " + plural(remove.length, "reminder") : ""),
      minutes: Math.max(0, Math.min(600, Math.round(Number(out.minutes_saved) || 0))),
      email, event, remove, removeDone: false
    };
  }

