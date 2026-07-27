const assert = require("node:assert/strict");
const engine = require("../shared/pattern-engine.js");

const defaults = {
  repeated: true,
  sequences: true,
  pairs: true,
  preferred: [],
  avoided: []
};

assert.equal(engine.normalizePhone("+880 1677-771234"), "01677771234");
assert.equal(engine.normalizePhone("০১৬৭৭৭৭১২৩৪"), "01677771234");
assert.equal(engine.normalizePhone("8801866749826"), "01866749826");
assert.equal(engine.normalizePhone("01403000857"), "01403000857");

const repeated = engine.scoreNumber("01677771234", defaults);
assert.equal(repeated.isMatch, true);
assert.ok(repeated.reasons.includes("Repeated 7777"));

const ascending = engine.scoreNumber("01699123456", defaults);
assert.equal(ascending.isMatch, true);
assert.ok(ascending.reasons.some((reason) => reason.includes("Sequence 123456")));

const descending = engine.scoreNumber("01699432100", defaults);
assert.ok(descending.reasons.some((reason) => reason.includes("Sequence 43210")));

const paired = engine.scoreNumber("01612787800", defaults);
assert.ok(paired.reasons.includes("Pair 7878"));

const fixedPrefixOnly = engine.scoreNumber("01616987543", defaults);
assert.equal(fixedPrefixOnly.score, 0);
assert.equal(fixedPrefixOnly.isMatch, false);

const preferred = engine.scoreNumber("01611110786", {
  ...defaults,
  preferred: ["786"]
});
assert.ok(preferred.reasons.includes("Ends with 786"));

const avoided = engine.scoreNumber("01677771300", {
  ...defaults,
  avoided: ["13"]
});
assert.equal(avoided.isMatch, false);
assert.ok(avoided.reasons.includes("Avoided 13"));

const ranked = engine.rankNumbers(
  ["01610000001", "01611112345", "01678781234"],
  defaults
);
assert.equal(ranked.length, 3);
assert.ok(ranked[0].score >= ranked[1].score);

console.log("Pattern engine tests passed.");
