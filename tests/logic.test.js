// Tests for the task logic: src/logic/task-logic.js, which the build puts in index.html as <script id="gid-logic">.
// Run with: npm test   (or: node --test)
// The tests read that block out of the built index.html, so they test exactly what gets published.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const m = html.match(/<script id="gid-logic">([\s\S]*?)<\/script>/);
if (!m) throw new Error('index.html has no <script id="gid-logic"> block');
vm.runInThisContext(m[1], { filename: "index.html (gid-logic)" });
const L = globalThis.GidLogic;

// Local times, so the tests behave the same in any time zone.
const at = (y, mo, d, hh = 12, mm = 0) => new Date(y, mo - 1, d, hh, mm);
const NOW = at(2026, 11, 24, 10, 0); // Tuesday 24 Nov 2026, 10:00

test("ymd formats a local date", () => {
  assert.equal(L.ymd(at(2026, 1, 5)), "2026-01-05");
  assert.equal(L.ymd(at(2026, 12, 31, 23, 59)), "2026-12-31");
});

test("dueDays counts whole days from today", () => {
  assert.equal(L.dueDays("2026-11-24", NOW), 0);
  assert.equal(L.dueDays("2026-11-25", NOW), 1);
  assert.equal(L.dueDays("2026-11-20", NOW), -4);
  assert.equal(L.dueDays("2026-12-01", NOW), 7);
  assert.equal(L.dueDays("2027-01-01", at(2026, 12, 31, 23, 59)), 1, "late in the day still counts tomorrow as 1");
});

test("dueDays ignores missing or malformed dates", () => {
  for (const bad of ["", null, undefined, "tomorrow", "2026-1-5", "24/11/2026"]) assert.equal(L.dueDays(bad, NOW), null);
});

test("dueText describes nearby dates", () => {
  assert.equal(L.dueText("2026-11-24", NOW), "Due today");
  assert.equal(L.dueText("2026-11-25", NOW), "Due tomorrow");
  assert.equal(L.dueText("2026-11-23", NOW), "Overdue by 1 day");
  assert.equal(L.dueText("2026-11-21", NOW), "Overdue by 3 days");
  assert.equal(L.dueText("", NOW), "");
  assert.match(L.dueText("2026-11-27", NOW), /^Due \S+/);
});

test("splitLines makes one task per line and drops list markers", () => {
  assert.deepEqual(L.splitLines("- buy milk\n\n* call mum\n1. pay rent\n2) book dentist\n• tidy desk\n   "),
    ["buy milk", "call mum", "pay rent", "book dentist", "tidy desk"]);
  assert.deepEqual(L.splitLines("\n\n"), []);
});

test("applySorterDates takes a written deadline over the automatic one", () => {
  const t = L.applySorterDates({ due: "2026-11-24", dueAuto: true }, { due: "2026-11-27", time: "15:00" });
  assert.equal(t.due, "2026-11-27");
  assert.equal(t.dueAuto, false);
  assert.equal(t.time, "15:00");
});

test("applySorterDates keeps a date the person set and rejects bad values", () => {
  const set = L.applySorterDates({ due: "2026-12-01", dueAuto: false, time: "09:00" }, { due: "2026-11-27", time: "15:00" });
  assert.equal(set.due, "2026-12-01");
  assert.equal(set.time, "09:00");
  const bad = L.applySorterDates({ due: "2026-11-24", dueAuto: true }, { due: "Friday", time: "3pm" });
  assert.equal(bad.due, "2026-11-24");
  assert.equal(bad.dueAuto, true);
  assert.equal(bad.time, undefined);
  for (const time of ["24:00", "7:30", "12:60"]) assert.equal(L.applySorterDates({}, { time }).time, undefined, time);
  assert.equal(L.applySorterDates({}, { time: "23:59" }).time, "23:59");
});

test("withDefaultDue makes old tasks due the day they were added", () => {
  const d = L.withDefaultDue({ created: at(2026, 11, 2, 18).getTime() });
  assert.equal(d.due, "2026-11-02");
  assert.equal(d.dueAuto, true);
  assert.deepEqual(L.withDefaultDue({ due: "2026-11-05", created: 1 }), { due: "2026-11-05", created: 1 });
});

const task = (num, extra) => ({ id: "t" + num, num, status: "queued", ...extra });
const nextId = (list, busy, now = NOW) => (L.pickNext(list, busy, now) || {}).id;

test("Up next: soonest day wins", () => {
  assert.equal(nextId([task(1, { due: "2026-11-25" }), task(2, { due: "2026-11-24" })]), "t2");
  assert.equal(nextId([task(1, { due: "2026-11-24" }), task(2, { due: "2026-11-20" })]), "t2", "overdue comes first");
});

