const assert = require("node:assert/strict");
const utils = require("../shared/export-utils.js");

const lists = utils.createEmptyLists();
lists.airtel.push({
  number: "01615826543",
  operatorId: "airtel",
  operatorName: "Airtel Bangladesh",
  score: 60,
  reasons: ["Sequence 6543"],
  firstSeenShuffle: 2,
  lastSeenShuffle: 8,
  timesSeen: 2,
  seenShuffles: [2, 8],
  isMatch: true
});
lists.gp.push({
  number: "01712127878",
  operatorId: "gp",
  score: 40,
  reasons: ["Pair 7878"],
  timesSeen: 1,
  seenShuffles: []
});

assert.equal(utils.getScopedResults(lists, "current", "airtel").length, 1);
assert.equal(utils.getScopedResults(lists, "all", "airtel").length, 2);
assert.equal(utils.formatPhone("01615826543"), "01615-826-543");

const csv = utils.toCsv(utils.getScopedResults(lists, "all"));
assert.ok(csv.includes('"Operator","Number","Formatted Number"'));
assert.ok(csv.includes('"01615826543"'));
assert.ok(csv.includes('"Sequence 6543"'));
assert.ok(csv.includes('"2 | 8"'));

const text = utils.toText(utils.getScopedResults(lists, "all"));
assert.ok(text.includes("Airtel Bangladesh (1)"));
assert.ok(text.includes("01615-826-543"));
assert.ok(text.includes("Shuffles: 2, 8"));
assert.ok(text.includes("Grameenphone (1)"));
assert.ok(text.includes("Manual scan"));

assert.equal(
  utils.exportFilename(
    "current",
    "gp",
    "csv",
    new Date("2026-07-28T00:00:00Z")
  ),
  "sim-magic-numbers-gp-2026-07-28.csv"
);

console.log("Export utility tests passed.");
