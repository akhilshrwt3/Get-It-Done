  /* ---------- Adding tasks ---------- */
  // The status line under the add box shows the latest message from the helpers.
  function say(role, text) { statusMsg = text; renderTop(); if (role === "bot") toast(text); }
  function addFromText(raw) {
    const lines = splitLines(raw);
    if (!lines.length) return;
    statusMsg = "";
    const quick = $("quickToggle").checked;
    for (const line of lines) { const t = newTask(line.slice(0, 400)); if (quick) t.quick = true; save(t); }
  }

