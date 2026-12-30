(() => {
  const { two, ymd, DATE_RE, TIME_RE, dueDays, dueText, splitLines, applySorterDates, withDefaultDue,
    doneTime, periodStart, dayOf, historySets, restingRepeat: restingRepeatIn,
    dayPlus, cleanDays, parseRepeatDays, repeatsOn, nextRepeatDay, repeatLabel, rruleFor, repeatStreak, notionFields, sameNotion, N_SCHEMA, notionProps, notionBody, nHash, WEEKDAYS, WEEKENDS, DAY_SHORT, guardrailText, addGuardrail, openGuardrails, skipOwnCopy } = window.GidLogic;
  const AREAS = ["work", "home", "family", "money", "health"];
  const PILES = {
    agent:    { name: "Agent does it",   hint: "Finished for you, start to end" },
    together: { name: "We do it together", hint: "The agent does most, you finish" },
    me:       { name: "Only I can do it",  hint: "You do it, the agent helps you prepare" }
  };
  const STATUS = {
    inbox:    ["New", ""],
    queued:   ["Sorted", ""],
    doing:    ["Doer working", "working"],
    checking: ["Checking", "working"],
    done:     ["Done by agent", "good"],
    your_turn:["Your turn", "you"],
    needs_ok: ["Needs your OK", "ok"],
    approved: ["Approved, send it yourself", "you"],
    flagged:  ["Needs a look", "bad"],
    complete: ["Complete", "good"],
    team_suggest: ["Team suggested", "ok"],
    muse_suggest: ["Muse suggested", "ok"],
    duet_suggest: ["Duet suggested", "ok"],
    team:     ["Team working", "working"]
  };
  const SAVED = new Set(["done", "your_turn", "needs_ok", "approved", "complete"]);
  const HARD_STOP = new Set(["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed", "session_expired"]);

  const $ = id => document.getElementById(id);
  // replaceChildren would show null or false as text; leave them out.
  const kidsOf = (...a) => a.flat().filter(x => x !== null && x !== undefined && x !== false);
  // Text with https links made clickable. Markdown links [text](https://...) show their text; nothing else is markup.
  function linkified(text) {
    const out = [], re = /\[([^\]\n]{1,300})\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>"')\]]+)/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
      const url = m[2] || m[3], label = m[1] && !/^https?:\/\//.test(m[1]) ? m[1] : /google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/.test(url) ? "Open in Google Maps" : url;
      out.push(h("a", { href: url, target: "_blank", rel: "noopener", text: label }));
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push(document.createTextNode(text.slice(last)));
    return out;
  }
  const tasks = new Map();
  const busy = new Set();
  const writes = new Map();
  const saveCount = new Map(); // how many times this page has saved each task (see skipOwnCopy)
  let mcp = null;
  let col = null, sample = null, running = false, ctl = null, stopReason = null;
  let open = null, armed = null, editing = null, ledgerEdit = null, cardEdit = null, pendingRender = false;
  let filter = "all";
  try { filter = localStorage.getItem("gid.filter") || "all"; } catch (e) {}
  let statusMsg = "";
  // Demo mode: opened outside claude.ai (for example on GitHub Pages), the page shows sample tasks you can look at but not change.
  let demo = false, toastLock = 0;
  const REPO = "https://github.com/akhilshrwt3/Get-It-Done#make-your-own-copy";
  function readOnly() { toast("This is a read-only demo. Make your own copy on claude.ai to add and change tasks.", true); toastLock = Date.now() + 1500; }
  const helpers = { sorter: new Map(), doer: new Map(), checker: new Map() };
  const lastLine = { sorter: "Waiting for new tasks", doer: "Waiting for sorted tasks", checker: "Nothing to check yet" };

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) { if (c == null || c === false) continue; el.append(c.nodeType ? c : String(c)); }
    return el;
  }
  const pad = n => String(n || 0).padStart(3, "0");
  const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
  function fmt(min) {
    min = Math.round(min);
    if (min < 60) return { v: String(min), u: "min" };
    const hh = Math.floor(min / 60), mm = min % 60;
    return { v: hh + "h " + String(mm).padStart(2, "0"), u: "min" };
  }
  const uid = () => "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function toast(msg, force) {
    // In demo mode the read-only message wins over any toast fired right after it.
    if (!force && Date.now() < toastLock) return;
    const t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 3200);
  }
  function notice(msg) { const n = $("notice"); n.textContent = msg || ""; n.hidden = !msg; }

