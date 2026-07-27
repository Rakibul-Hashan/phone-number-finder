const DEFAULT_SETTINGS = {
  repeated: true,
  sequences: true,
  pairs: true,
  preferred: "",
  avoided: "",
  intervalSeconds: 5,
  shuffleCount: 20,
  fallbackPageReload: false
};

const ids = [
  "repeated",
  "sequences",
  "pairs",
  "preferred",
  "avoided",
  "intervalSeconds",
  "shuffleCount",
  "fallbackPageReload"
];

const elements = Object.fromEntries(
  ids.map((id) => [id, document.getElementById(id)])
);

const scanButton = document.getElementById("scanButton");
const autoButton = document.getElementById("autoButton");
const resetButton = document.getElementById("resetButton");
const statusPill = document.getElementById("statusPill");
const messageElement = document.getElementById("message");
const resultsSection = document.getElementById("resultsSection");
const resultsList = document.getElementById("results");
const resultCount = document.getElementById("resultCount");
const clearResultsButton = document.getElementById("clearResultsButton");

function readForm() {
  return {
    repeated: elements.repeated.checked,
    sequences: elements.sequences.checked,
    pairs: elements.pairs.checked,
    preferred: elements.preferred.value.trim(),
    avoided: elements.avoided.value.trim(),
    intervalSeconds: Math.min(
      60,
      Math.max(3, Number(elements.intervalSeconds.value || 5))
    ),
    shuffleCount: Math.min(
      1000,
      Math.max(1, Number(elements.shuffleCount.value || 20))
    ),
    fallbackPageReload: elements.fallbackPageReload.checked
  };
}

function populateForm(settings) {
  for (const id of ids) {
    const input = elements[id];
    if (input.type === "checkbox") {
      input.checked = Boolean(settings[id]);
    } else {
      input.value = settings[id] ?? "";
    }
  }
}

async function saveSettings() {
  const settings = readForm();
  await chrome.storage.sync.set({ settings });
  return settings;
}

function isAirtelUrl(url = "") {
  try {
    const hostname = new URL(url).hostname;
    return hostname === "bd.airtel.com" || hostname === "www.bd.airtel.com";
  } catch {
    return false;
  }
}

async function getActiveAirtelTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !isAirtelUrl(tab.url)) {
    throw new Error("Open www.bd.airtel.com and go to the number-selection step.");
  }
  return tab;
}

async function sendToAirtelTab(message) {
  const tab = await getActiveAirtelTab();
  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    throw new Error("Reload the Airtel tab once, then try again.");
  }
}

function setMessage(message, tone = "default") {
  messageElement.textContent = message;
  messageElement.style.color =
    tone === "error" ? "#9f1239" : tone === "success" ? "#15803d" : "";
}

function setActiveState(state = {}) {
  const active = Boolean(state.active);
  const completed = Number(state.completedShuffles || 0);
  const target = Number(state.targetShuffles || 0);
  if (!active && target > 0 && completed >= target) {
    statusPill.textContent = "Complete";
    statusPill.dataset.state = "found";
  } else if (active) {
    statusPill.textContent = target ? `${completed}/${target}` : "Running";
    statusPill.dataset.state = "active";
  } else {
    statusPill.textContent = "Ready";
    statusPill.dataset.state = "ready";
  }
  autoButton.classList.toggle("stop", active);
  autoButton.innerHTML = active
    ? '<span aria-hidden="true">■</span> Stop shuffling'
    : '<span aria-hidden="true">↻</span> Start automatic shuffling';
  autoButton.dataset.active = String(active);
}

function formatPhone(number) {
  return number.length === 11
    ? `${number.slice(0, 5)}-${number.slice(5, 8)}-${number.slice(8)}`
    : number;
}

