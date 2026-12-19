# Changelog

## v1.2 - 2026-12-19

### Added
- `DynamicsCompressorNode` limiter between gain and output to reduce clipping at high boost levels
- Cross-origin media fallback (native volume up to 100% + mute) with popup notice instead of silencing non-CORS streams
- Autoplay resume handling (`ctx.resume()` + one-shot `pointerdown`/`keydown` listener) with popup notice
- `allFrames: true` injection and guarded `MutationObserver` for iframes and dynamic `<audio>`/`<video>` players
- Theme-adaptive toolbar icons (`icon-light-*` / `icon-dark-*` at 16, 48, 128px) synced via `prefers-color-scheme` and restored on startup
- `Home` (10%) and `End` (600%) keyboard shortcuts on the volume slider

### Fixed
- Mute state now persists across popup reopen and page navigation
- Removed duplicate `setVolume` from `popup/popup.js`; all injection runs through `background.js`
- Slider keyboard handler now ignores non-navigation keys
- Expanded restricted-page detection; restricted tabs now hide controls and show a centered message
- Aligned slider track and percentage readout horizontally on a shared grid row

### Changed
- Switched per-tab storage to `chrome.storage.session` (resets on browser restart)
- Removed redundant `activeTab` permission from `manifest.json`
- Rebuilt popup UI as a compact 304px dark monochrome layout with system fonts, native custom-property slider, `tabular-nums` readout, and reduced-motion support
- Migrated extension scripts to `async/await` and bumped version to `1.2`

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
