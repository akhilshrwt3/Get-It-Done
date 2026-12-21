  /* ---------- Timers ---------- */
  // A countdown on any open task: 15 min, 30 min, 1 hour, 2 hours or your own minutes, optionally repeating
  // (for "drink water every hour"). When it ends the page chimes, flashes the tab title and shows a pop-up.
  // It only rings while this page is open. Timers are kept in this browser, so a reload keeps them running.
  const TIMER_KEY = "gid.timers";
  let timers = [], timerPick = null, audioCtx = null, alarmQueue = [], titleFlash = 0, baseTitle = document.title;
  try { const v = JSON.parse(localStorage.getItem(TIMER_KEY) || "[]"); if (Array.isArray(v)) timers = v.filter(x => x && x.id && x.endsAt); } catch (e) {}
  function storeTimers() { try { localStorage.setItem(TIMER_KEY, JSON.stringify(timers)); } catch (e) {} }
  const timerOf = id => timers.find(x => x.id === id);
  function leftText(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000)), hh = Math.floor(sec / 3600), mm = Math.floor(sec % 3600 / 60), ss = sec % 60;
    return (hh ? hh + ":" + two(mm) : mm) + ":" + two(ss);
  }
  function unlockSound() {
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) { audioCtx = null; }
  }
  function chime() {
    if (!audioCtx) return;
    try {
      const t0 = audioCtx.currentTime;
      [0, 0.35, 0.7].forEach((d, i) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "sine"; o.frequency.value = i === 2 ? 1046.5 : 880;
        g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.25, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.3);
        o.connect(g).connect(audioCtx.destination); o.start(t0 + d); o.stop(t0 + d + 0.32);
      });
    } catch (e) {}
  }
  function startTimer(t, minutes, repeat) {
    const m = Math.round(Number(minutes));
    if (!(m >= 1 && m <= 720)) { toast("Pick between 1 minute and 12 hours."); return; }
    unlockSound();
    timers = timers.filter(x => x.id !== t.id).concat({ id: t.id, title: t.title || t.text, minutes: m, repeat: !!repeat, endsAt: Date.now() + m * 60000 });
    storeTimers(); timerPick = null; render(true); renderTimers();
    toast((repeat ? "Repeating timer: every " : "Timer set for ") + (m % 60 === 0 ? plural(m / 60, "hour") : m + " min") + ". Keep this page open to hear it.");
  }
  function stopTimer(id, quiet) {
    timers = timers.filter(x => x.id !== id); storeTimers(); render(true); renderTimers();
    if (!quiet) toast("Timer stopped.");
  }
  function timerChip(t) {
    const x = timerOf(t.id);
    return x ? h("span", { class: "due timer", "data-timer": t.id, title: x.repeat ? "Repeats every " + x.minutes + " min" : "Timer", text: "⏱ " + leftText(x.endsAt - Date.now()) + (x.repeat ? " ↻" : "") }) : null;
  }
  function timerButton(t) {
    const x = timerOf(t.id);
    return x ? h("button", { class: "btn", type: "button", text: "Stop timer", onclick: () => stopTimer(t.id) })
      : h("button", { class: "btn", type: "button", "aria-expanded": String(timerPick === t.id), text: "Timer",
          onclick: () => { timerPick = timerPick === t.id ? null : t.id; unlockSound(); render(true); } });
  }
  function timerPicker(t) {
    const mins = h("input", { id: "tm-min-" + t.id, class: "hold", type: "number", min: "1", max: "720", step: "1", placeholder: "min", "aria-label": "Minutes" });
    const rep = h("input", { id: "tm-rep-" + t.id, type: "checkbox", checked: !!t.repeatUntil || /water|break|stretch|posture|eyes/i.test(t.title || "") });
    const go = m => startTimer(t, m, rep.checked);
    mins.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); go(mins.value); } });
    return h("div", { class: "tpick" },
      [[15, "15 min"], [30, "30 min"], [60, "1 hour"], [120, "2 hours"]].map(([m, l]) => h("button", { class: "btn", type: "button", text: l, onclick: () => go(m) })),
      mins, h("button", { class: "btn primary", type: "button", text: "Start", onclick: () => go(mins.value) }),
      h("label", { class: "quick sm", for: rep.id, title: "Starts again each time it rings, until you stop it" }, rep, "Repeat"),
      h("p", { class: "hint", text: "The app chimes and shows a pop-up when time's up. It only rings while this page is open." }));
  }
  function renderTimers() {
    const el = $("timers");
    const live = timers.filter(x => tasks.has(x.id) || !col);
    el.hidden = !live.length;
    if (!live.length) { el.replaceChildren(...kidsOf()); return; }
    el.replaceChildren(...kidsOf(h("span", { class: "lbl", text: "Timers" }), ...live.map(x => h("span", { class: "tchip" },
      h("span", { class: "nm", text: x.title }), h("span", { class: "left", "data-timer": x.id, text: leftText(x.endsAt - Date.now()) }),
      x.repeat ? h("span", { class: "rp", text: "every " + (x.minutes % 60 === 0 ? plural(x.minutes / 60, "hr") : x.minutes + " min") }) : null,
      h("button", { type: "button", "aria-label": "Stop timer for " + x.title, text: "Stop", onclick: () => stopTimer(x.id) })))));
  }
  function showAlarm() {
    const el = $("alarm"), a = alarmQueue[0];
    if (!a) { el.hidden = true; clearInterval(titleFlash); titleFlash = 0; document.title = baseTitle; return; }
    const t = tasks.get(a.id);
    const close = () => { alarmQueue.shift(); showAlarm(); };
    el.replaceChildren(...kidsOf(
      h("h2", { id: "alarmTitle", text: "⏰ " + a.title }),
      h("p", { text: a.missed ? "Its timer ended while the page was closed." : a.repeat ? "Time's up. It'll ring again in " + (a.minutes % 60 === 0 ? plural(a.minutes / 60, "hour") : a.minutes + " min") + "." : "Time's up." }),
      h("div", { class: "btns" },
        h("button", { class: "btn primary", type: "button", text: "OK", onclick: close }),
        h("button", { class: "btn", type: "button", text: "5 more min", onclick: () => {
          // A repeating timer keeps repeating: only this ring moves 5 minutes later.
          const x = timerOf(a.id);
          if (x) { x.endsAt = Date.now() + 5 * 60000; storeTimers(); render(true); renderTimers(); toast("I'll ring again in 5 minutes."); }
          else if (t) startTimer(t, 5, false);
          close(); } }),
        t && t.status !== "complete" && !restingRepeatIn(t, tasks.values()) ? h("button", { class: "btn", type: "button", text: "Mark done", onclick: () => { if (a.repeat) stopTimer(a.id, true); markComplete(t); close(); } }) : null)));
    el.hidden = false;
    el.querySelector(".btn.primary").focus({ preventScroll: true });
    if (!titleFlash) { let on = false; titleFlash = setInterval(() => { on = !on; document.title = on ? "⏰ " + a.title : baseTitle; }, 1000); }
  }
  function tickTimers() {
    if (!timers.length) return;
    const now = Date.now();
    let changed = false;
    for (const x of timers.slice()) {
      if (x.endsAt > now) continue;
      const missed = now - x.endsAt > 5 * 60000;
      alarmQueue.push({ id: x.id, title: x.title, repeat: x.repeat, minutes: x.minutes, missed });
      if (x.repeat) { while (x.endsAt <= now) x.endsAt += x.minutes * 60000; }
      else timers = timers.filter(y => y !== x);
      changed = true;
    }
    if (changed) { storeTimers(); chime(); showAlarm(); render(true); renderTimers(); }
    for (const el of document.querySelectorAll("[data-timer]")) {
      const x = timerOf(el.getAttribute("data-timer")); if (!x) continue;
      const txt = leftText(x.endsAt - now);
      el.textContent = el.classList.contains("left") ? txt : "⏱ " + txt + (x.repeat ? " ↻" : "");
    }
  }
  setInterval(tickTimers, 1000);
  // A finished or deleted task's timer stops with it.
  function pruneTimers() {
    const before = timers.length;
    timers = timers.filter(x => { const t = tasks.get(x.id); return !col || (t && t.status !== "complete"); });
    if (timers.length !== before) storeTimers();
  }

