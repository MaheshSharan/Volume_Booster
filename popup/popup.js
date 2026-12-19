// popup.js — Tab Volume Booster Popup Controller

const MIN_VOL = 10;
const MAX_VOL = 600;
const STEP_VOL = 10;
const DEFAULT_STATE = { volume: 100, muted: false };

const RESTRICTED_PREFIXES = [
  "chrome://",
  "edge://",
  "chrome-extension://",
  "chrome-search://",
  "devtools://",
  "about:",
  "view-source:",
];

function isRestrictedUrl(url) {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (RESTRICTED_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return true;
  }
  return (
    lower.startsWith("https://chromewebstore.google.com") ||
    lower.startsWith("https://chrome.google.com/webstore")
  );
}

function clampVolume(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_STATE.volume;
  return Math.min(MAX_VOL, Math.max(MIN_VOL, num));
}

function storageKey(tabId) {
  return `tab_${tabId}`;
}

async function sendThemeIcon(isDark) {
  try {
    await chrome.runtime.sendMessage({
      action: "setThemeIcon",
      isDark: Boolean(isDark),
    });
  } catch {
    // Ignore if background service worker isn't ready
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const sliderRow = document.getElementById("sliderRow");
  const controlsRow = document.getElementById("controlsRow");
  const slider = document.getElementById("volumeSlider");
  const volumeValue = document.getElementById("volumeValue");
  const volumeStatus = document.getElementById("volumeStatus");
  const statusText = document.getElementById("statusText");
  const muteBtn = document.getElementById("muteBtn");
  const muteIcon = document.getElementById("muteIcon");
  const mutedIcon = document.getElementById("mutedIcon");
  const muteLabel = document.getElementById("muteLabel");
  const resetBtn = document.getElementById("resetBtn");
  const boostBtn = document.getElementById("boostBtn");
  const tabTitle = document.getElementById("tabTitle");
  const notice = document.getElementById("notice");

  // Sync theme-adaptive toolbar icon with browser color scheme
  const colorSchemeMq = window.matchMedia("(prefers-color-scheme: dark)");
  void sendThemeIcon(colorSchemeMq.matches);
  colorSchemeMq.addEventListener("change", (e) => {
    void sendThemeIcon(e.matches);
  });

  let currentTabId = null;
  let currentVolume = DEFAULT_STATE.volume;
  let isMuted = DEFAULT_STATE.muted;
  let isRestricted = false;
  let lastSentKey = null;

  function syncSliderProps(value) {
    slider.style.setProperty("--attr-min", String(MIN_VOL));
    slider.style.setProperty("--attr-max", String(MAX_VOL));
    slider.style.setProperty("--control-value", String(value));
  }

  function setControlsDisabled(disabled) {
    slider.disabled = disabled;
    muteBtn.disabled = disabled;
    resetBtn.disabled = disabled;
    boostBtn.disabled = disabled;
  }

  function showNotice(text, centered = false) {
    notice.classList.toggle("centered", centered);
    if (!text) {
      notice.textContent = "";
      notice.classList.add("hidden");
      return;
    }
    notice.textContent = text;
    notice.classList.remove("hidden");
  }

  function setRestrictedState(message) {
    isRestricted = true;
    setControlsDisabled(true);
    sliderRow.classList.add("hidden");
    controlsRow.classList.add("hidden");
    volumeStatus.className = "status-pill restricted";
    statusText.textContent = "Restricted";
    showNotice(message || "Audio controls aren't available on this page.", true);
  }

  function updateMuteUI() {
    muteIcon.classList.toggle("hidden", isMuted);
    mutedIcon.classList.toggle("hidden", !isMuted);
    muteBtn.classList.toggle("active", isMuted);
    muteBtn.setAttribute("aria-pressed", String(isMuted));
    muteLabel.textContent = isMuted ? "Muted" : "Mute";
  }

  function updateUI() {
    if (isRestricted) return;

    slider.value = String(currentVolume);
    syncSliderProps(currentVolume);
    slider.classList.toggle("dimmed", isMuted);
    slider.setAttribute(
      "aria-valuetext",
      isMuted ? "Muted" : `${currentVolume} percent`
    );

    volumeValue.textContent = isMuted ? "0" : String(currentVolume);
    volumeValue.classList.toggle("dimmed", isMuted);

    if (isMuted) {
      volumeStatus.className = "status-pill muted";
      statusText.textContent = "Muted";
    } else if (currentVolume === MAX_VOL) {
      volumeStatus.className = "status-pill high";
      statusText.textContent = "Max";
    } else if (currentVolume > 300) {
      volumeStatus.className = "status-pill high";
      statusText.textContent = "High";
    } else if (currentVolume > 100) {
      volumeStatus.className = "status-pill boosted";
      statusText.textContent = "Boosted";
    } else if (currentVolume < 50) {
      volumeStatus.className = "status-pill";
      statusText.textContent = "Low";
    } else {
      volumeStatus.className = "status-pill";
      statusText.textContent = "Normal";
    }

    updateMuteUI();
  }

  async function saveAndApply(volume, muted) {
    if (currentTabId === null || isRestricted) return;

    const nextVolume = clampVolume(volume);
    const nextMuted = Boolean(muted);
    const dedupeKey = `${nextVolume}:${nextMuted}`;
    if (dedupeKey === lastSentKey) return;
    lastSentKey = dedupeKey;

    try {
      await chrome.storage.session.set({
        [storageKey(currentTabId)]: { volume: nextVolume, muted: nextMuted },
      });
    } catch (err) {
      console.warn("[Volume Booster] Storage write error:", err?.message || err);
    }

    try {
      const res = await chrome.runtime.sendMessage({
        action: "applyVolume",
        tabId: currentTabId,
        volume: nextVolume,
        muted: nextMuted,
      });

      if (!res) {
        showNotice("Unable to reach extension background.");
        return;
      }

      if (res.restricted) {
        setRestrictedState("Audio controls aren't available on this page.");
        return;
      }

      if (!res.ok) {
        showNotice(res.error || "Could not apply volume on this tab.");
        return;
      }

      if (res.corsSkipped > 0) {
        const noun = res.corsSkipped === 1 ? "element" : "elements";
        showNotice(`${res.corsSkipped} cross-origin media ${noun} limited to native volume.`);
      } else if (res.suspended) {
        showNotice("Audio context suspended — click the page to resume.");
      } else {
        showNotice("");
      }
    } catch (err) {
      console.warn("[Volume Booster] sendMessage error:", err?.message || err);
      showNotice("Could not apply volume on this tab.");
    }
  }

  // --- Slider Input ---
  slider.addEventListener("input", () => {
    currentVolume = clampVolume(slider.value);
    if (isMuted) {
      isMuted = false;
    }
    updateUI();
    void saveAndApply(currentVolume, isMuted);
  });

  // --- Slider Keyboard Support ---
  slider.addEventListener("keydown", (e) => {
    let nextVolume = currentVolume;

    switch (e.key) {
      case "ArrowRight":
      case "ArrowUp":
        nextVolume = clampVolume(currentVolume + STEP_VOL);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        nextVolume = clampVolume(currentVolume - STEP_VOL);
        break;
      case "Home":
        nextVolume = MIN_VOL;
        break;
      case "End":
        nextVolume = MAX_VOL;
        break;
      default:
        return;
    }

    e.preventDefault();
    currentVolume = nextVolume;
    if (isMuted) {
      isMuted = false;
    }
    updateUI();
    void saveAndApply(currentVolume, isMuted);
  });

  // --- Mute Toggle ---
  muteBtn.addEventListener("click", () => {
    isMuted = !isMuted;
    updateUI();
    void saveAndApply(currentVolume, isMuted);
  });

  // --- Reset (100%) ---
  resetBtn.addEventListener("click", () => {
    currentVolume = 100;
    isMuted = false;
    updateUI();
    void saveAndApply(currentVolume, isMuted);
  });

  // --- Max Boost (600%) ---
  boostBtn.addEventListener("click", () => {
    currentVolume = MAX_VOL;
    isMuted = false;
    updateUI();
    void saveAndApply(currentVolume, isMuted);
  });

  // --- Initialize ---
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || tab.id == null) {
      tabTitle.textContent = "No active tab";
      setRestrictedState("Open a tab with audio or video to adjust volume.");
      return;
    }

    currentTabId = tab.id;
    const title = tab.title || "Untitled";
    tabTitle.textContent = title;
    tabTitle.title = title;

    if (isRestrictedUrl(tab.url)) {
      setRestrictedState("Audio controls aren't available on browser pages.");
      return;
    }

    const key = storageKey(currentTabId);
    const result = await chrome.storage.session.get([key]);
    const saved = result?.[key];

    if (saved && typeof saved === "object") {
      currentVolume = clampVolume(saved.volume);
      isMuted = Boolean(saved.muted);
    } else {
      currentVolume = DEFAULT_STATE.volume;
      isMuted = DEFAULT_STATE.muted;
    }

    lastSentKey = `${currentVolume}:${isMuted}`;
    updateUI();
  } catch (err) {
    console.warn("[Volume Booster] Init error:", err?.message || err);
    tabTitle.textContent = "Unavailable";
    setRestrictedState("Could not read tab state.");
  }
});
