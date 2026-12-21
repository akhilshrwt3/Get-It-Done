  /* ---------- Day templates ---------- */
  // Save a day's tasks (names, times, piles, areas) and add them again for today or tomorrow in one tap.
  // Added tasks skip the helpers; timed ones get their Calendar reminders. Kept in the "_templates" record.
  let templates = [], tplOpen = false, tplArmed = null;
  function saveTemplates(list) {
    templates = list; renderTemplates();
    if (col) col.doc("_templates").set({ list }).catch(() => toast("Couldn't save the template. Try again."));
  }
  function todaysItems() {
    const all = [...tasks.values()], todayStart = periodStart("day").getTime(), seen = new Set(), out = [];
    const today = all.filter(t => !restingRepeatIn(t, all) && (t.status === "complete" ? doneTime(t) >= todayStart : !t.repeatOf && (dueDays(t.due) ?? 0) <= 0));
    for (const t of today.sort((a, b) => (a.time || "99").localeCompare(b.time || "99"))) {
      const title = (t.title || t.text || "").trim(), k = title.toLowerCase();
      if (!title || seen.has(k)) continue; seen.add(k);
      out.push({ title, text: t.text || title, time: t.time || "", area: t.area || "home", pile: PILES[t.pile] ? t.pile : "me" });
    }
    return out.slice(0, 40);
  }
  // A template item: { title, text, time, area, pile, remind }. remind (default on) = "Just remind me":
  // the task goes straight onto your list. Off = the helpers work on it when you press Get it Done.
  const remindOf = it => it.remind !== false;
  function addTemplate(tp, day) {
    const all = [...tasks.values()];
    const have = new Set(all.filter(t => t.status !== "complete" && t.due === day).map(t => (t.title || "").toLowerCase()));
    let added = 0, forHelpers = 0;
    for (const it of tp.items) {
      if (!it.title || have.has(it.title.toLowerCase())) continue;
      const t = newTask(it.text || it.title), remind = remindOf(it);
      Object.assign(t, { title: it.title, pile: PILES[it.pile] ? it.pile : "me", area: AREAS.includes(it.area) ? it.area : "home",
        due: day, dueAuto: false, time: TIME_RE.test(it.time || "") ? it.time : "" });
      if (remind) Object.assign(t, { status: "your_turn", quick: true, finishedAt: Date.now(), yourPart: "From your \"" + tp.name + "\" template." });
      else { t.status = "queued"; forHelpers++; }
      save(t); added++;
    }
    toast(!added ? "Those tasks are already on " + shortDay(day) + "."
      : plural(added, "task") + " added for " + shortDay(day) + "." + (forHelpers ? " Press Get it Done for the helpers to work on " + (forHelpers === 1 ? "1 of them." : forHelpers + " of them.") : ""));
    if (added) syncReminders();
  }
  // Editing a template: rename it, change each task's name, time, pile and "Just remind me", add or remove tasks.
  let tplEdit = null, tplDraft = null;
  function startTplEdit(tp) { tplEdit = tp.id; tplArmed = null; tplDraft = { name: tp.name, items: tp.items.map(it => ({ ...it, remind: remindOf(it), key: uid() })) }; renderTemplates(); }
  function tplEditor(tp) {
    const d = tplDraft;
    const nameIn = h("input", { id: "tpe-name", class: "hold", type: "text", maxlength: "40", value: d.name, "aria-label": "Template name" });
    nameIn.addEventListener("input", () => { d.name = nameIn.value; });
    const rows = d.items.map((it, i) => {
      const k = it.key;
      const title = h("input", { id: "tpe-t-" + k, class: "hold", type: "text", maxlength: "120", value: it.title, placeholder: "Task", "aria-label": "Task " + (i + 1) });
      title.addEventListener("input", () => { it.title = title.value; it.text = title.value; });
      const time = h("input", { id: "tpe-h-" + k, class: "hold", type: "time", value: it.time || "", "aria-label": "Time for task " + (i + 1) });
      time.addEventListener("change", () => { it.time = TIME_RE.test(time.value) ? time.value : ""; });
      const pile = h("select", { id: "tpe-p-" + k, class: "hold", "aria-label": "Pile for task " + (i + 1) },
        Object.entries(PILES).map(([v, pl]) => h("option", { value: v, selected: v === (it.pile || "me"), text: pl.name })));
      pile.addEventListener("change", () => { it.pile = pile.value; });
      const rem = h("input", { id: "tpe-r-" + k, type: "checkbox", class: "hold", checked: it.remind });
      rem.addEventListener("change", () => { it.remind = rem.checked; });
      return h("div", { class: "tpe-row" }, title, time, pile,
        h("label", { class: "quick sm", for: rem.id, title: "On: straight onto your list. Off: the helpers work on it." }, rem, "Just remind me"),
        h("button", { class: "btn x", type: "button", "aria-label": "Remove " + (it.title || "this task"), text: "✕",
          onclick: () => { d.items.splice(i, 1); renderTemplates(); } }));
    });
    const allRemind = d.items.length && d.items.every(it => it.remind);
    return h("div", { class: "tpl-item editing" },
      h("label", { class: "opt", for: "tpe-name" }, "Template name", nameIn),
      h("div", { class: "tpe-head", "aria-hidden": "true" }, h("span", { text: "Task" }), h("span", { text: "Time" }), h("span", { text: "Pile" }), h("span", { text: "" }), h("span", { text: "" })),
      ...(rows.length ? rows : [h("p", { class: "wrote", text: "No tasks yet. Add one below." })]),
      h("div", { class: "btns" },
        h("button", { class: "btn", type: "button", text: "+ Add a task", onclick: () => {
          d.items.push({ title: "", text: "", time: "", area: "home", pile: "me", remind: true, key: uid() }); renderTemplates();
          document.getElementById("tpe-t-" + d.items[d.items.length - 1].key)?.focus(); } }),
        d.items.length ? h("button", { class: "btn", type: "button", text: allRemind ? "Let the helpers do all" : "Just remind me for all",
          onclick: () => { d.items.forEach(it => { it.remind = !allRemind; }); renderTemplates(); } }) : null),
      h("div", { class: "btns" },
        h("button", { class: "btn primary", type: "button", text: "Save template", onclick: () => {
          const items = d.items.map(({ key, ...it }) => ({ ...it, title: String(it.title || "").trim().slice(0, 120), text: String(it.text || it.title || "").trim().slice(0, 400) }))
            .filter(it => it.title);
          if (!items.length) { toast("Add at least one task, or delete the template."); return; }
          const nm = String(d.name || "").trim().slice(0, 40) || tp.name;
          saveTemplates(templates.map(x => x.id === tp.id ? { ...x, name: nm, items, edited: Date.now() } : x));
          tplEdit = null; tplDraft = null; renderTemplates(); toast("Saved \"" + nm + "\".");
        } }),
        h("button", { class: "btn", type: "button", text: "Cancel", onclick: () => { tplEdit = null; tplDraft = null; renderTemplates(); } })));
  }
  function renderTemplates() {
    const btn = $("tplBtn"), panel = $("tplPanel");
    btn.hidden = !col || demo;
    btn.setAttribute("aria-expanded", String(tplOpen));
    panel.hidden = !tplOpen || btn.hidden;
    if (panel.hidden) return;
    const today = ymd(new Date()), tomorrow = dayPlus(today, 1);
    const rows = templates.map(tp => tplEdit === tp.id && tplDraft ? tplEditor(tp) : h("div", { class: "tpl-item" },
      h("span", { class: "nm", text: tp.name }),
      h("span", { class: "what", text: plural(tp.items.length, "task") + ": " + tp.items.map(i => i.title + (i.time ? " " + i.time : "") + (remindOf(i) ? "" : " (helpers)")).join(", ") }),
      h("span", { class: "btns" },
        h("button", { class: "btn primary", type: "button", text: "Add for today", onclick: () => addTemplate(tp, today) }),
        h("button", { class: "btn", type: "button", text: "Add for tomorrow", onclick: () => addTemplate(tp, tomorrow) }),
        h("button", { class: "btn", type: "button", text: "Edit", onclick: () => startTplEdit(tp) }),
        h("button", { class: "btn warn" + (tplArmed === tp.id ? " armed" : ""), type: "button", text: tplArmed === tp.id ? "Delete it?" : "Delete",
          onclick: () => { if (tplArmed !== tp.id) { tplArmed = tp.id; renderTemplates(); return; } tplArmed = null; saveTemplates(templates.filter(x => x.id !== tp.id)); toast("Template deleted."); } }))));
    const name = h("input", { id: "tplName", type: "text", maxlength: "40", placeholder: "Name, like \"Work day\"", "aria-label": "Template name" });
    const items = todaysItems();
    const remindAll = h("input", { id: "tplRemind", type: "checkbox", checked: true });
    panel.replaceChildren(...kidsOf(
      h("h3", { text: "Day templates" }),
      ...(rows.length ? rows : [h("p", { class: "wrote", text: "No templates yet. Save today's list below, then add it again on any day in one tap." })]),
      h("div", { class: "tpl-save" }, name,
        h("label", { class: "quick sm", for: "tplRemind", title: "On: the tasks go straight onto your list. Off: the helpers work on them. You can change each task later with Edit." }, remindAll, "Just remind me"),
        h("button", { class: "btn", type: "button", disabled: !items.length, title: items.length ? items.map(i => i.title).join(", ") : "Nothing on today to save",
          text: "Save today's " + plural(items.length, "task") + " as a template",
          onclick: () => {
            const nm = name.value.trim().slice(0, 40) || "My day";
            const its = items.map(it => ({ ...it, remind: remindAll.checked }));
            saveTemplates([...templates.filter(x => x.name.toLowerCase() !== nm.toLowerCase()), { id: uid(), name: nm, items: its, created: Date.now() }].slice(-20));
            toast("Saved \"" + nm + "\" with " + plural(items.length, "task") + ".");
          } }))));
  }
  $("tplBtn").addEventListener("click", () => { tplOpen = !tplOpen; tplArmed = null; renderTemplates(); });

