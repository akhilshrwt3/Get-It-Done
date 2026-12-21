// index.html is built from src/ (see scripts/build.js). These tests make sure the two never drift apart.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { build, partFiles, OUT } = require("../scripts/build.js");

test("index.html matches what src/ builds (run `npm run build` after editing src/)", () => {
  assert.ok(fs.readFileSync(OUT, "utf8") === build().html, "index.html is out of date. Run: npm run build");
});

test("every file in src/ is included exactly once", () => {
  const { used } = build();
  assert.deepEqual([...used].sort(), [...new Set(used)].sort(), "a file is included twice");
  assert.deepEqual(partFiles().filter(f => !used.includes(f)), [], "files in src/ that index.template.html doesn't include");
});
