// background.js — Tab Volume Booster Service Worker

const DEFAULT_VOLUME = 100;
const MIN_VOLUME = 10;
const MAX_VOLUME = 600;

function normalizeVolume(volume) {
  const n = Number(volume);
  if (!Number.isFinite(n)) return DEFAULT_VOLUME;
  return Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, Math.round(n)));
}

function getStorageKey(tabId) {
  return `tab_${tabId}`;
}

// --- Theme-adaptive toolbar icon ---
async function applyThemeIcon(isDark) {
  const variant = isDark ? "light" : "dark";
  try {
    await chrome.action.setIcon({
      path: {
        16: `icons/icon-${variant}-16.png`,
        48: `icons/icon-${variant}-48.png`,
        128: `icons/icon-${variant}-128.png`,
      },
    });
  } catch (err) {
    console.warn("[Volume Booster] Failed to set theme icon:", err.message);
  }
}

async function restoreThemeIcon() {
  try {
    const result = await chrome.storage.local.get(["iconTheme"]);
    const isDark = result.iconTheme !== "light";
    await applyThemeIcon(isDark);
  } catch (err) {
    console.warn("[Volume Booster] Failed to restore theme icon:", err.message);
  }
}

// --- Installation & startup ---
chrome.runtime.onInstalled.addListener(async () => {
  console.log("Tab Volume Booster v1.2 Installed");
  await restoreThemeIcon();
});

chrome.runtime.onStartup.addListener(async () => {
  await restoreThemeIcon();
});

// --- Re-apply volume/mute on navigation (page load complete) ---
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete") return;
  if (tab?.url && isRestrictedUrl(tab.url)) return;

  try {
    const key = getStorageKey(tabId);
    const result = await chrome.storage.session.get([key]);
    const state = result[key];

    if (
      state &&
      (state.muted ||
        (Number(state.volume) && Number(state.volume) !== DEFAULT_VOLUME))
    ) {
      await applyVolumeToTab(
        tabId,
        normalizeVolume(state.volume),
        Boolean(state.muted),
      );
    }
  } catch (err) {
    if (!isRestrictedTabError(err)) {
      console.warn(
        `[Volume Booster] Could not re-apply state to tab ${tabId}:`,
        err.message,
      );
    }
  }
});

// --- Clean up session storage when a tab is closed ---
chrome.tabs.onRemoved.addListener(async (tabId) => {
  try {
    await chrome.storage.session.remove(getStorageKey(tabId));
  } catch (err) {
    console.warn(
      `[Volume Booster] Failed to clean storage for tab ${tabId}:`,
      err.message,
    );
  }
});

// --- Shared volume injection helper (single source of truth) ---
async function applyVolumeToTab(tabId, volume, muted) {
  const safeVolume = normalizeVolume(volume);
  const safeMuted = Boolean(muted);

  if (!Number.isInteger(tabId) || tabId < 0) {
    return { ok: false, error: "Invalid tab ID." };
  }

  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab?.url && isRestrictedUrl(tab.url)) {
      return { ok: false, restricted: true };
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: setVolumeInPage,
      args: [safeVolume, safeMuted],
    });

    let corsSkipped = 0;
    let suspended = false;
    for (const frameResult of results || []) {
      const data = frameResult?.result;
      if (data) {
        corsSkipped += Number(data.corsSkipped) || 0;
        if (data.suspended) suspended = true;
      }
    }

    return { ok: true, corsSkipped, suspended };
  } catch (err) {
    if (isRestrictedTabError(err)) {
      return { ok: false, restricted: true };
    }
    console.warn(
      `[Volume Booster] Script injection failed for tab ${tabId}:`,
      err.message,
    );
    return { ok: false, error: err.message || "Script injection failed." };
  }
}

