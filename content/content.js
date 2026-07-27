(function initializeSimFinder() {
  const engine = globalThis.AirtelPatternEngine;
  const searchUtils = globalThis.AirtelSearchUtils;
  if (!engine || !searchUtils) return;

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

  const PHONE_REGEX =
    /(?:\+?880[\s-]?)?0?1[3-9](?:[\s-]?\d){8}\b/g;

  let autoTimer = null;
  let scanInProgress = false;
  let cycleInProgress = false;

  const OPERATORS = {
    airtel: {
      id: "airtel",
      name: "Airtel Bangladesh",
      shortName: "Airtel"
    },
    gp: {
      id: "gp",
      name: "Grameenphone",
      shortName: "GP"
    },
    banglalink: {
      id: "banglalink",
      name: "Banglalink",
      shortName: "Banglalink"
    },
    robi: {
      id: "robi",
      name: "Robi",
      shortName: "Robi"
    }
  };

  function getOperator() {
    return OPERATORS[searchUtils.detectOperatorId(location.hostname)] || null;
  }

  function normalizeSavedLists(lists = {}) {
    return Object.fromEntries(
      Object.keys(OPERATORS).map((operatorId) => [
        operatorId,
        Array.isArray(lists?.[operatorId]) ? lists[operatorId] : []
      ])
    );
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      Number(style.opacity) !== 0 &&
      rect.width > 0 &&
      rect.height > 0
    );
  }

  function extractPhoneNumbers(text = "") {
    const asciiText = engine.toAsciiDigits(text);
    const matches = asciiText.match(PHONE_REGEX) || [];
    return matches
      .map(engine.normalizePhone)
      .filter((number) => /^01[3-9]\d{8}$/.test(number));
  }

  function getSmallestNumberElements() {
    const selector = [
      "button",
      "[role='button']",
      "[role='radio']",
      "[role='option']",
      "label",
      "li",
      "article",
      "p",
      "span",
      "div"
    ].join(",");
    const matches = [];
    const elements = document.querySelectorAll(selector);

    for (const element of elements) {
      if (!isVisible(element)) continue;
      const ownNumbers = extractPhoneNumbers(element.innerText);
      if (!ownNumbers.length) continue;

      const childHasSameNumber = [...element.children].some((child) => {
        const childNumbers = extractPhoneNumbers(child.innerText);
        return ownNumbers.some((number) => childNumbers.includes(number));
      });

      if (!childHasSameNumber) {
        matches.push({ element, numbers: ownNumbers });
      }
    }
    return matches;
  }

  function chooseHighlightTarget(element) {
    let target = element;
    for (let depth = 0; depth < 4 && target.parentElement; depth += 1) {
      const parent = target.parentElement;
      const rect = parent.getBoundingClientRect();
      const text = parent.innerText || "";
      const isReasonableCard =
        rect.width <= 620 &&
        rect.height <= 260 &&
        text.length <= 400 &&
        !["BODY", "MAIN", "FORM"].includes(parent.tagName);
      if (!isReasonableCard) break;
      target = parent;
      if (
        target.matches(
          "button, label, li, article, [role='button'], [role='radio'], [role='option']"
        )
      ) {
        break;
      }
    }
    return target;
  }

  function clearHighlights() {
    document.querySelectorAll(".amnf-number-match").forEach((element) => {
      element.classList.remove("amnf-number-match", "amnf-number-best");
      element.removeAttribute("data-amnf-number");
      element.querySelectorAll(":scope > .amnf-badge").forEach((badge) => badge.remove());
    });
  }

  function applyHighlights(results, elementMap) {
    clearHighlights();
    const matches = results.filter((result) => result.isMatch);
    matches.forEach((result, index) => {
      const rawElement = elementMap.get(result.number);
      if (!rawElement) return;
      const target = chooseHighlightTarget(rawElement);
      target.classList.add("amnf-number-match");
      if (index === 0) target.classList.add("amnf-number-best");
      target.dataset.amnfNumber = result.number;

      const badge = document.createElement("span");
      badge.className = "amnf-badge";
      badge.textContent = `${index === 0 ? "★ Best" : "Magic"} · ${result.score}`;
      target.appendChild(badge);
    });
  }

  async function getSettings() {
    const stored = await chrome.storage.sync.get("settings");
    return { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
  }

  function getVisibleNumbers() {
    const numbers = [];
    for (const candidate of getSmallestNumberElements()) {
      numbers.push(...candidate.numbers);
    }
    return [...new Set(numbers)];
  }

  async function scanPage(options = {}) {
    if (scanInProgress) return { results: [], total: 0, matches: 0 };
    scanInProgress = true;
    try {
      const settings = options.settings || (await getSettings());
      const candidates = getSmallestNumberElements();
      const elementMap = new Map();

      for (const candidate of candidates) {
        for (const number of candidate.numbers) {
          if (!elementMap.has(number)) elementMap.set(number, candidate.element);
        }
      }

      const operator = getOperator();
      const results = engine
        .rankNumbers([...elementMap.keys()], settings)
        .map((result) => ({
          ...result,
          operatorId: operator?.id || "",
          operatorName: operator?.name || ""
        }));
      applyHighlights(results, elementMap);

      const payload = {
        results: results.slice(0, 30),
        total: results.length,
        matches: results.filter((result) => result.isMatch).length,
        scannedAt: Date.now()
      };

      if (options.persist !== false) {
        const {
          searchState = {},
          savedLists: storedLists
        } = await chrome.storage.local.get(["searchState", "savedLists"]);
        const savedLists = normalizeSavedLists(storedLists);
        const operatorId = operator?.id || "";
        const magicMatches = results.filter((result) => result.isMatch);
        if (operatorId) {
          savedLists[operatorId] = searchUtils.mergeSavedMatches(
            savedLists[operatorId],
            magicMatches,
            0
          );
        }
        await chrome.storage.local.set({
          savedLists,
          searchState: {
            ...searchState,
            lastResults: payload.results,
            lastScannedTotal: payload.total,
            lastScannedAt: payload.scannedAt,
            activeOperator: operatorId || searchState.activeOperator || "",
            savedMatches: operatorId
              ? savedLists[operatorId]
              : searchState.savedMatches || [],
            lastMessage: magicMatches.length
              ? `Saved ${magicMatches.length} matching number${magicMatches.length === 1 ? "" : "s"} from the visible list.`
              : `Scanned ${payload.total} visible number${payload.total === 1 ? "" : "s"}; no match found.`
          }
        });
      }
      return payload;
    } finally {
      scanInProgress = false;
    }
  }

  function showToast(title, message, tone = "default") {
    document.getElementById("amnf-toast")?.remove();
    const toast = document.createElement("div");
    toast.id = "amnf-toast";
    toast.dataset.tone = tone;
    toast.setAttribute("role", "status");
    toast.innerHTML = `<strong></strong><span></span>`;
    toast.querySelector("strong").textContent = title;
    toast.querySelector("span").textContent = message;
    document.documentElement.appendChild(toast);
    setTimeout(() => toast.remove(), 9000);
  }

  function hasBlockingPageMessage() {
    const text = (document.body?.innerText || "").toLowerCase();
    return [
      "captcha",
      "too many requests",
      "try again later",
      "rate limit",
      "unusual traffic"
    ].some((phrase) => text.includes(phrase));
  }

  function findExactSpinButton(root = document) {
    const buttons = [
      ...root.querySelectorAll(
        "button, [role='button'], input[type='button'], input[type='submit']"
      )
    ];

    return buttons.find((button) => {
      if (!isVisible(button) || button.disabled) return false;
      const svg = button.querySelector("svg[viewBox='0 0 32 32']");
      if (!svg) return false;
      return [...svg.querySelectorAll("path[d]")].some((path) =>
        searchUtils.isSpinPathData(path.getAttribute("d"))
      );
    });
  }

  function findTextReloadButton(operatorId, root = document) {
    const controls = [
      ...root.querySelectorAll(
        "button, [role='button'], a, input[type='button'], input[type='submit']"
      )
    ];
    return controls.find((control) => {
      if (!isVisible(control) || control.disabled) return false;
      const text =
        control.innerText ||
        control.value ||
        control.getAttribute("aria-label") ||
        control.title ||
        "";
      return searchUtils.isReloadControlLabel(text, operatorId);
    });
  }

  function findAirtelReloadButton() {
    const exactSpinButton = findExactSpinButton();
    if (exactSpinButton) return exactSpinButton;
    return findTextReloadButton("airtel");
  }

  function findGpReloadButton() {
    const textNodes = [
      ...document.querySelectorAll("p, span, button, [role='button'], div")
    ];
    const label = textNodes.find((element) => {
      if (!isVisible(element)) return false;
      const ownText = (element.innerText || element.textContent || "")
        .trim()
        .toLowerCase();
      if (ownText !== "get new numbers") return false;
      return ![...element.children].some(
        (child) =>
          (child.innerText || child.textContent || "").trim().toLowerCase() ===
          "get new numbers"
      );
    });
    if (!label) return null;

    let candidate = label;
    for (let depth = 0; depth < 4 && candidate; depth += 1) {
      const hasRotateArtwork =
        candidate.matches(".rotate-button") ||
        Boolean(candidate.querySelector(".rotate-button, svg[viewBox='0 0 20 23']"));
      const clickable =
        candidate.matches("button, [role='button']") ||
        getComputedStyle(candidate).cursor === "pointer";
      if (hasRotateArtwork && clickable && isVisible(candidate)) return candidate;
      candidate = candidate.parentElement;
    }
    return label.parentElement;
  }

  function findBanglalinkReloadButton() {
    const controls = [
      ...document.querySelectorAll(
        "button, [role='button'], a, input[type='button'], input[type='submit']"
      )
    ].filter((control) => isVisible(control) && !control.disabled);
    const exactLoadMore = controls.find((control) => {
      const text = searchUtils.normalizeControlText(
        control.innerText ||
          control.value ||
          control.getAttribute("aria-label") ||
          control.title ||
          ""
      );
      return text === "load more number" || text === "load more numbers";
    });
    return exactLoadMore || findTextReloadButton("banglalink");
  }

  function findSmallestTextElement(expectedTexts) {
    const normalizedExpected = expectedTexts.map((text) =>
      searchUtils.normalizeControlText(text)
    );
    return [...document.querySelectorAll("h1, h2, h3, h4, p, span, div")].find(
      (element) => {
        if (!isVisible(element)) return false;
        const ownText = searchUtils.normalizeControlText(
          element.innerText || element.textContent || ""
        );
        if (!normalizedExpected.includes(ownText)) return false;
        return ![...element.children].some((child) =>
          normalizedExpected.includes(
            searchUtils.normalizeControlText(
              child.innerText || child.textContent || ""
            )
          )
        );
      }
    );
  }

  function findRobiReloadButton() {
    const exactSpinButton = findExactSpinButton();
    if (exactSpinButton) return exactSpinButton;

    const sectionLabel = findSmallestTextElement([
      "Or, pick one from these",
      "Or, pick one from these:",
      "অথবা, এগুলো থেকে একটি বেছে নিন"
    ]);
    if (!sectionLabel) return null;

    let section = sectionLabel.parentElement;
    for (let depth = 0; depth < 6 && section; depth += 1) {
      const phoneCount = extractPhoneNumbers(section.innerText || "").length;
      const iconButtons = [
        ...section.querySelectorAll("button, [role='button']")
      ].filter(
        (button) =>
          isVisible(button) &&
          !button.disabled &&
          Boolean(button.querySelector("svg"))
      );
      if (phoneCount >= 2 && iconButtons.length) break;
      section = section.parentElement;
    }
    if (!section || section === document.body) return null;

    const labelRect = sectionLabel.getBoundingClientRect();
    const candidates = [
      ...section.querySelectorAll("button, [role='button']")
    ].filter(
      (button) =>
        isVisible(button) &&
        !button.disabled &&
        Boolean(button.querySelector("svg")) &&
        !extractPhoneNumbers(button.innerText || "").length
    );

    return (
      candidates
        .map((button) => {
          const rect = button.getBoundingClientRect();
          const horizontalDistance = Math.abs(
            rect.left + rect.width / 2 - (labelRect.left + labelRect.width)
          );
          const verticalDistance = Math.abs(
            rect.top + rect.height / 2 - (labelRect.top + labelRect.height / 2)
          );
          const text = searchUtils.normalizeControlText(
            button.innerText ||
              button.getAttribute("aria-label") ||
              button.title ||
              ""
          );
          const iconOnly = text.length === 0;
          const score =
            (iconOnly ? 80 : 0) +
            (rect.left >= labelRect.left ? 30 : 0) -
            horizontalDistance -
            verticalDistance * 4;
          return { button, score };
        })
        .sort((a, b) => b.score - a.score)[0]?.button || null
    );
  }

  function findReloadButton() {
    switch (getOperator()?.id) {
      case "airtel":
        return findAirtelReloadButton();
      case "gp":
        return findGpReloadButton();
      case "banglalink":
        return findBanglalinkReloadButton();
      case "robi":
        return findRobiReloadButton();
      default:
        return null;
    }
  }

  function waitForNumberRefresh(previousNumbers, timeoutMs) {
    const previousSignature = searchUtils.numberSignature(previousNumbers);
    const startedAt = Date.now();

    return new Promise((resolve) => {
      let settled = false;
      let observer;
      let pollTimer;
      let timeoutTimer;

      const finish = (changed) => {
        if (settled) return;
        settled = true;
        observer?.disconnect();
        clearInterval(pollTimer);
        clearTimeout(timeoutTimer);
        resolve({
          changed,
          elapsedMs: Date.now() - startedAt,
          numbers: getVisibleNumbers()
        });
      };

      const check = () => {
        const current = getVisibleNumbers();
        const currentSignature = searchUtils.numberSignature(current);
        if (
          current.length > 0 &&
          currentSignature !== previousSignature &&
          Date.now() - startedAt >= 250
        ) {
          finish(true);
        }
      };

      observer = new MutationObserver(check);
      observer.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true
      });
      pollTimer = setInterval(check, 250);
      timeoutTimer = setTimeout(() => finish(false), timeoutMs);
      setTimeout(check, 300);
    });
  }

  async function stopAutoSearch(message, tone = "default") {
    if (autoTimer) {
      clearTimeout(autoTimer);
      autoTimer = null;
    }
    const { searchState = {} } = await chrome.storage.local.get("searchState");
    await chrome.storage.local.set({
      searchState: {
        ...searchState,
        active: false,
        lastMessage: message
      }
    });
    chrome.runtime.sendMessage({ type: "AMNF_SEARCH_STOPPED" }).catch(() => {});
    if (message) showToast("Auto search stopped", message, tone);
  }

  async function autoSearchStep() {
    if (cycleInProgress) return;
    cycleInProgress = true;
    try {
      const [{ searchState = {}, savedLists: storedLists }, settings] = await Promise.all([
        chrome.storage.local.get(["searchState", "savedLists"]),
        getSettings()
      ]);
      if (!searchState.active) return;
      const operator = getOperator();
      if (!operator || searchState.activeOperator !== operator.id) return;

      if (hasBlockingPageMessage()) {
        await stopAutoSearch(
          `${operator.shortName} may be rate-limiting the page or asking for verification. Please check it manually.`,
          "warning"
        );
        return;
      }

      const targetShuffles = Math.min(
        1000,
        Math.max(1, Number(settings.shuffleCount || 20))
      );
      const completedShuffles = Number(searchState.completedShuffles || 0);
      if (completedShuffles >= targetShuffles) {
        const savedCount = (searchState.savedMatches || []).length;
        await finishBatch(targetShuffles, savedCount);
        return;
      }

      const reloadButton = findReloadButton();
      const intervalMs = Math.max(3, Number(settings.intervalSeconds || 5)) * 1000;

      if (reloadButton) {
        const shuffleNumber = completedShuffles + 1;
        const previousNumbers = getVisibleNumbers();
        const clickedAt = Date.now();
        await chrome.storage.local.set({
          searchState: {
            ...searchState,
            active: true,
            targetShuffles,
            lastMessage: `Shuffling ${shuffleNumber} of ${targetShuffles}…`
          }
        });

        reloadButton.click();
        const refresh = await waitForNumberRefresh(previousNumbers, intervalMs);

        const latest = await chrome.storage.local.get([
          "searchState",
          "savedLists"
        ]);
        if (!latest.searchState?.active) return;

        const scan = await scanPage({ settings, persist: false });
        const newlyAppeared = new Set(
          searchUtils.newlyAppearedNumbers(
            previousNumbers,
            refresh.numbers || []
          )
        );
        const magicMatches = scan.results.filter(
          (result) =>
            result.isMatch &&
            (operator.id !== "banglalink" ||
              !refresh.changed ||
              newlyAppeared.has(result.number))
        );
        const savedLists = normalizeSavedLists(latest.savedLists);
        const savedMatches = searchUtils.mergeSavedMatches(
          savedLists[operator.id],
          magicMatches,
          shuffleNumber
        );
        savedLists[operator.id] = savedMatches;
        const isComplete = shuffleNumber >= targetShuffles;
        const changeNote = refresh.changed
          ? ""
          : " (list change was not detected)";
        const lastMessage = isComplete
          ? `Completed ${targetShuffles} shuffles. Saved ${savedMatches.length} unique magic number${savedMatches.length === 1 ? "" : "s"}.`
          : `Shuffle ${shuffleNumber}/${targetShuffles}: saved ${savedMatches.length} unique magic number${savedMatches.length === 1 ? "" : "s"}${changeNote}`;

        await chrome.storage.local.set({
          savedLists,
          searchState: {
            ...latest.searchState,
            active: !isComplete,
            attempts: shuffleNumber,
            completedShuffles: shuffleNumber,
            targetShuffles,
            savedMatches,
            lastResults: scan.results,
            lastScannedTotal: scan.total,
            lastScannedAt: scan.scannedAt,
            lastMessage
          }
        });

        if (isComplete) {
          await finishBatch(targetShuffles, savedMatches.length, false);
          return;
        }

        const elapsedMs = Date.now() - clickedAt;
        const remainingDelay = Math.max(250, intervalMs - elapsedMs);
        autoTimer = setTimeout(autoSearchStep, remainingDelay);
        return;
      }

      if (settings.fallbackPageReload) {
        const previousReloadAt = Number(searchState.lastFallbackReloadAt || 0);
        if (Date.now() - previousReloadAt >= 15000) {
          await chrome.storage.local.set({
            searchState: {
              ...searchState,
              lastFallbackReloadAt: Date.now(),
              lastMessage:
                `Shuffle control not found. Reloading the ${operator.shortName} page once as a fallback…`
            }
          });
          setTimeout(() => location.reload(), 600);
          return;
        }
      }

      await stopAutoSearch(
        `I could not find ${operator.shortName}’s shuffle control. Open the number-selection step, then start again.`,
        "warning"
      );
    } finally {
      cycleInProgress = false;
    }
  }

  async function finishBatch(targetShuffles, savedCount, updateState = true) {
    if (autoTimer) {
      clearTimeout(autoTimer);
      autoTimer = null;
    }
    const message = `Completed ${targetShuffles} shuffle${targetShuffles === 1 ? "" : "s"}. Saved ${savedCount} unique magic number${savedCount === 1 ? "" : "s"}.`;
    if (updateState) {
      const { searchState = {} } = await chrome.storage.local.get("searchState");
      await chrome.storage.local.set({
        searchState: {
          ...searchState,
          active: false,
          completedShuffles: targetShuffles,
          targetShuffles,
          lastMessage: message,
          completedAt: Date.now()
        }
      });
    }
    chrome.runtime
      .sendMessage({ type: "AMNF_BATCH_COMPLETE", count: savedCount })
      .catch(() => {});
    showToast("Shuffle batch complete", message, savedCount ? "success" : "default");
  }

  async function startAutoSearch() {
    if (autoTimer) clearTimeout(autoTimer);
    const {
      searchState = {},
      savedLists: storedLists
    } = await chrome.storage.local.get(["searchState", "savedLists"]);
    const settings = await getSettings();
    const operator = getOperator();
    if (!operator) return;
    const savedLists = normalizeSavedLists(storedLists);
    const targetShuffles = Math.min(
      1000,
      Math.max(1, Number(settings.shuffleCount || 20))
    );
    await chrome.storage.local.set({
      searchState: {
        ...searchState,
        active: true,
        activeOperator: operator.id,
        attempts: 0,
        completedShuffles: 0,
        targetShuffles,
        savedMatches: savedLists[operator.id],
        foundNumber: "",
        lastFallbackReloadAt: 0,
        lastMessage: `Starting a batch of ${targetShuffles} shuffles…`,
        startedAt: Date.now()
      }
    });
    chrome.runtime.sendMessage({ type: "AMNF_SEARCH_STARTED" }).catch(() => {});
    showToast(
      "Automatic shuffling started",
      `The extension will click ${operator.shortName}’s shuffle control ${targetShuffles} time${targetShuffles === 1 ? "" : "s"} and save every matching number.`
    );
    autoSearchStep();
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "AMNF_SCAN") {
      scanPage().then(sendResponse);
      return true;
    }
    if (message?.type === "AMNF_START_AUTO") {
      startAutoSearch().then(() => sendResponse({ ok: true }));
      return true;
    }
    if (message?.type === "AMNF_STOP_AUTO") {
      stopAutoSearch("Stopped by you.").then(() => sendResponse({ ok: true }));
      return true;
    }
    if (message?.type === "AMNF_SCROLL_TO_NUMBER") {
      const target = document.querySelector(
        `[data-amnf-number="${CSS.escape(message.number || "")}"]`
      );
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      sendResponse({ ok: Boolean(target) });
    }
  });

  chrome.storage.local.get("searchState").then(({ searchState }) => {
    if (searchState?.active && searchState.activeOperator === getOperator()?.id) {
      autoTimer = setTimeout(autoSearchStep, 1800);
    }
  });
})();
