# Volume Booster

A Chrome extension that amplifies the audio of the current tab from 10% up to 600%.

## Features

- Slider from 10% to 600%, with keyboard support (arrows, PageUp/PageDown, Home/End)
- Mute toggle that remembers your volume, plus Reset (100%) and Max (600%)
- Settings are per tab and survive reloads and navigation
- Picks up media added after the page loads, and media inside iframes
- A limiter keeps high boosts from hard-clipping
- Pages you never touch are never touched: no audio processing until you change the volume

## Install

1. Download or clone this repository.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select this folder.

Requires Chrome 102 or newer.

## Usage

Pin the extension, open the popup on a tab that is playing audio, and move the slider.

## How it works

The popup writes `{ v, m }` (volume, muted) to `chrome.storage.session` under `vb:<tabId>`.
`content.js` runs in every frame, reads that key, listens for changes, and routes the
frame's `<audio>` and `<video>` elements through a single Web Audio `GainNode`.
`background.js` only tells each content script its tab id and cleans up when a tab closes.

Settings live in session storage, so they last until the browser is closed. They are not
saved across browser restarts, because tab ids are not stable between sessions.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Per-tab settings in session storage |
| `activeTab` | Read the active tab's title and URL when you open the popup |
| Content script on all sites | Needed to adjust audio on any page; this is what Chrome's "read and change your data on all sites" prompt refers to. Nothing is read or sent anywhere. |

## Limitations

- **Cross-origin media without CORS** (some CDN-hosted `<video src>` and `<audio src>`) can't
  be boosted. The Web Audio API outputs silence for it, so the extension leaves it alone.
- **Click the page once** if a tab was opened and left alone. Chrome keeps a page's audio
  context suspended until the page has had a click or key press, and boosting starts then.
- Media created with `new Audio()` and never added to the page, or hidden inside shadow DOM,
  isn't found.
- Pages that route an element through their own Web Audio graph can't be boosted.
- Chrome's built-in pages and the Chrome Web Store block extensions entirely.

## Development

No build step and no dependencies. `node check.mjs` verifies the manifest's file references,
JavaScript syntax, and that the popup script only uses element ids that exist.

## License

MIT. See [LICENSE](LICENSE).
