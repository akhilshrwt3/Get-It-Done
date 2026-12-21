  /* ---------- Events ---------- */
  const input = $("chatInput");
  function grow() { input.style.height = "auto"; input.style.height = Math.min(220, input.scrollHeight) + "px"; }
  input.addEventListener("input", grow);
  input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("composer").requestSubmit(); } });
  $("composer").addEventListener("submit", e => {
    e.preventDefault();
    const v = input.value; if (!v.trim()) { input.focus(); return; }
    input.value = ""; grow(); addFromText(v); input.focus();
  });
  // Get it Done also adds whatever is still typed in the box first.
  $("go").addEventListener("click", () => {
    if (!running && input.value.trim()) { addFromText(input.value); input.value = ""; grow(); }
    getItDone();
  });

