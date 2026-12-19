# Tab Volume Booster

A Manifest V3 Chrome extension that boosts the audio of the current browser tab from 10% to 600%.

## Features

- **10%–600% volume control** with a `DynamicsCompressorNode` limiter between the gain stage and output to reduce clipping at high boost levels.
- **Per-tab session persistence**: volume and mute state are stored in `chrome.storage.session` (`tab_${tabId}`) and re-applied automatically after page navigations (`tabs.onUpdated`). Entries are cleaned up when tabs close and **reset when the browser restarts**.
- **Persisted mute toggle**: muting keeps the slider at its previous level (dimmed, readout shows `0%`) and survives popup close/reopen and page navigation. Unmuting or adjusting volume restores output.
- **Quick presets**: Reset to `100%` or jump to Max boost (`600%`).
- **Keyboard support**: adjust the focused slider with `ArrowRight`/`ArrowUp` (+10%), `ArrowLeft`/`ArrowDown` (−10%), `Home` (10%), and `End` (600%). Other keys are ignored.
- **Iframes & dynamic players**: injects into all frames (`allFrames: true`) and uses a guarded `MutationObserver` to handle dynamically added `<audio>` and `<video>` elements.
- **Restricted-page handling**: hides controls and displays a centered message on `chrome://`, `edge://`, `about:`, `devtools://`, `chrome-extension://`, Chrome Web Store, and Edge Add-ons pages.
- **Theme-adaptive toolbar icon**: switches between light (`#fafafa`) and dark (`#18181b`) speaker icons based on the browser's color scheme (persisted in `chrome.storage.local` and synced when the popup opens or the scheme changes).

## Notes & Limitations

- **Session-only storage**: Per-tab volume and mute settings last only for the current browser session (`chrome.storage.session`) and are cleared when the browser restarts.
- **Cross-origin media**: Audio or video loaded from another origin without CORS headers cannot be routed through Web Audio without silencing it. The extension skips Web Audio routing for those elements, applies native volume control (capped at 100%) and mute instead, and displays a notice in the popup.
- **Autoplay policy**: If a page's `AudioContext` is suspended, the extension attempts `ctx.resume()` and attaches a one-shot `pointerdown`/`keydown` listener to resume on the next user interaction. The popup notes when audio is suspended.

## Permissions

- `tabs` — read active tab title/URL and re-apply or clean up state on navigation and tab close.
- `storage` — persist per-tab `{ volume, muted }` state in `chrome.storage.session` and toolbar icon theme preference in `chrome.storage.local`.
- `scripting` — inject the volume control function into pages and frames.
- `<all_urls>` host permission — required for background injection across sites and iframes on navigation (redundant `activeTab` permission was removed in v1.2).

## Installation

1. Download or clone this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the project folder.

## Usage

1. Pin the extension and click the **Volume Booster** icon in the toolbar.
2. Adjust volume with the slider, keyboard arrows (`Home`/`End`), **Mute**, **Reset**, or **Max**.
3. Settings remain active for that tab until the tab closes or the browser restarts.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
