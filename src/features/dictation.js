  /* ---------- Dictation: speak tasks into the add box ---------- */
  // Claude's own speech-to-text fills the box as you talk. Saying "next task" or "new task" starts a new line,
  // so one breath can add several tasks. Nothing is added until you press Add or Get it Done.
  let dict = null;
  const mic = $("mic"), partial = $("partial");
  function addSpoken(text) {
    let t = String(text || "").replace(/[ \t]*\b(?:next|new) task\b[.,!?]?[ \t]*/gi, "\n");
    if (!input.value || /\n$/.test(input.value)) t = t.replace(/^[ \t]+/, "");
    t = t.replace(/(^|\n)([a-z])/g, (m, a, b) => a + b.toUpperCase());
    input.value = (input.value + t).replace(/\n{2,}/g, "\n");
    grow(); input.scrollTop = input.scrollHeight;
  }
  function micState(state) {
    const on = state === "listening", waiting = state === "starting" || state === "finishing";
    mic.classList.toggle("live", on || state === "finishing");
    mic.classList.toggle("wait", state === "starting");
    mic.setAttribute("aria-pressed", String(on || waiting));
    mic.querySelector(".mic-label").textContent = on ? "Stop" : state === "starting" ? "Starting…" : state === "finishing" ? "Finishing…" : "Dictate";
    if (state === "idle") { partial.textContent = ""; partial.hidden = true; }
  }
  const DICT_MSG = {
    not_granted: "Dictation is off for this page. Turn it on from the page's Permissions menu if you want it.",
    unavailable: "Dictation isn't available here. Try Chrome or the Claude desktop app, or keep typing.",
    rate_limited: "Dictation is busy right now. Try again in a moment.",
    upstream_error: "The microphone or speech service stopped. Try again."
  };
  mic.addEventListener("click", () => {
    if (!dict) return;
    if (dict.active()) { dict.stop().catch(() => {}); return; }
    input.focus();
    // start() must run straight from the click, before anything is awaited.
    dict.start().catch(e => {
      const code = e && e.code;
      if (code === "unavailable") mic.hidden = true;
      if (DICT_MSG[code]) toast(DICT_MSG[code]);
    });
  });
  async function setupDictation(C) {
    try { dict = await C.use("dictation"); } catch (e) { dict = null; }
    if (!dict) return;
    dict.onPartial(({ text }) => { partial.textContent = text || ""; partial.hidden = !text; });
    dict.onFinal(({ text }) => addSpoken(text));
    dict.onState(({ state, reason }) => {
      micState(state);
      if (state === "idle" && reason === "time_limit") toast("Dictation stops after an hour. Press the mic to keep going.");
      if (state === "idle" && reason === "unavailable") mic.hidden = true;
    });
    mic.hidden = false;
  }

