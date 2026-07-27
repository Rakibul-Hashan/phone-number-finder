const assert = require("node:assert/strict");
const utils = require("../shared/search-utils.js");

const airtelSpinPath =
  "M27.2706 17.1907C26.9001 20.6706 24.9284 23.9316 21.6658 25.8152 " +
  "M4.72809 14.8093C5.09849 11.3295 " +
  "M4.65747 24.0881L5.63354 20.4453 " +
  "M22.7231 10.5787L26.3658 11.5547";

assert.equal(utils.isSpinPathData(airtelSpinPath), true);
assert.equal(utils.isSpinPathData("M0 0L10 10"), false);
assert.equal(utils.detectOperatorId("www.bd.airtel.com"), "airtel");
assert.equal(utils.detectOperatorId("www.grameenphone.com"), "gp");
assert.equal(utils.detectOperatorId("www.banglalink.net"), "banglalink");
assert.equal(utils.detectOperatorId("mybl.banglalink.net"), "banglalink");
assert.equal(utils.detectOperatorId("www.robi.com.bd"), "robi");
assert.equal(utils.detectOperatorId("example.com"), "");
assert.equal(
  utils.isReloadControlLabel("  Load More Number  ", "banglalink"),
  true
);
assert.equal(utils.isReloadControlLabel("Get new numbers", "gp"), true);
assert.equal(utils.isReloadControlLabel("Buy now", "robi"), false);
assert.equal(utils.numberSignature(["2", "1", "2"]), "1|2");
assert.deepEqual(
  utils.newlyAppearedNumbers(
    ["01403000857", "01403000928"],
    ["01403000857", "01403000928", "01403001054"]
  ),
  ["01403001054"]
);

const first = utils.mergeSavedMatches(
  [],
  [
    {
      number: "01677771234",
      operatorId: "airtel",
      score: 55,
      reasons: ["Repeated 7777"],
      isMatch: true
    }
  ],
  2
);
assert.equal(first.length, 1);
assert.equal(first[0].firstSeenShuffle, 2);
assert.deepEqual(first[0].seenShuffles, [2]);

const merged = utils.mergeSavedMatches(
  first,
  [
    {
      number: "01677771234",
      operatorId: "airtel",
      score: 80,
      reasons: ["Ends with 1234"],
      isMatch: true
    },
    {
      number: "01678781234",
      operatorId: "airtel",
      score: 40,
      reasons: ["Pair 7878"],
      isMatch: true
    }
  ],
  5
);

assert.equal(merged.length, 2);
const repeated = merged.find((item) => item.number === "01677771234");
assert.equal(repeated.firstSeenShuffle, 2);
assert.equal(repeated.lastSeenShuffle, 5);
assert.equal(repeated.timesSeen, 2);
assert.deepEqual(repeated.seenShuffles, [2, 5]);
assert.equal(repeated.score, 80);

const operatorScoped = utils.mergeSavedMatches(
  merged,
  [
    {
      number: "01677771234",
      operatorId: "gp",
      score: 55,
      reasons: ["Repeated 7777"],
      isMatch: true
    }
  ],
  6
);
assert.equal(operatorScoped.length, 3);

const manual = utils.mergeSavedMatches(
  [],
  [
    {
      number: "01865431234",
      operatorId: "robi",
      score: 60,
      reasons: ["Ends with 1234"],
      isMatch: true
    }
  ],
  0
);
assert.equal(manual[0].timesSeen, 1);
assert.deepEqual(manual[0].seenShuffles, []);
assert.equal(manual[0].firstSeenShuffle, undefined);
assert.ok(Number.isFinite(manual[0].firstSavedAt));

console.log("Search utility tests passed.");
