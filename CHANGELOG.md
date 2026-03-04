# Changelog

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
