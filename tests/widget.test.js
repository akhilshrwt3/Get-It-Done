// The iPhone widget (widget/widget.js) runs in the Claude app, not in index.html. These tests run its data part
// against made-up Notion rows.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const code = fs.readFileSync(path.join(__dirname, "../widget/widget.js"), "utf8");
const NOW = Date.UTC(2026, 11, 29, 14, 30), id = n => n.toString(16).padStart(32, "0");
const row = (n, Task, start, o = {}) => ({ Task, Done: "__NO__", Status: "Your turn", "Life area": "Health", "date:Due:start": start, "date:Due:is_datetime": start.includes("T") ? 1 : 0,
  url: "https://app.notion.com/p/" + id(n), ...o });

function start(rows, calls = [], update = async () => ({})) {
  const node = () => ({}), box = { Intl, console };
  for (const n of ["Text", "Icon", "VStack", "HStack", "ZStack", "Button", "Link", "List", "Header", "Spacer", "Rectangle", "RoundedRectangle", "Gauge"]) box[n] = node;
  box.connector = { call: async (tool, input) => { calls.push([tool, input]); return tool === "notion-update-page" ? update() : { data: { results: rows, has_more: false } }; } };
  vm.createContext(box); vm.runInContext(code, box);
  const ctx = { state: structuredClone(box.widget.initialState), now: NOW, timeZone: "UTC", locale: "en-US", family: "medium", width: 342, height: 162 };
  return { widget: box.widget, ctx };
}

test("the public copy holds no real Notion view id", () => {
  assert.match(code, /const VIEW = "view:\/\/YOUR-VIEW-ID"/);
});

test("open tasks load; deleted rows and guardrail alerts don't", async () => {
  const { widget, ctx } = start([row(1, "Later", "2027-01-03"), row(2, "Dinner", "2026-12-29T15:00:00.000Z"), row(3, "Gone", "2026-12-29", { Status: "Deleted in app" }),
    row(4, "Guardrail: stopped at a payment", "2026-12-29"), row(5, "Lunch", "2026-12-29", { Done: "__YES__" })]);
  await widget.load(ctx);
  assert.deepEqual(Array.from(ctx.state.tasks, t => t.name), ["Dinner", "Later"]);
  assert.deepEqual(Object.values(ctx.state.done).map(d => d.Health), [1]);
  for (const family of ["small", "medium", "large", "extraLarge", "extraWide"]) assert.ok(widget.render({ ...ctx, family }));
});

test("Done ticks only that row's Done box and counts it", async () => {
  const calls = [], { widget, ctx } = start([row(2, "Dinner", "2026-12-29")], calls);
  await widget.load(ctx); await widget.actions.done(ctx, { id: id(2) });
  assert.equal(JSON.stringify(calls[1]), JSON.stringify(["notion-update-page", { page_id: id(2), command: "update_properties", properties: { Done: "__YES__" } }]));
  assert.equal(ctx.state.tasks.length, 0);
  assert.deepEqual(Object.values(ctx.state.done).map(d => d.Health), [1]);
});

test("a tap that needs confirming keeps the task and asks again", async () => {
  const { widget, ctx } = start([row(2, "Dinner", "2026-12-29")], [], async () => { throw Object.assign(new Error("again"), { confirm: true }); });
  await widget.load(ctx); await widget.actions.done(ctx, { id: id(2) });
  assert.equal(ctx.state.tasks.length, 1);
  assert.equal(ctx.state.armed.id, id(2));
});
