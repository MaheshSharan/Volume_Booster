// background.js — all state lives in chrome.storage.session under `vb:<tabId>`
// (in-memory, cleared on browser restart, so tab ids can never go stale).
// This worker only (1) lets content scripts read that storage and (2) tells
// them which tab they're in, since content scripts can't ask for it themselves.

const ready = chrome.storage.session.setAccessLevel({
  accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS",
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg !== "tabId") return;
  ready.then(
    () => reply(sender.tab?.id ?? null),
    () => reply(null),
  );
  return true; // async reply
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(`vb:${tabId}`).catch(() => {});
});
