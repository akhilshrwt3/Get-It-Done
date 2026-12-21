  /* ---------- Helpers (live cards) ---------- */
  function helperStart(name, t, verb) { helpers[name].set(t ? t.id : "batch", (t ? "#" + pad(t.num) + "  " : "") + verb); renderHelpers(); }
  function helperEnd(name, t, line) { helpers[name].delete(t ? t.id : "batch"); if (line) lastLine[name] = line; renderHelpers(); }
  function renderHelpers() {
    for (const name of ["sorter", "doer", "checker"]) {
      const el = $("h-" + name), on = helpers[name].size > 0;
      el.classList.toggle("on", on);
      el.querySelector(".state").textContent = on ? (helpers[name].size > 1 ? "Working on " + helpers[name].size : "Working") : "Idle";
      el.querySelector(".now").textContent = on ? [...helpers[name].values()].join("   ·   ") : lastLine[name];
    }
    $("crew").classList.toggle("quiet", !running && !["sorter", "doer", "checker"].some(n => helpers[n].size));
  }

