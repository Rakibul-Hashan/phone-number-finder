(function exposeSearchUtils(root, factory) {
  const utils = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = utils;
  } else {
    root.AirtelSearchUtils = utils;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createUtils() {
  const SPIN_PATH_MARKERS = [
    "M27.2706 17.1907",
    "M4.72809 14.8093",
    "M4.65747 24.0881",
    "M22.7231 10.5787"
  ];

  function isSpinPathData(pathData = "") {
    const compact = String(pathData).replace(/\s+/g, " ").trim();
    return SPIN_PATH_MARKERS.every((marker) => compact.includes(marker));
  }

  function detectOperatorId(hostname = "") {
    const normalized = String(hostname)
      .trim()
      .toLowerCase()
      .replace(/^www\./, "");
    if (normalized === "bd.airtel.com") return "airtel";
    if (normalized === "grameenphone.com") return "gp";
    if (
      normalized === "banglalink.net" ||
      normalized.endsWith(".banglalink.net")
    ) {
      return "banglalink";
    }
    if (normalized === "robi.com.bd" || normalized.endsWith(".robi.com.bd")) {
      return "robi";
    }
    return "";
  }

  function normalizeControlText(value = "") {
    return String(value)
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function isReloadControlLabel(value = "", operatorId = "") {
    const text = normalizeControlText(value);
    const commonLabels = [
      "reload",
      "refresh",
      "load more",
      "show more",
      "try again",
      "get new numbers",
      "নতুন নম্বর",
      "আরও নম্বর",
      "রিফ্রেশ",
      "রিলোড"
    ];
    const operatorLabels = {
      banglalink: ["load more number", "load more numbers"],
      gp: ["get new numbers"],
      airtel: [],
      robi: []
    };
    return [...(operatorLabels[operatorId] || []), ...commonLabels].some(
      (label) => text === label || text.includes(label)
    );
  }

  function numberSignature(numbers = []) {
    return [...new Set(numbers)].sort().join("|");
  }

  function newlyAppearedNumbers(previous = [], current = []) {
    const previousSet = new Set(previous);
    return [...new Set(current)].filter((number) => !previousSet.has(number));
  }

  function mergeSavedMatches(saved = [], matches = [], shuffleNumber = 1) {
    const normalizedShuffle = Number(shuffleNumber);
    const hasShuffle = Number.isFinite(normalizedShuffle) && normalizedShuffle > 0;
    const savedAt = Date.now();
    const byNumber = new Map(
      saved.map((item) => [
        `${item.operatorId || ""}:${item.number}`,
        {
          ...item,
          reasons: [...(item.reasons || [])],
          seenShuffles: [...(item.seenShuffles || [])]
        }
      ])
    );

    for (const match of matches) {
      const matchKey = `${match.operatorId || ""}:${match.number}`;
      const existing = byNumber.get(matchKey);
      if (existing) {
        existing.score = Math.max(existing.score || 0, match.score || 0);
        existing.reasons = [...new Set([...(existing.reasons || []), ...(match.reasons || [])])];
        existing.timesSeen = Number(existing.timesSeen || 1) + 1;
        existing.lastSavedAt = savedAt;
        if (hasShuffle) {
          existing.lastSeenShuffle = normalizedShuffle;
          existing.seenShuffles = [
            ...new Set([...(existing.seenShuffles || []), normalizedShuffle])
          ];
        }
      } else {
        const storedMatch = {
          ...match,
          timesSeen: 1,
          firstSavedAt: savedAt,
          lastSavedAt: savedAt,
          seenShuffles: []
        };
        if (hasShuffle) {
          storedMatch.firstSeenShuffle = normalizedShuffle;
          storedMatch.lastSeenShuffle = normalizedShuffle;
          storedMatch.seenShuffles = [normalizedShuffle];
        }
        byNumber.set(matchKey, storedMatch);
      }
    }

    return [...byNumber.values()].sort(
      (a, b) =>
        (b.score || 0) - (a.score || 0) ||
        (a.firstSeenShuffle || 0) - (b.firstSeenShuffle || 0) ||
        a.number.localeCompare(b.number)
    );
  }

  return {
    isSpinPathData,
    detectOperatorId,
    normalizeControlText,
    isReloadControlLabel,
    numberSignature,
    newlyAppearedNumbers,
    mergeSavedMatches
  };
});
