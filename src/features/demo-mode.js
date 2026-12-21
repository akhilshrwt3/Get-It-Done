  /* ---------- Demo mode ---------- */
  // Made-up sample tasks, with dates set relative to today so the board, Up next and history always look current.
  function demoTasks() {
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
    const at = (n, hh, mm) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(hh, mm || 0, 0, 0); return d.getTime(); };
    const base = { text: "", result: "", yourPart: "", needsOk: false, okLabel: "", minutes: 0, note: "", dueAuto: false };
    const list = [
      { title: "Email Sam about moving the team sync to Thursday", pile: "together", area: "work", status: "needs_ok", due: day(0), minutes: 10,
        text: "email sam to move team sync to thursday", needsOk: true, okLabel: "Email to Sam: team sync on Thursday",
        result: "Hi Sam,\n\nCould we move this week's team sync from Wednesday to Thursday at the same time? A client call landed on Wednesday morning and I'd rather not rush either one.\n\nIf Thursday doesn't work for you, I'm free Friday before noon too.\n\nThanks,\nAlex",
        email: { to: ["sam@example.com"], subject: "Moving our team sync to Thursday", body: "" },
        yourPart: "Check it reads right, then approve it to save it as a Gmail draft and send it yourself." },
      { title: "Book dinner with Priya next Friday", pile: "together", area: "family", status: "needs_ok", due: day(7), minutes: 5,
        text: "dinner with priya next friday 7:30", needsOk: true, okLabel: "Calendar event: dinner with Priya",
        result: "Dinner with Priya, next Friday from 19:30 to 21:30 at Luca's on Market Street. A calendar event with no invites is ready to add.",
        event: { title: "Dinner with Priya", date: day(7), start: "19:30", end: "21:30", location: "Luca's, Market Street", notes: "Table for two. Call the restaurant to confirm." },
        yourPart: "Call Luca's to book the table." },
      { title: "Plan meals for the week", pile: "agent", area: "home", status: "done", due: day(0), minutes: 25, finishedAt: at(0, 8, 40),
        text: "meal plan for the week, something quick on weeknights",
        result: "Mon: Lemon chicken traybake with potatoes and green beans (35 min)\nTue: Veggie fried rice with eggs (20 min)\nWed: Pasta with tomato, spinach and ricotta (20 min)\nThu: Fish tacos with slaw (25 min)\nFri: Homemade pizza night\nSat: Chilli in the slow cooker, extra for Sunday\nSun: Leftover chilli with baked potatoes\n\nShopping list: chicken thighs, potatoes, green beans, lemons, eggs, frozen peas, rice, pasta, spinach, ricotta, white fish, tortillas, cabbage, pizza bases, mozzarella, minced beef, kidney beans, tinned tomatoes." },
      { title: "Write a birthday message for Grandma", pile: "together", area: "family", status: "your_turn", due: day(2), minutes: 10,
        text: "birthday card for grandma, she turns 80",
        result: "Happy 80th birthday, Grandma! Thank you for every Sunday lunch, every story and every time you saved me the last slice of cake. Here's to many more years of your laugh filling the room. With all my love.",
        yourPart: "Write it into the card, sign it and post it by Thursday." },
      { title: "Call the dentist to book a check-up", pile: "me", area: "health", status: "your_turn", due: day(1), time: "10:00", minutes: 5,
        text: "call dentist tomorrow at 10 for a check-up", reminderDone: true,
        result: "Call script:\n1. \"Hi, I'd like to book a routine check-up and clean.\"\n2. Give your name and date of birth.\n3. Ask for a weekday morning in the next two weeks.\n4. Ask whether your insurance covers the clean.\n\nHave ready: your calendar, insurance card.",
        yourPart: "Make the call. It should take about five minutes." },
      { title: "Send the car insurance documents", pile: "me", area: "money", status: "your_turn", due: day(-1), minutes: 10,
        text: "send car insurance docs",
        result: "Checklist:\n- Scan the signed renewal form\n- Photo of your driving licence, both sides\n- Proof of address from the last three months\n- Upload all three on the insurer's website under My documents",
        yourPart: "Find the papers and upload them." },
      { title: "Pay the electricity bill", pile: "me", area: "money", status: "your_turn", due: day(3), minutes: 5,
        text: "pay electricity bill by the end of the week",
        result: "Checklist:\n- Log in to the energy supplier's site\n- Check the meter reading matches the bill\n- Pay by card or set up a direct debit so it's automatic next time",
        yourPart: "Pay it yourself. The agent never pays anything." },
      { title: "Find a weekend for the family trip", pile: "together", area: "family", status: "flagged", due: day(5),
        text: "find a weekend for the family trip",
        note: "The Checker wasn't happy: It doesn't know whose calendars to compare. Add who's coming and press Redo." },
      { title: "Reply to the landlord about the boiler", pile: "together", area: "home", status: "approved", due: day(0), minutes: 10,
        text: "reply to landlord about boiler repair", needsOk: true, okLabel: "Email to the landlord", gmailDone: true,
        result: "Hi Jordan,\n\nThanks for sending someone about the boiler. Tuesday between 9 and 12 works for me. I'll make sure someone is home.\n\nBest,\nAlex",
        email: { to: ["landlord@example.com"], subject: "Boiler repair visit", body: "" } },
      { title: "Summarize the Q3 budget notes", pile: "agent", area: "work", status: "complete", due: day(-1), minutes: 30, completedAt: at(-1, 15, 10),
        text: "summarize the q3 budget notes for the team",
        result: "Q3 budget in short:\n- Spending came in 4% under plan.\n- Travel was the biggest saving.\n- Software costs rose with two new tools.\n- Proposal: move the travel savings to Q4 training." },
      { title: "Pick up the dry cleaning", pile: "me", area: "home", status: "complete", due: day(-2), minutes: 0, completedAt: at(-2, 18, 0),
        text: "pick up dry cleaning", result: "Ticket number is on the fridge. The shop closes at 18:30.", yourPart: "Pick it up on the way home." },
      { title: "Draft a packing list for the beach weekend", pile: "agent", area: "family", status: "complete", due: day(0), minutes: 15, completedAt: at(0, 9, 30),
        text: "packing list for the beach weekend",
        result: "Clothes: swimsuits, two outfits each, a warm layer for evenings\nBeach: towels, sun cream, hats, umbrella, cool box\nOther: chargers, snacks for the drive, first-aid kit" },
      { title: "Book the car service", pile: "together", area: "money", status: "complete", due: day(-3), minutes: 15, completedAt: at(-3, 12, 0),
        text: "book car service", result: "Three garages within 5 km had a slot next week. The cheapest is 129 for a standard service.", yourPart: "Booked it online." }
    ];
    return list.map((t, i) => {
      const o = { ...base, ...t, id: "demo" + (i + 1), num: i + 1, created: at(-3 + Math.min(i % 4, 3), 9) };
      if (o.text === "") o.text = o.title;
      if (o.email) o.email.body = o.result;
      if (o.status === "complete") o.prevStatus = o.pile === "agent" ? "done" : "your_turn";
      if (o.completedAt && o.created > o.completedAt) o.created = o.completedAt - 36e5;
      return o;
    });
  }
  function startDemo() {
    demo = true;
    document.body.classList.add("demo");
    for (const t of demoTasks()) tasks.set(t.id, t);
    guardrails = [{ pid: "demo-guardrail", by: "Muse", at: Date.now() - 25 * 60000, url: "",
      text: "Stopped before paying for the concert tickets. The seats are in the cart and the checkout link is in the task; finish the payment yourself." }];
    input.disabled = true;
    input.placeholder = "This is a demo with made-up tasks, so adding is off.";
    for (const b of document.querySelectorAll("#composer button")) b.disabled = true;
    statusMsg = "Demo mode: look around, nothing here can be changed.";
    lastLine.sorter = "Sorted 13 sample tasks"; lastLine.doer = "Finished the sample work"; lastLine.checker = "Checked every sample task";
    const n = $("notice");
    n.replaceChildren(...kidsOf("You're looking at a read-only demo with made-up tasks. To add your own and let the helpers work, ",
      h("a", { href: REPO, target: "_blank", rel: "noopener", text: "make your own copy on claude.ai" }), "."));
    n.hidden = false;
    render(true);
  }

