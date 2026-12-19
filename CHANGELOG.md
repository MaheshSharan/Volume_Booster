# Changelog

## v2.0.0 - 2026-12-19

### Fixed

- Mute is now saved with the tab, so reopening the popup shows the real state and navigation no longer un-mutes
- Audio context is resumed on the page's first click or key press, and media is only wrapped once it is running, so a suspended context can't silence a page
- Cross-origin media served without CORS is left alone instead of being silenced
- Media added after load (SPA navigation, new players) and media in iframes is now picked up
- Settings are no longer keyed to stale tab ids: they live in session storage and clear on browser restart
- Keyboard handling no longer saves and re-applies on every key press

### Added

- Limiter on boosted audio so 600% no longer hard-clips
- Smooth gain ramps instead of abrupt jumps
- Disabled state with a note on pages extensions can't run on
- Minimum Chrome version (102) declared in the manifest
- `check.mjs` smoke check

### Changed

- Rebuilt around one content script that reads per-tab state from `chrome.storage.session`; the popup and background no longer inject code, and the duplicated `setVolume` and unused message handler are gone
- Permissions reduced to `activeTab` and `storage` (dropped `tabs`, `scripting` and `<all_urls>` host permissions)
- Popup redesigned in a neutral dark (shadcn zinc) style with a system font; the remote Google Fonts request is gone, so the extension makes no network requests
- Popup animation limited to press feedback, with reduced-motion support

### Removed

- Footer, background glows and pulsing badge

## v1.1 - 2026-03-04

### Added

- Volume now persists across page navigations via tabs.onUpdated listener in background service worker
- Mute toggle button with volume restore
- Reset to 100% button
- Max boost button (600%)
- Color-coded volume tiers: Normal, Boosted, Extreme, Muted
- Slider fill track with dynamic color based on volume level
- Dynamic footer year using Date API
- Keyboard arrow key support for slider adjustment
- Proper error handling for all Chrome API calls
- Restricted tab detection (chrome://, edge://, Chrome Web Store)
- Storage cleanup on tab close via tabs.onRemoved listener
- host_permissions for background script injection
- Accessibility focus outlines on interactive elements
- Inter font for improved typography

### Fixed

- Volume values are now stored and handled as numbers instead of strings
- Icons are now unique files per resolution (16px, 48px, 128px)
- setVolume uses namespaced window properties to avoid conflicts

### Changed

- Volume range extended from 400% to 600%
- Complete UI overhaul with dark glassmorphic design
- Background service worker rewritten with error handling and tab lifecycle management
- Popup controller rewritten with modular helper functions
- Version bumped to 1.1

## v1.0 - 2024

### Added

- Initial release
- Basic volume slider (10% to 400%)
- Per-tab volume persistence via chrome.storage.local
- Dark theme popup UI
- Active tab title display