test("Up next: on the same day, timed tasks lead, earliest first", () => {
  const list = [task(1, { due: "2026-11-24", status: "needs_ok" }), task(2, { due: "2026-11-24", time: "16:00" }), task(3, { due: "2026-11-24", time: "09:00" })];
  assert.equal(nextId(list), "t3", "a passed time stays up next until it's done");
});

test("Up next: times only matter for today and tomorrow", () => {
  const list = [task(1, { due: "2026-11-30", time: "08:00" }), task(2, { due: "2026-11-30", status: "needs_ok" })];
  assert.equal(nextId(list), "t2");
});

test("Up next: then what needs you most, then arrow order, then the oldest task", () => {
  const day = { due: "2026-11-24" };
  assert.equal(nextId([task(1, { ...day, status: "done" }), task(2, { ...day, status: "flagged" }), task(3, { ...day, status: "needs_ok" })]), "t3");
  assert.equal(nextId([task(1, { ...day, order: 20 }), task(2, { ...day, order: 10 })]), "t2");
  assert.equal(nextId([task(1, { ...day, order: 10 }), task(2, day)]), "t1", "a moved task beats an unmoved one");
  assert.equal(nextId([task(5, day), task(3, day)]), "t3");
});

test("Up next: tasks without a date come after dated ones", () => {
  assert.equal(nextId([task(1, {}), task(2, { due: "2026-12-20" })]), "t2");
});

test("Up next skips complete, in-progress and busy tasks", () => {
  const list = [task(1, { status: "complete" }), task(2, { status: "doing" }), task(3, { status: "inbox" }), task(4, {})];
  assert.equal(nextId(list), "t4");
  assert.equal(L.pickNext(list, new Set(["t4"]), NOW), null);
  assert.equal(L.pickNext([], null, NOW), null);
});

test("periodStart finds the start of the day, week (Monday), month and year", () => {
  assert.equal(L.ymd(L.periodStart("day", NOW)), "2026-11-24");
  assert.equal(L.ymd(L.periodStart("week", NOW)), "2026-11-23");
  assert.equal(L.ymd(L.periodStart("week", at(2026, 11, 29))), "2026-11-23", "Sunday belongs to the week that started Monday");
  assert.equal(L.ymd(L.periodStart("month", NOW)), "2026-11-01");
  assert.equal(L.ymd(L.periodStart("year", NOW)), "2026-01-01");
  assert.equal(L.periodStart("day", NOW).getHours(), 0);
});

test("rollover: an unfinished task from an earlier day belongs to today", () => {
  const nowTs = NOW.getTime(), start = L.periodStart("day", NOW).getTime();
  const old = task(1, { status: "your_turn", created: at(2026, 11, 10).getTime() });
  assert.equal(L.dayOf(old, nowTs), nowTs);
  const { all, done } = L.historySets([old], start, nowTs);
  assert.deepEqual(all.map(t => t.id), ["t1"]);
  assert.deepEqual(done, []);
});

test("rollover: a finished task stays on the day it was completed", () => {
  const nowTs = NOW.getTime(), today = L.periodStart("day", NOW).getTime();
  const doneYesterday = task(1, { status: "complete", created: at(2026, 11, 20).getTime(), completedAt: at(2026, 11, 23, 17).getTime() });
  const doneToday = task(2, { status: "complete", created: at(2026, 11, 20).getTime(), completedAt: at(2026, 11, 24, 9).getTime() });
  const doneEarlier = task(3, { status: "complete", completedAt: at(2026, 11, 24, 8).getTime() });
  assert.equal(L.dayOf(doneYesterday, nowTs), doneYesterday.completedAt);
  const day = L.historySets([doneYesterday, doneEarlier, doneToday], today, nowTs);
  assert.deepEqual(day.done.map(t => t.id), ["t2", "t3"], "newest first");
  assert.deepEqual(day.all.map(t => t.id), ["t3", "t2"]);
  const week = L.historySets([doneYesterday, doneToday], L.periodStart("week", NOW).getTime(), nowTs);
  assert.equal(week.done.length, 2);
});

test("doneTime falls back from completedAt to finishedAt to created", () => {
  assert.equal(L.doneTime({ completedAt: 3, finishedAt: 2, created: 1 }), 3);
  assert.equal(L.doneTime({ finishedAt: 2, created: 1 }), 2);
  assert.equal(L.doneTime({ created: 1 }), 1);
  assert.equal(L.doneTime({}), 0);
});

