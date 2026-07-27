(function exposeExportUtils(root, factory) {
  const utils = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = utils;
  } else {
    root.SimFinderExportUtils = utils;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createUtils() {
  const OPERATOR_ORDER = ["airtel", "gp", "banglalink", "robi"];
  const OPERATOR_NAMES = {
    airtel: "Airtel",
    gp: "Grameenphone",
    banglalink: "Banglalink",
    robi: "Robi"
  };

  function createEmptyLists() {
    return Object.fromEntries(OPERATOR_ORDER.map((id) => [id, []]));
  }

  function normalizeLists(lists = {}) {
    const normalized = createEmptyLists();
    for (const operatorId of OPERATOR_ORDER) {
      normalized[operatorId] = Array.isArray(lists?.[operatorId])
        ? lists[operatorId]
        : [];
    }
    return normalized;
  }

  function getScopedResults(lists = {}, scope = "all", operatorId = "") {
    const normalized = normalizeLists(lists);
    const operatorIds =
      scope === "current" && OPERATOR_ORDER.includes(operatorId)
        ? [operatorId]
        : OPERATOR_ORDER;
    return operatorIds.flatMap((id) =>
      normalized[id].map((result) => ({
        ...result,
        operatorId: result.operatorId || id,
        operatorName: result.operatorName || OPERATOR_NAMES[id]
      }))
    );
  }

  function formatPhone(number = "") {
    const digits = String(number);
    return digits.length === 11
      ? `${digits.slice(0, 5)}-${digits.slice(5, 8)}-${digits.slice(8)}`
      : digits;
  }

  function csvCell(value) {
    const text = Array.isArray(value) ? value.join(" | ") : String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  }

  function toCsv(results = []) {
    const headers = [
      "Operator",
      "Number",
      "Formatted Number",
      "Score",
      "Matched Patterns",
      "First Seen Shuffle",
      "Last Seen Shuffle",
      "Times Seen",
      "Seen Shuffles"
    ];
    const rows = results.map((result) => [
      result.operatorName || OPERATOR_NAMES[result.operatorId] || result.operatorId,
      result.number,
      formatPhone(result.number),
      Number(result.score || 0),
      result.reasons || [],
      result.firstSeenShuffle || "",
      result.lastSeenShuffle || "",
      Number(result.timesSeen || 1),
      (result.seenShuffles || []).filter((value) => Number(value) > 0)
    ]);
    return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  }

  function toText(results = []) {
    if (!results.length) return "No saved magic numbers.\n";
    const grouped = new Map();
    for (const result of results) {
      const operator =
        result.operatorName ||
        OPERATOR_NAMES[result.operatorId] ||
        result.operatorId ||
        "Unknown";
      if (!grouped.has(operator)) grouped.set(operator, []);
      grouped.get(operator).push(result);
    }

    const lines = ["SIM Magic Number Finder — Saved Lists", ""];
    for (const [operator, items] of grouped) {
      lines.push(`${operator} (${items.length})`);
      lines.push("-".repeat(Math.min(60, operator.length + 5)));
      items.forEach((result, index) => {
        const shuffles = (result.seenShuffles || [])
          .filter((value) => Number(value) > 0)
          .join(", ");
        const details = [
          `${Number(result.score || 0)} pts`,
          ...(result.reasons || []),
          shuffles ? `Shuffles: ${shuffles}` : "Manual scan",
          `Seen: ${Number(result.timesSeen || 1)} time(s)`
        ];
        lines.push(
          `${index + 1}. ${formatPhone(result.number)} — ${details.join(" · ")}`
        );
      });
      lines.push("");
    }
    return `${lines.join("\n").trimEnd()}\n`;
  }

  function exportFilename(scope, operatorId, extension, date = new Date()) {
    const datePart = date.toISOString().slice(0, 10);
    const scopePart =
      scope === "current" && OPERATOR_ORDER.includes(operatorId)
        ? operatorId
        : "all-operators";
    return `sim-magic-numbers-${scopePart}-${datePart}.${extension}`;
  }

  return {
    OPERATOR_ORDER,
    OPERATOR_NAMES,
    createEmptyLists,
    normalizeLists,
    getScopedResults,
    formatPhone,
    toCsv,
    toText,
    exportFilename
  };
});
