const DEFAULT_STATE = {
  active: false,
  activeOperator: "",
  attempts: 0,
  completedShuffles: 0,
  targetShuffles: 0,
  savedMatches: [],
  lastMessage: "Ready",
  lastResults: []
};

const OPERATOR_IDS = ["airtel", "gp", "banglalink", "robi"];

chrome.runtime.onInstalled.addListener(async () => {
  const { searchState, savedLists } = await chrome.storage.local.get([
    "searchState",
    "savedLists"
  ]);
  const normalizedLists = Object.fromEntries(
    OPERATOR_IDS.map((operatorId) => [
      operatorId,
      Array.isArray(savedLists?.[operatorId]) ? savedLists[operatorId] : []
    ])
  );

  // Preserve saved matches from v1.3.0 when updating to persistent lists.
  if (
    searchState?.activeOperator &&
    Array.isArray(searchState.savedMatches) &&
    searchState.savedMatches.length &&
    normalizedLists[searchState.activeOperator]?.length === 0
  ) {
    normalizedLists[searchState.activeOperator] = searchState.savedMatches;
  }
  await chrome.storage.local.set({
    searchState: searchState || DEFAULT_STATE,
    savedLists: normalizedLists
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "AMNF_MATCH_FOUND") {
    chrome.action.setBadgeText({ text: "✓" });
    chrome.action.setBadgeBackgroundColor({ color: "#15803d" });
    chrome.action.setTitle({
      title: `Magic number found: ${message.number || "Open the SIM page"}`
    });
    sendResponse({ ok: true });
    return;
  }

  if (message?.type === "AMNF_SEARCH_STARTED") {
    chrome.action.setBadgeText({ text: "…" });
    chrome.action.setBadgeBackgroundColor({ color: "#7c3aed" });
    chrome.action.setTitle({ title: "SIM Magic Number Finder — searching" });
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
      title: `SIM Magic Number Finder — ${count} saved magic number${count === 1 ? "" : "s"}`
    });
    sendResponse({ ok: true });
    return;
  }

  if (message?.type === "AMNF_SEARCH_STOPPED") {
    chrome.action.setBadgeText({ text: "" });
    chrome.action.setTitle({ title: "SIM Magic Number Finder" });
    sendResponse({ ok: true });
  }
});