function renderResults(results = [], total = results.length) {
  const matches = results.filter((result) => result.isMatch);
  resultsList.replaceChildren();
  resultsSection.hidden = matches.length === 0;
  resultCount.textContent = String(matches.length);

  matches.forEach((result, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.className = "result";
    button.type = "button";
    button.title = "Try to show this number on the current Airtel list";
    button.innerHTML = `
      <span class="result-rank">${index + 1}</span>
      <span>
        <span class="result-number"></span>
        <span class="result-reason"></span>
      </span>
      <span class="result-score">${result.score} pts</span>
    `;
    button.querySelector(".result-number").textContent = formatPhone(result.number);
    const seenShuffles = result.seenShuffles || [];
    const shuffleLabel = seenShuffles.length > 1
      ? `Shuffles ${seenShuffles.join(", ")} · Seen ${result.timesSeen}×`
      : result.firstSeenShuffle
        ? `Shuffle ${result.firstSeenShuffle}`
        : "";
    button.querySelector(".result-reason").textContent =
      [shuffleLabel, ...(result.reasons || [])].filter(Boolean).join(" · ") ||
      "Memorable pattern";
    button.addEventListener("click", async () => {
      try {
        const response = await sendToAirtelTab({
          type: "AMNF_SCROLL_TO_NUMBER",
          number: result.number
        });
        if (!response?.ok) {
          setMessage(
            "This saved number came from an earlier shuffle and is no longer visible.",
            "default"
          );
        }
      } catch (error) {
        setMessage(error.message, "error");
      }
    });
    item.appendChild(button);
    resultsList.appendChild(item);
  });

  if (total > 0 && matches.length === 0) {
    setMessage(`Scanned ${total} visible number${total === 1 ? "" : "s"}; no match yet.`);
  }
}

async function restoreState() {
  const [{ settings }, { searchState }] = await Promise.all([
    chrome.storage.sync.get("settings"),
    chrome.storage.local.get("searchState")
  ]);
  populateForm({ ...DEFAULT_SETTINGS, ...(settings || {}) });
  const state = searchState || {};
  setActiveState(state);
  setMessage(state.lastMessage || "Open Airtel’s number-selection page to begin.");
  const displayedResults = state.savedMatches?.length
    ? state.savedMatches
    : state.lastResults || [];
  renderResults(displayedResults, displayedResults.length);
}

for (const input of Object.values(elements)) {
  input.addEventListener("change", saveSettings);
  if (input.type === "text" || input.type === "number") {
    input.addEventListener("input", () => {
      clearTimeout(input.saveTimer);
      input.saveTimer = setTimeout(saveSettings, 250);
    });
  }
}

resetButton.addEventListener("click", async () => {
  populateForm(DEFAULT_SETTINGS);
  await saveSettings();
  setMessage("Pattern settings reset.");
});

clearResultsButton.addEventListener("click", async () => {
  const { searchState = {} } = await chrome.storage.local.get("searchState");
  if (searchState.active) {
    setMessage("Stop automatic shuffling before clearing saved results.", "error");
    return;
  }
  await chrome.storage.local.set({
    searchState: {
      ...searchState,
      savedMatches: [],
      lastResults: [],
      lastScannedTotal: 0,
      completedShuffles: 0,
      targetShuffles: 0,
      lastMessage: "Saved results cleared."
    }
  });
});

scanButton.addEventListener("click", async () => {
  scanButton.disabled = true;
  setMessage("Scanning visible Airtel numbers…");
  try {
    await saveSettings();
    const result = await sendToAirtelTab({ type: "AMNF_SCAN" });
    renderResults(result.results, result.total);
    const matchCount = result.matches || 0;
    setMessage(
      matchCount
        ? `Found ${matchCount} matching number${matchCount === 1 ? "" : "s"} and highlighted them on the page.`
        : `Scanned ${result.total} visible number${result.total === 1 ? "" : "s"}; no match found.`,
      matchCount ? "success" : "default"
    );
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    scanButton.disabled = false;
  }
});

autoButton.addEventListener("click", async () => {
  autoButton.disabled = true;
  try {
    if (autoButton.dataset.active === "true") {
      await sendToAirtelTab({ type: "AMNF_STOP_AUTO" });
      setActiveState({});
      setMessage("Automatic shuffling stopped.");
    } else {
      const settings = await saveSettings();
      const hasRule =
        settings.repeated ||
        settings.sequences ||
        settings.pairs ||
        settings.preferred;
      if (!hasRule) {
        throw new Error("Choose at least one pattern rule first.");
      }
      await sendToAirtelTab({ type: "AMNF_START_AUTO" });
      setActiveState({
        active: true,
        completedShuffles: 0,
        targetShuffles: settings.shuffleCount
      });
      setMessage(
        `Running ${settings.shuffleCount} shuffles. You can close this popup, but keep the Airtel tab open.`
      );
    }
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    autoButton.disabled = false;
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.searchState) return;
  const state = changes.searchState.newValue || {};
  setActiveState(state);
  setMessage(state.lastMessage || "Ready");
  const displayedResults = state.savedMatches?.length
    ? state.savedMatches
    : state.lastResults || [];
  renderResults(displayedResults, displayedResults.length);
});

restoreState();