// --- Self-contained function injected into each frame ---
function setVolumeInPage(volume, muted) {
  const safeVolume = Math.min(600, Math.max(10, Number(volume) || 100));
  const safeMuted = Boolean(muted);

  window.__vb_state = { volume: safeVolume, muted: safeMuted };

  function isCrossOriginWithoutCors(el) {
    const src = el.currentSrc || el.getAttribute("src") || el.src || "";
    if (!src || src.startsWith("blob:") || src.startsWith("data:")) {
      return false;
    }
    if (el.crossOrigin) {
      return false;
    }
    try {
      const resolved = new URL(src, window.location.href);
      if (resolved.protocol === "blob:" || resolved.protocol === "data:") {
        return false;
      }
      return resolved.origin !== window.location.origin;
    } catch {
      return false;
    }
  }

  function processElement(el, ctx, gain, targetVolume, targetMuted) {
    if (el.__vb_source) return false;

    if (isCrossOriginWithoutCors(el)) {
      // Avoid silencing cross-origin media lacking CORS via createMediaElementSource
      el.muted = targetMuted;
      el.volume = targetMuted ? 0 : Math.min(1, targetVolume / 100);
      return true;
    }

    try {
      const source = ctx.createMediaElementSource(el);
      source.connect(gain);
      el.__vb_source = source;
    } catch {
      // Element may already belong to another AudioContext or be unsupported
    }
    return false;
  }

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return { corsSkipped: 0, suspended: false };
    }

    const ctx = window.__vb_audioCtx || new AudioCtx();
    const gain = window.__vb_gainNode || ctx.createGain();
    let compressor = window.__vb_compressor;

    if (!compressor) {
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -2;
      compressor.knee.value = 6;
      compressor.ratio.value = 20;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.1;
      window.__vb_compressor = compressor;
    }

    window.__vb_audioCtx = ctx;
    window.__vb_gainNode = gain;

    if (!window.__vb_graphConnected) {
      gain.connect(compressor);
      compressor.connect(ctx.destination);
      window.__vb_graphConnected = true;
    }

    gain.gain.value = safeMuted ? 0 : safeVolume / 100;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    if (!window.__vb_resumeBound && ctx.state === "suspended") {
      const resumeOnce = () => {
        if (window.__vb_audioCtx && window.__vb_audioCtx.state === "suspended") {
          window.__vb_audioCtx.resume().catch(() => {});
        }
        document.removeEventListener("pointerdown", resumeOnce, true);
        document.removeEventListener("keydown", resumeOnce, true);
        window.__vb_resumeBound = false;
      };
      document.addEventListener("pointerdown", resumeOnce, true);
      document.addEventListener("keydown", resumeOnce, true);
      window.__vb_resumeBound = true;
    }

    let corsSkipped = 0;
    const mediaElements = document.querySelectorAll("audio, video");
    mediaElements.forEach((el) => {
      if (processElement(el, ctx, gain, safeVolume, safeMuted)) {
        corsSkipped += 1;
      }
    });

    if (!window.__vb_observer && document.documentElement) {
      const observer = new MutationObserver((mutations) => {
        const state = window.__vb_state;
        const activeCtx = window.__vb_audioCtx;
        const activeGain = window.__vb_gainNode;
        if (!state || !activeCtx || !activeGain) return;

        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.matches && node.matches("audio, video")) {
              processElement(node, activeCtx, activeGain, state.volume, state.muted);
            }
            if (node.querySelectorAll) {
              node.querySelectorAll("audio, video").forEach((child) => {
                processElement(
                  child,
                  activeCtx,
                  activeGain,
                  state.volume,
                  state.muted,
                );
              });
            }
          }
        }
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
      window.__vb_observer = observer;
    }

    return { corsSkipped, suspended: ctx.state === "suspended" };
  } catch (e) {
    console.warn("[Volume Booster] setVolume error:", e.message);
    return { corsSkipped: 0, suspended: false };
  }
}

// --- Utility: detect restricted URLs and injection errors ---
function isRestrictedUrl(url) {
  const lower = String(url).toLowerCase();
  return (
    lower.startsWith("chrome://") ||
    lower.startsWith("edge://") ||
    lower.startsWith("about:") ||
    lower.startsWith("devtools://") ||
    lower.startsWith("chrome-extension://") ||
    lower.startsWith("https://chromewebstore.google.com/") ||
    lower.startsWith("https://chrome.google.com/webstore") ||
    lower.startsWith("https://microsoftedge.microsoft.com/addons")
  );
}

function isRestrictedTabError(err) {
  const msg = (err?.message || "").toLowerCase();
  return (
    msg.includes("cannot access") ||
    msg.includes("chrome://") ||
    msg.includes("edge://") ||
    msg.includes("chrome-extension://") ||
    msg.includes("chrome web store") ||
    msg.includes("extensions gallery cannot be scripted") ||
    msg.includes("about:") ||
    msg.includes("devtools://") ||
    msg.includes("no tab with id")
  );
}

// --- Shared message API for popup ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request?.action === "applyVolume") {
    (async () => {
      try {
        const res = await applyVolumeToTab(
          Number(request.tabId),
          request.volume,
          request.muted,
        );
        sendResponse(res);
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || "Unexpected error." });
      }
    })();
    return true;
  }

  if (request?.action === "setThemeIcon") {
    (async () => {
      try {
        const isDark = Boolean(request.isDark);
        await chrome.storage.local.set({
          iconTheme: isDark ? "dark" : "light",
        });
        await applyThemeIcon(isDark);
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || "Failed to update icon." });
      }
    })();
    return true;
  }
});
