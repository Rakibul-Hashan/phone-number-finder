const DEFAULT_STATE = {
  active: false,
  attempts: 0,
  completedShuffles: 0,
  targetShuffles: 0,
  savedMatches: [],
  lastMessage: "Ready",
  lastResults: []
};

chrome.runtime.onInstalled.addListener(async () => {
  const { searchState } = await chrome.storage.local.get("searchState");
  if (!searchState) {
    await chrome.storage.local.set({ searchState: DEFAULT_STATE });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "AMNF_MATCH_FOUND") {
    chrome.action.setBadgeText({ text: "✓" });
    chrome.action.setBadgeBackgroundColor({ color: "#15803d" });
    chrome.action.setTitle({
      title: `Magic number found: ${message.number || "Open Airtel page"}`
    });
    sendResponse({ ok: true });
    return;
  }

  if (message?.type === "AMNF_SEARCH_STARTED") {
    chrome.action.setBadgeText({ text: "…" });
    chrome.action.setBadgeBackgroundColor({ color: "#7c3aed" });
    chrome.action.setTitle({ title: "Airtel Magic Number Finder — searching" });
    sendResponse({ ok: true });
    return;
  }

  if (message?.type === "AMNF_BATCH_COMPLETE") {
    const count = Math.max(0, Number(message.count || 0));
    chrome.action.setBadgeText({ text: count > 99 ? "99+" : String(count) });
    chrome.action.setBadgeBackgroundColor({
      color: count > 0 ? "#15803d" : "#706a79"
    });
    chrome.action.setTitle({
      title: `Airtel Magic Number Finder — ${count} saved magic number${count === 1 ? "" : "s"}`
    });
    sendResponse({ ok: true });
    return;
  }

  if (message?.type === "AMNF_SEARCH_STOPPED") {
    chrome.action.setBadgeText({ text: "" });
    chrome.action.setTitle({ title: "Airtel Magic Number Finder" });
    sendResponse({ ok: true });
  }
});
