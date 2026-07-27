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

  function numberSignature(numbers = []) {
    return [...new Set(numbers)].sort().join("|");
  }

  function mergeSavedMatches(saved = [], matches = [], shuffleNumber = 1) {
    const byNumber = new Map(
      saved.map((item) => [
        item.number,
        {
          ...item,
          reasons: [...(item.reasons || [])],
          seenShuffles: [...(item.seenShuffles || [])]
        }
      ])
    );

    for (const match of matches) {
      const existing = byNumber.get(match.number);
      if (existing) {
        existing.score = Math.max(existing.score || 0, match.score || 0);
        existing.reasons = [...new Set([...(existing.reasons || []), ...(match.reasons || [])])];
        existing.lastSeenShuffle = shuffleNumber;
        existing.timesSeen = Number(existing.timesSeen || 1) + 1;
        existing.seenShuffles = [
          ...new Set([...(existing.seenShuffles || []), shuffleNumber])
        ];
      } else {
        byNumber.set(match.number, {
          ...match,
          firstSeenShuffle: shuffleNumber,
          lastSeenShuffle: shuffleNumber,
          timesSeen: 1,
          seenShuffles: [shuffleNumber]
        });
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
    numberSignature,
    mergeSavedMatches
  };
});