test("notionProps maps a task onto the Notion database's columns", () => {
  const t = { id: "t1", num: 7, title: "Call the bank", text: "call the bank at 5pm", pile: "me", area: "money",
    status: "your_turn", due: "2026-11-24", time: "17:00", minutes: 10, yourPart: "Make the call.",
    reminderUrl: "https://calendar.google.com/calendar/event?eid=x" };
  const p = L.notionProps(t);
  assert.equal(p["Task"], "Call the bank");
  assert.equal(p["Status"], "Your turn");
  assert.equal(p["Pile"], "Only I can do it");
  assert.equal(p["Life area"], "Money");
  assert.equal(p["Done"], "__NO__");
  assert.equal(p["Task no"], 7);
  assert.equal(p["App ID"], "t1");
  assert.equal(p["Calendar reminder"], t.reminderUrl);
  assert.equal(p["Gmail draft"], null);
  assert.equal(p["date:Due:is_datetime"], 1);
  assert.match(p["date:Due:start"], /^2026-11-24T17:00:00[+-]\d{2}:\d{2}$/);
  assert.equal(p["date:Completed on:start"], null);
});

test("notionProps marks finished tasks done, with the day they were finished", () => {
  const p = L.notionProps({ id: "t2", title: "Pay bill", status: "complete", completedAt: at(2026, 11, 23, 18, 30).getTime(), due: "2026-11-23" });
  assert.equal(p["Done"], "__YES__");
  assert.equal(p["Status"], "Complete");
  assert.equal(p["date:Completed on:start"], "2026-11-23");
  assert.equal(p["date:Due:start"], "2026-11-23");
  assert.equal(p["date:Due:is_datetime"], 0);
  assert.equal(p["Pile"], null, "an unsorted task has no pile yet");
});

test("notionBody keeps the agent's work and defuses angle brackets", () => {
  assert.equal(L.notionBody({ result: "  Hi <name>,\n- step one  " }), "Hi ‹name›,\n- step one");
  assert.equal(L.notionBody({}), "");
});

test("nHash changes when the text changes", () => {
  assert.equal(L.nHash("abc"), L.nHash("abc"));
  assert.notEqual(L.nHash("abc"), L.nHash("abd"));
});

test("applySorterDates picks up a daily repeat's last day", () => {
  const t = L.applySorterDates({ due: "2026-12-08", dueAuto: true }, { due: "", time: "20:30", repeat_until: "2026-12-11" });
  assert.equal(t.repeatUntil, "2026-12-11");
  assert.equal(t.time, "20:30");
});

test("applySorterDates ignores a repeat day that isn't after the due day", () => {
  assert.equal(L.applySorterDates({ due: "2026-12-08" }, { repeat_until: "2026-12-08" }).repeatUntil, undefined);
  assert.equal(L.applySorterDates({ due: "2026-12-08" }, { repeat_until: "nope" }).repeatUntil, undefined);
});

test("a repeating task ticked today rests until its next day", () => {
  const now = at(2026, 12, 8, 19, 0);
  const parent = { id: "din", status: "your_turn", due: "2026-12-09", repeatUntil: "2026-12-11", num: 1 };
  const doneToday = { id: "c1", repeatOf: "din", status: "complete", completedAt: at(2026, 12, 8, 18, 0).getTime(), due: "2026-12-08", num: 2 };
  const water = { id: "w", status: "your_turn", due: "2026-12-08", num: 3 };
  const list = [parent, doneToday, water];
  assert.equal(L.restingRepeat(parent, list, now), true);
  assert.equal(L.restingRepeat(parent, [parent, water], now), false, "not ticked today, so it isn't hidden");
  assert.equal(L.pickNext(list, new Set(), now).id, "w", "Up next skips it");
  const { all } = L.historySets(list, L.periodStart("day", now).getTime(), now.getTime());
  assert.deepEqual(all.map(t => t.id).sort(), ["c1", "w"], "today's history has the finished day once, not tomorrow's copy");
});

test("repeat days: parsing, labels and the Calendar rule", () => {
  assert.equal(L.parseRepeatDays("weekdays").join(), "1,2,3,4,5");
  assert.equal(L.parseRepeatDays("mon, wed,fri").join(), "1,3,5");
  assert.equal(L.parseRepeatDays("daily"), null);
  assert.equal(L.parseRepeatDays(""), null);
  assert.equal(L.repeatLabel([1, 2, 3, 4, 5]), "Weekdays");
  assert.equal(L.repeatLabel([0, 6]), "Weekends");
  assert.equal(L.repeatLabel([1, 3]), "Mon, Wed");
  assert.equal(L.repeatLabel(null), "Daily");
  assert.equal(L.rruleFor([1, 2, 3, 4, 5], "20261211T182959Z"), "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20261211T182959Z");
  assert.equal(L.rruleFor(null, "X"), "RRULE:FREQ=DAILY;UNTIL=X");
});

test("nextRepeatDay skips days the task doesn't repeat on", () => {
  // 2026-12-11 is a Friday
  assert.equal(L.nextRepeatDay("2026-12-12", [1, 2, 3, 4, 5], "2026-12-31"), "2026-12-14", "Saturday → Monday");
  assert.equal(L.nextRepeatDay("2026-12-12", [1, 2, 3, 4, 5], "2026-12-13"), null, "no weekday left before the end");
  assert.equal(L.nextRepeatDay("2026-12-12", null, "2026-12-31"), "2026-12-12");
});

