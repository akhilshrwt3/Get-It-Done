#!/usr/bin/env node
// Builds index.html from the files in src/.
//
//   node scripts/build.js          write index.html
//   node scripts/build.js --check  exit 1 if index.html is out of date (used by the tests)
//
// The app has to stay ONE self-contained file, because that file is what gets published as a
// Claude artifact and what GitHub Pages serves as the demo. So src/ is only a way to read and edit
// the code in parts: src/index.template.html lists every part in order, and this script pastes each
// part in where its "@include" line is. No dependencies, no minifying, no changes to the code.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "src");
const OUT = path.join(ROOT, "index.html");

// One include per line, written as a comment that fits where it sits: CSS, HTML or JavaScript.
const INCLUDE = /^(?:\/\* @include (\S+) \*\/|<!-- @include (\S+) -->|\/\/ @include (\S+))\n/gm;

function build() {
  const template = fs.readFileSync(path.join(SRC, "index.template.html"), "utf8");
  const used = [];
  const html = template.replace(INCLUDE, (_, a, b, c) => {
    const rel = a || b || c;
    const file = path.join(SRC, rel);
    if (!file.startsWith(SRC + path.sep) || !fs.existsSync(file)) throw new Error("src/index.template.html includes a missing file: " + rel);
    used.push(rel);
    return fs.readFileSync(file, "utf8");
  });
  return { html, used };
}

// Every part file in src/ (everything except the template itself).
function partFiles(dir = SRC) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return partFiles(p);
    const rel = path.relative(SRC, p).split(path.sep).join("/");
    return rel === "index.template.html" || e.name.startsWith(".") ? [] : [rel];
  });
}

module.exports = { build, partFiles, OUT };

if (require.main === module) {
  const { html, used } = build();
  const unused = partFiles().filter(f => !used.includes(f));
  if (unused.length) { console.error("These files in src/ are not included in src/index.template.html:\n  " + unused.join("\n  ")); process.exit(1); }
  if (process.argv.includes("--check")) {
    if (fs.readFileSync(OUT, "utf8") !== html) { console.error("index.html is out of date. Run: npm run build"); process.exit(1); }
    console.log("index.html is up to date.");
  } else {
    fs.writeFileSync(OUT, html);
    console.log("Built index.html from " + used.length + " files in src/.");
  }
}
