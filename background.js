// background.js — Tab Volume Booster Service Worker

// --- Installation ---
chrome.runtime.onInstalled.addListener(() => {
  console.log("Tab Volume Booster v1.1 Installed");
});

// --- Re-apply volume on navigation (page load complete) ---
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete") return;

  try {
    const key = `volume_${tabId}`;
    const result = await chrome.storage.local.get([key]);
    const savedVolume = Number(result[key]);

    // Only re-inject if a non-default volume was saved
    if (savedVolume && savedVolume !== 100) {
      await applyVolumeToTab(tabId, savedVolume);
    }
  } catch (err) {
    // Silently ignore restricted tabs (chrome://, edge://, web store, etc.)
    if (!isRestrictedTabError(err)) {
      console.warn(
        `[Volume Booster] Could not re-apply volume to tab ${tabId}:`,
        err.message,
      );
    }
  }
});

// --- Clean up storage when a tab is closed ---
chrome.tabs.onRemoved.addListener((tabId) => {
  const key = `volume_${tabId}`;
  chrome.storage.local.remove(key, () => {
    if (chrome.runtime.lastError) {
      console.warn(
        `[Volume Booster] Failed to clean storage for tab ${tabId}:`,
        chrome.runtime.lastError.message,
      );
    }
  });
});

// --- Shared volume injection helper ---
async function applyVolumeToTab(tabId, volume) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: setVolume,
      args: [volume],
    });
  } catch (err) {
    if (!isRestrictedTabError(err)) {
      console.warn(
        `[Volume Booster] Script injection failed for tab ${tabId}:`,
        err.message,
      );
    }
  }
}

// --- The function injected into the content page ---
function setVolume(volume) {
  try {
    const ctx =
      window.__vb_audioCtx ||
      new (window.AudioContext || window.webkitAudioContext)();
    const gain = window.__vb_gainNode || ctx.createGain();

    window.__vb_audioCtx = ctx;
    window.__vb_gainNode = gain;

    gain.gain.value = volume / 100;

    const mediaElements = document.querySelectorAll("audio, video");
    mediaElements.forEach((el) => {
      if (!el.__vb_source) {
        try {
          const source = ctx.createMediaElementSource(el);
          source.connect(gain).connect(ctx.destination);
          el.__vb_source = source;
        } catch (e) {
          // Element may already have a source from a previous context
          console.warn(
            "[Volume Booster] Could not connect element:",
            e.message,
          );
        }
      }
    });
  } catch (e) {
    console.warn("[Volume Booster] setVolume error:", e.message);
  }
}

// --- Utility: detect restricted tab errors ---
function isRestrictedTabError(err) {
  const msg = (err.message || "").toLowerCase();
  return (
    msg.includes("cannot access") ||
    msg.includes("chrome://") ||
    msg.includes("chrome-extension://") ||
    msg.includes("chrome web store") ||
    msg.includes("no tab with id")
  );
}

// --- Expose applyVolumeToTab for popup messaging ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "applyVolume") {
    applyVolumeToTab(request.tabId, request.volume)
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true; // keep channel open for async response
  }
});