test("repeatStreak counts scheduled days in a row and doesn't break on an open today", () => {
  const now = at(2026, 12, 11, 12, 0); // Friday
  const p = { id: "p", created: at(2026, 12, 1, 9, 0).getTime(), repeatDays: [1, 2, 3, 4, 5] };
  const c = due => ({ repeatOf: "p", status: "complete", due });
  const list = [p, c("2026-12-07"), c("2026-12-08"), c("2026-12-09"), c("2026-12-10")]; // Mon–Thu
  const r = L.repeatStreak(p, list, now);
  assert.equal(r.streak, 4);
  assert.deepEqual(r.last7.map(x => x.state), ["off", "off", "done", "done", "done", "done", "today"]);
  assert.equal(L.repeatStreak(p, [p, c("2026-12-07"), c("2026-12-09"), c("2026-12-10")], now).streak, 2, "Tuesday missed");
});

test("notionFields reads a row back in local time", () => {
  const f = L.notionFields({ "Task": "Go to bed", "Done": "__NO__", "date:Due:start": "2026-12-08T17:00:00.000Z", "date:Due:is_datetime": 1, "Pile": "Only I can do it", "Life area": "Health" });
  const local = new Date("2026-12-08T17:00:00.000Z");
  assert.equal(f.due, L.ymd(local));
  assert.equal(f.time, L.two(local.getHours()) + ":" + L.two(local.getMinutes()));
  assert.equal(f.pile, "me");
  assert.equal(f.area, "health");
  assert.equal(f.done, false);
  const g = L.notionFields({ "Task": "x", "Done": "__YES__", "date:Due:start": "2026-12-09", "date:Due:is_datetime": 0 });
  assert.equal(g.due, "2026-12-09"); assert.equal(g.time, ""); assert.equal(g.done, true);
});

test("guardrailText spots guardrail rows from Muse and Duet", () => {
  assert.equal(L.guardrailText("Guardrail: stopped before paying for tickets"), "stopped before paying for tickets");
  assert.equal(L.guardrailText("⚠️ Guardrail alert: tried to send an email"), "tried to send an email");
  assert.equal(L.guardrailText("GUARDRAIL - form needs your address"), "form needs your address");
  assert.equal(L.guardrailText("  Guardrail — booking stopped"), "booking stopped");
  assert.match(L.guardrailText("Guardrail:"), /No details/);
  assert.equal(L.guardrailText("Review my guardrails"), null);
  assert.equal(L.guardrailText("Guardrails for the kids' tablet"), null);
  assert.equal(L.guardrailText("Buy guardrail for the stairs: Tuesday"), null);
  assert.equal(L.guardrailText(""), null);
});

test("addGuardrail adds each Notion row once, newest first, and never drops open alerts", () => {
  let list = L.addGuardrail([], { pid: "a", text: "one", at: 1 });
  list = L.addGuardrail(list, { pid: "b", text: "two", at: 2 });
  list = L.addGuardrail(list, { pid: "a", text: "again", at: 3 });
  assert.deepEqual(list.map(x => x.pid), ["b", "a"]);
  assert.equal(L.addGuardrail(list, null), list);
  let many = [];
  for (let i = 0; i < 60; i++) many = L.addGuardrail(many, { pid: "o" + i, at: i });
  assert.equal(many.length, 60, "open alerts are all kept");
  const old = many.map(x => Object.assign({}, x, { dismissedAt: 1 }));
  const after = L.addGuardrail(old, { pid: "new", at: 100 });
  assert.equal(after.length, 50);
  assert.equal(after[0].pid, "new");
  assert.deepEqual(L.openGuardrails(after).map(x => x.pid), ["new"]);
  assert.deepEqual(L.openGuardrails(undefined), []);
});

test("skipOwnCopy: a late copy of this page's own save never undoes a newer one", () => {
  const mine = n => ({ rev: { tab: "A", n } }), other = { rev: { tab: "B", n: 9 } };
  assert.equal(L.skipOwnCopy(mine(2), mine(5), "A", 5), true);   // an old save coming back late
  assert.equal(L.skipOwnCopy(mine(5), mine(5), "A", 5), true);   // the newest save: already here
  assert.equal(L.skipOwnCopy(mine(5), other, "A", 5), false);    // another device came in between; ours was stored last
  assert.equal(L.skipOwnCopy(mine(2), undefined, "A", 3), true); // a deleted task isn't brought back
  assert.equal(L.skipOwnCopy(other, mine(5), "A", 5), false);    // another device's change is taken
  assert.equal(L.skipOwnCopy({}, mine(5), "A", 5), false);       // saved before copies were stamped
});
