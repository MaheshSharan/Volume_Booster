// popup.js — writes { v: volume %, m: muted } to chrome.storage.session under
// `vb:<tabId>`. content.js in the page listens to that key and does the audio work.

(async () => {
  const $ = (id) => document.getElementById(id);
  const slider = $("slider");

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  $("tab").textContent = tab?.title || "No active tab";
  $("tab").title = tab?.title || "";

  // Content scripts can't run on chrome://, the Web Store, etc. Leave controls disabled.
  if (!/^https?:/.test(tab?.url ?? "")) {
    $("note").hidden = false;
    return;
  }
  $("controls").disabled = false;

  const key = `vb:${tab.id}`;
  let state = { v: 100, m: false, ...(await chrome.storage.session.get(key))[key] };

  function render() {
    const { v, m } = state;
    const tier = m ? "muted" : v > 300 ? "hot" : v > 100 ? "boost" : "normal";
    $("card").dataset.tier = tier;
    $("status").textContent = { muted: "Muted", hot: "Extreme", boost: "Boosted", normal: v < 100 ? "Reduced" : "Normal" }[tier];
    $("readout").textContent = m ? 0 : v;
    slider.value = v;
    slider.setAttribute("aria-valuetext", m ? "Muted" : `${v}%`);
    slider.style.setProperty("--pct", `${((v - slider.min) / (slider.max - slider.min)) * 100}%`);
    $("mute").setAttribute("aria-pressed", m);
    $("muteLabel").textContent = m ? "Unmute" : "Mute";
  }

  function set(patch) {
    state = { ...state, ...patch };
    render();
    // Default state = no key, so closed-and-reset tabs leave nothing behind.
    (state.v === 100 && !state.m
      ? chrome.storage.session.remove(key)
      : chrome.storage.session.set({ [key]: state })
    ).catch(console.warn);
  }

  // Native range input already handles arrows/PageUp/PageDown/Home/End in 10% steps.
  slider.addEventListener("input", () => set({ v: Number(slider.value), m: false }));
  $("mute").addEventListener("click", () => set({ m: !state.m }));
  $("reset").addEventListener("click", () => set({ v: 100, m: false }));
  $("max").addEventListener("click", () => set({ v: 600, m: false }));

  render();
})();
