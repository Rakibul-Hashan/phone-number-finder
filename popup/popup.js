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

const exportUtils = globalThis.SimFinderExportUtils;
const EMPTY_LISTS = exportUtils.createEmptyLists();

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
const operatorNameElement = document.getElementById("operatorName");
const emptyResultsElement = document.getElementById("emptyResults");
const exportScope = document.getElementById("exportScope");
const exportTextButton = document.getElementById("exportTextButton");
const exportCsvButton = document.getElementById("exportCsvButton");
let activeOperator = null;
let savedLists = EMPTY_LISTS;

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

function getOperatorFromUrl(url = "") {
  try {
    const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    if (hostname === "bd.airtel.com") {
      return { id: "airtel", name: "Airtel Bangladesh", shortName: "Airtel" };
    }
    if (hostname === "grameenphone.com") {
      return { id: "gp", name: "Grameenphone", shortName: "GP" };
    }
    if (
      hostname === "banglalink.net" ||
      hostname.endsWith(".banglalink.net")
    ) {
      return { id: "banglalink", name: "Banglalink", shortName: "Banglalink" };
    }
    if (hostname === "robi.com.bd" || hostname.endsWith(".robi.com.bd")) {
      return { id: "robi", name: "Robi", shortName: "Robi" };
    }
    return null;
  } catch {
    return null;
  }
}

async function getActiveSupportedTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const operator = getOperatorFromUrl(tab?.url);
  if (!tab?.id || !operator) {
    throw new Error(
      "Open Airtel, GP, Banglalink, or Robi and go to the SIM number-selection step."
    );
  }
  return { tab, operator };
}

async function sendToOperatorTab(message) {
  const { tab, operator } = await getActiveSupportedTab();
  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    throw new Error(`Reload the ${operator.shortName} tab once, then try again.`);
  }
}

function setMessage(message, tone = "default") {
  messageElement.textContent = message;
  messageElement.style.color =
    tone === "error" ? "#9f1239" : tone === "success" ? "#15803d" : "";
}

