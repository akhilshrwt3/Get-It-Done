  /* ---------- Phone tabs ---------- */
  // On a phone the page is split into four tabs along the bottom: Today, All piles, Your OK and Done.
  // The tab is only a data-tab on .wrap; styles/phone.css hides the other sections on narrow screens, so wide screens
  // still show everything. Today and All piles are the same choice as the view buttons on wide screens.
  const PHONE = window.matchMedia("(max-width:700px)");
  function showTab(tab) {
    const wrap = document.querySelector(".wrap"), changed = wrap.dataset.tab !== tab;
    wrap.dataset.tab = tab;
    for (const b of document.querySelectorAll("#tabbar button")) {
      if (b.dataset.tab === tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    }
    if (changed && PHONE.matches) window.scrollTo(0, 0);
  }
  function tabBadge(tab, n) {
    const el = document.querySelector('#tabbar button[data-tab="' + tab + '"] .tn');
    el.hidden = !n; el.textContent = n ? String(n) : "";
  }
  function showHistory() {
    showTab("done");
    document.querySelector(".history")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("tabbar").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const tab = b.dataset.tab;
    if (tab === document.querySelector(".wrap").dataset.tab) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (tab === "today" || tab === "piles") setView(tab); else showTab(tab);
  });
  showTab(view);
