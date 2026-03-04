// popup.js — Tab Volume Booster Popup Controller

document.addEventListener("DOMContentLoaded", () => {
  // --- DOM References ---
  const slider = document.getElementById("volumeSlider");
  const volumeValue = document.getElementById("volumeValue");
  const volumeStatus = document.getElementById("volumeStatus");
  const sliderFill = document.getElementById("sliderFill");
  const muteBtn = document.getElementById("muteBtn");
  const muteIcon = document.getElementById("muteIcon");
  const mutedIcon = document.getElementById("mutedIcon");
  const resetBtn = document.getElementById("resetBtn");
  const boostBtn = document.getElementById("boostBtn");
  const tabTitle = document.getElementById("tabTitle");
  const footerYear = document.getElementById("footerYear");

  // --- State ---
  let currentTabId = null;
  let isMuted = false;
  let volumeBeforeMute = 100;

  // --- Dynamic Footer Year ---
  footerYear.textContent = new Date().getFullYear();

  // --- Init: Query Active Tab ---
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs || tabs.length === 0) {
      tabTitle.textContent = "No active tab";
      return;
    }

    const tab = tabs[0];
    currentTabId = tab.id;
    tabTitle.textContent = tab.title || "Untitled";
    tabTitle.title = tab.title || "";

    // Restore saved volume
    const key = `volume_${currentTabId}`;
    chrome.storage.local.get([key], (result) => {
      if (chrome.runtime.lastError) {
        console.warn("[Volume Booster] Storage read error:", chrome.runtime.lastError.message);
        return;
      }

      const savedVolume = Number(result[key]) || 100;
      slider.value = savedVolume;
      updateUI(savedVolume);
    });
  });

  // --- Slider Input ---
  slider.addEventListener("input", () => {
    const volume = Number(slider.value);

    // Un-mute if user moves slider
    if (isMuted) {
      isMuted = false;
      updateMuteUI();
    }

    updateUI(volume);
    saveAndApplyVolume(volume);
  });

  // --- Keyboard support for slider ---
  slider.addEventListener("keydown", (e) => {
    let volume = Number(slider.value);
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      volume = Math.min(600, volume + 10);
      e.preventDefault();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      volume = Math.max(10, volume - 10);
      e.preventDefault();
    }
    slider.value = volume;
    if (isMuted) {
      isMuted = false;
      updateMuteUI();
    }
    updateUI(volume);
    saveAndApplyVolume(volume);
  });

  // --- Mute Button ---
  muteBtn.addEventListener("click", () => {
    if (isMuted) {
      // Unmute: restore previous volume
      isMuted = false;
      slider.value = volumeBeforeMute;
      updateUI(volumeBeforeMute);
      saveAndApplyVolume(volumeBeforeMute);
    } else {
      // Mute: save current volume and set to 0
      volumeBeforeMute = Number(slider.value);
      isMuted = true;
      updateUI(0);
      applyVolume(0);
    }
    updateMuteUI();
  });

  // --- Reset Button ---
  resetBtn.addEventListener("click", () => {
    isMuted = false;
    updateMuteUI();
    slider.value = 100;
    updateUI(100);
    saveAndApplyVolume(100);
  });

  // --- Max Boost Button ---
  boostBtn.addEventListener("click", () => {
    isMuted = false;
    updateMuteUI();
    slider.value = 600;
    updateUI(600);
    saveAndApplyVolume(600);
  });

  // =========================
  //   Helper Functions
  // =========================

  function updateUI(volume) {
    // Volume number
    volumeValue.textContent = isMuted ? "0" : volume;

    // Determine tier
    const tier = getTier(volume);

    // Volume number gradient class
    volumeValue.className = "volume-number" + (isMuted ? " muted" : tier ? ` ${tier}` : "");

    // Status badge
    if (isMuted) {
      volumeStatus.textContent = "Muted";
      volumeStatus.className = "volume-status muted-status";
    } else if (volume <= 100) {
      volumeStatus.textContent = volume < 50 ? "Low" : "Normal";
      volumeStatus.className = "volume-status normal";
    } else if (volume <= 300) {
      volumeStatus.textContent = "Boosted";
      volumeStatus.className = "volume-status boosted";
    } else {
      volumeStatus.textContent = "Extreme";
      volumeStatus.className = "volume-status extreme";
    }

    // Slider fill
    const min = Number(slider.min);
    const max = Number(slider.max);
    const displayVol = isMuted ? min : volume;
    const pct = ((displayVol - min) / (max - min)) * 100;
    sliderFill.style.width = pct + "%";
    sliderFill.className = "slider-fill" + (tier ? ` ${tier}` : "");

    // Slider thumb class
    slider.className = tier || "";
  }

  function getTier(volume) {
    if (volume > 300) return "extreme";
    if (volume > 100) return "boosted";
    return "";
  }

  function updateMuteUI() {
    muteIcon.classList.toggle("hidden", isMuted);
    mutedIcon.classList.toggle("hidden", !isMuted);
    muteBtn.classList.toggle("active", isMuted);
  }

  function saveAndApplyVolume(volume) {
    if (currentTabId === null) return;

    const key = `volume_${currentTabId}`;
    const numVolume = Number(volume);

    // Save to storage (always as a number)
    chrome.storage.local.set({ [key]: numVolume }, () => {
      if (chrome.runtime.lastError) {
        console.warn("[Volume Booster] Storage write error:", chrome.runtime.lastError.message);
      }
    });

    applyVolume(numVolume);
  }

  function applyVolume(volume) {
    if (currentTabId === null) return;

    try {
      chrome.scripting.executeScript(
        {
          target: { tabId: currentTabId },
          func: setVolume,
          args: [Number(volume)],
        },
        () => {
          if (chrome.runtime.lastError) {
            const msg = chrome.runtime.lastError.message || "";
            // Don't warn for restricted tabs
            if (!msg.toLowerCase().includes("cannot access") && !msg.toLowerCase().includes("chrome://")) {
              console.warn("[Volume Booster] Injection error:", msg);
            }
          }
        }
      );
    } catch (err) {
      console.warn("[Volume Booster] executeScript failed:", err.message);
    }
  }
});

// --- Injected into the content page ---
function setVolume(volume) {
  try {
    const ctx = window.__vb_audioCtx || new (window.AudioContext || window.webkitAudioContext)();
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
          // Element may already have a source from another context
          console.warn("[Volume Booster] Could not connect element:", e.message);
        }
      }
    });
  } catch (e) {
    console.warn("[Volume Booster] setVolume error:", e.message);
  }
}
