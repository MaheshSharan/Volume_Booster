// content.js — runs in every frame at document_start. Reads this tab's
// { v: volume %, m: muted } from session storage (written by the popup) and
// routes the frame's <audio>/<video> through one GainNode.
// A tab at 100% and unmuted is never touched: no AudioContext, no observer.

(async () => {
  let tabId;
  try {
    tabId = await chrome.runtime.sendMessage("tabId");
  } catch {
    return; // extension was reloaded underneath this page
  }
  if (tabId == null) return;

  const key = `vb:${tabId}`;
  const seen = new WeakSet();
  let want = { v: 100, m: false };
  let ctx, gain, limiter, limited = false, timer = 0;

  const level = () => (want.m ? 0 : want.v / 100);

  // createMediaElementSource outputs silence for cross-origin media loaded
  // without CORS, so wrapping those would silence them. Leave them alone.
  const tainted = (el) => {
    if (el.srcObject || el.crossOrigin !== null) return false;
    const url = new URL(el.currentSrc);
    return url.protocol !== "data:" && url.origin !== location.origin;
  };

  function init() {
    ctx = new AudioContext();
    gain = ctx.createGain();
    // Limiter: keeps 600% from hard-clipping. Only in the path while boosting,
    // because a compressor adds makeup gain that would colour normal playback.
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.1;
    limiter.connect(ctx.destination);
    gain.connect(ctx.destination);

    // Autoplay policy: a context made without user activation starts suspended
    // and anything routed through it is silent. So we only wrap media once the
    // context is running, and resume it on the page's first gesture.
    ctx.onstatechange = apply;
    for (const type of ["pointerdown", "keydown"]) {
      addEventListener(type, () => ctx.resume(), { capture: true, passive: true });
    }

    // Pick up media added later (SPA navigation, new players).
    // setTimeout, not rAF: rAF doesn't fire in background tabs, which is where
    // music tabs live. ponytail: full rescan per burst, filter addedNodes if hot.
    new MutationObserver(() => {
      timer ||= setTimeout(() => {
        timer = 0;
        apply();
      }, 100);
    }).observe(document, { childList: true, subtree: true });
  }

  function wrap(el) {
    if (seen.has(el)) return;
    if (!el.currentSrc && !el.srcObject) {
      // Not loaded yet. Same function reference, so repeat calls don't stack.
      el.addEventListener("loadstart", apply, { once: true });
      return;
    }
    seen.add(el);
    if (tainted(el)) {
      console.info("[Volume Booster] can't boost cross-origin media without CORS:", el.currentSrc);
      return;
    }
    try {
      ctx.createMediaElementSource(el).connect(gain);
    } catch (e) {
      console.warn("[Volume Booster]", e.message); // e.g. the page already owns this element's audio graph
    }
  }

  function apply() {
    const g = level();
    if (!ctx) {
      if (g === 1) return;
      init();
    }
    if (ctx.state !== "running") return; // onstatechange re-runs us
    gain.gain.setTargetAtTime(g, ctx.currentTime, 0.015); // ramp, no zipper noise
    if (g > 1 !== limited) {
      limited = g > 1;
      gain.disconnect();
      gain.connect(limited ? limiter : ctx.destination);
    }
    document.querySelectorAll("audio, video").forEach(wrap);
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "session" || !(key in changes)) return;
    want = { v: 100, m: false, ...changes[key].newValue };
    apply();
  });

  const stored = (await chrome.storage.session.get(key))[key];
  if (stored) {
    want = { ...want, ...stored };
    apply();
  }
})();