function setActiveState(state = {}) {
  const belongsToCurrentOperator =
    !state.activeOperator ||
    !activeOperator ||
    state.activeOperator === activeOperator.id;
  const active = Boolean(
    state.active && belongsToCurrentOperator
  );
  const completed = belongsToCurrentOperator
    ? Number(state.completedShuffles || 0)
    : 0;
  const target = belongsToCurrentOperator
    ? Number(state.targetShuffles || 0)
    : 0;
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

function getResultsForView() {
  return exportUtils.getScopedResults(
    savedLists,
    activeOperator ? "current" : "all",
    activeOperator?.id || ""
  );
}

function renderResults(results = []) {
  const matches = results.filter(
    (result) =>
      result.isMatch &&
      (!activeOperator ||
        !result.operatorId ||
        result.operatorId === activeOperator.id)
  );
  resultsList.replaceChildren();
  resultsSection.hidden = false;
  emptyResultsElement.hidden = matches.length > 0;
  resultCount.textContent = String(matches.length);

  matches.forEach((result, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.className = "result";
    button.type = "button";
    button.title = "Try to show this number on the current operator list";
    button.innerHTML = `
      <span class="result-rank">${index + 1}</span>
      <span>
        <span class="result-number"></span>
        <span class="result-reason"></span>
      </span>
      <span class="result-score">${result.score} pts</span>
    `;
    button.querySelector(".result-number").textContent =
      exportUtils.formatPhone(result.number);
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
        const response = await sendToOperatorTab({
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

}

function downloadExport(format) {
  const scope = exportScope.value;
  if (scope === "current" && !activeOperator) {
    throw new Error("Open a supported operator page or choose All operators.");
  }
  const results = exportUtils.getScopedResults(
    savedLists,
    scope,
    activeOperator?.id || ""
  );
  if (!results.length) {
    throw new Error(
      scope === "current"
        ? `No saved ${activeOperator.shortName} numbers to export.`
        : "There are no saved numbers to export yet."
    );
  }

  const isCsv = format === "csv";
  const content = isCsv
    ? `\uFEFF${exportUtils.toCsv(results)}`
    : exportUtils.toText(results);
  const blob = new Blob([content], {
    type: isCsv ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = exportUtils.exportFilename(
    scope,
    activeOperator?.id || "",
    format
  );
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setMessage(
    `Exported ${results.length} saved number${results.length === 1 ? "" : "s"} as ${format.toUpperCase()}.`,
    "success"
  );
}

async function restoreState() {
  const [{ settings }, { searchState, savedLists: storedLists }] = await Promise.all([
    chrome.storage.sync.get("settings"),
    chrome.storage.local.get(["searchState", "savedLists"])
  ]);
  try {
    const { operator } = await getActiveSupportedTab();
    activeOperator = operator;
    operatorNameElement.textContent = operator.name;
  } catch {
    activeOperator = null;
    operatorNameElement.textContent = "Airtel · GP · Banglalink · Robi";
  }
  savedLists = exportUtils.normalizeLists(storedLists);
  populateForm({ ...DEFAULT_SETTINGS, ...(settings || {}) });
  const state = searchState || {};
  const stateMatchesCurrentOperator =
    !state.activeOperator ||
    !activeOperator ||
    state.activeOperator === activeOperator.id;
  setActiveState(state);
  setMessage(
    stateMatchesCurrentOperator
      ? state.lastMessage ||
          "Open a supported operator’s number-selection page to begin."
      : `Ready for ${activeOperator.name}.`
  );
  renderResults(getResultsForView());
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
  if (!activeOperator) {
    setMessage("Open the operator whose saved list you want to clear.", "error");
    return;
  }
  const { searchState = {}, savedLists: storedLists } =
    await chrome.storage.local.get(["searchState", "savedLists"]);
  if (searchState.active) {
    setMessage("Stop automatic shuffling before clearing saved results.", "error");
    return;
  }
  const nextLists = exportUtils.normalizeLists(storedLists);
  nextLists[activeOperator.id] = [];
  const clearsActiveSearch = searchState.activeOperator === activeOperator.id;
  await chrome.storage.local.set({
    savedLists: nextLists,
    searchState: {
      ...searchState,
      savedMatches: clearsActiveSearch ? [] : searchState.savedMatches || [],
      lastResults: clearsActiveSearch ? [] : searchState.lastResults || [],
      lastScannedTotal: clearsActiveSearch ? 0 : searchState.lastScannedTotal || 0,
      completedShuffles: clearsActiveSearch
        ? 0
        : searchState.completedShuffles || 0,
      targetShuffles: clearsActiveSearch ? 0 : searchState.targetShuffles || 0,
      lastMessage: `${activeOperator.shortName} saved list cleared.`
    }
  });
  setMessage(`${activeOperator.shortName} saved list cleared.`);
});

scanButton.addEventListener("click", async () => {
  scanButton.disabled = true;
  setMessage("Scanning visible SIM numbers…");
  try {
    await saveSettings();
    const result = await sendToOperatorTab({ type: "AMNF_SCAN" });
    const stored = await chrome.storage.local.get("savedLists");
    savedLists = exportUtils.normalizeLists(stored.savedLists);
    renderResults(getResultsForView());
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
      await sendToOperatorTab({ type: "AMNF_STOP_AUTO" });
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
      const { operator } = await getActiveSupportedTab();
      activeOperator = operator;
      operatorNameElement.textContent = operator.name;
      await sendToOperatorTab({ type: "AMNF_START_AUTO" });
      setActiveState({
        active: true,
        completedShuffles: 0,
        targetShuffles: settings.shuffleCount
      });
      setMessage(
        `Running ${settings.shuffleCount} shuffles. You can close this popup, but keep the ${operator.shortName} tab open.`
      );
    }
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    autoButton.disabled = false;
  }
});

exportTextButton.addEventListener("click", () => {
  try {
    downloadExport("txt");
  } catch (error) {
    setMessage(error.message, "error");
  }
});

exportCsvButton.addEventListener("click", () => {
  try {
    downloadExport("csv");
  } catch (error) {
    setMessage(error.message, "error");
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.savedLists) {
    savedLists = exportUtils.normalizeLists(changes.savedLists.newValue);
    renderResults(getResultsForView());
  }
  if (changes.searchState) {
    const state = changes.searchState.newValue || {};
    setActiveState(state);
    setMessage(state.lastMessage || "Ready");
  }
});

restoreState();
