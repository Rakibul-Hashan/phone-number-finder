(function exposePatternEngine(root, factory) {
  const engine = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = engine;
  } else {
    root.AirtelPatternEngine = engine;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createEngine() {
  const BANGLA_DIGITS = {
    "০": "0",
    "১": "1",
    "২": "2",
    "৩": "3",
    "৪": "4",
    "৫": "5",
    "৬": "6",
    "৭": "7",
    "৮": "8",
    "৯": "9"
  };

  function toAsciiDigits(value = "") {
    return String(value).replace(/[০-৯]/g, (digit) => BANGLA_DIGITS[digit]);
  }

  function normalizePhone(value = "") {
    let digits = toAsciiDigits(value).replace(/\D/g, "");
    if (digits.startsWith("880") && digits.length >= 13) {
      digits = `0${digits.slice(3)}`;
    }
    return digits;
  }

  function splitPatterns(value = "") {
    return toAsciiDigits(value)
      .split(/[\s,;|]+/)
      .map((item) => item.replace(/\D/g, ""))
      .filter(Boolean);
  }

  function findRepeatedRuns(digits) {
    const matches = [];
    const regex = /(\d)\1{3,}/g;
    let match;
    while ((match = regex.exec(digits))) {
      matches.push(match[0]);
    }
    return matches;
  }

  function findSequences(digits) {
    const matches = [];
    for (let start = 0; start <= digits.length - 4; start += 1) {
      for (const direction of [1, -1]) {
        let end = start + 1;
        while (end < digits.length) {
          const previous = Number(digits[end - 1]);
          const current = Number(digits[end]);
          if (current - previous !== direction) break;
          end += 1;
        }
        if (end - start >= 4) {
          matches.push(digits.slice(start, end));
        }
      }
    }
    return [...new Set(matches)];
  }

  function findAlternatingPairs(digits) {
    const matches = [];
    for (let index = 0; index <= digits.length - 4; index += 1) {
      const a = digits[index];
      const b = digits[index + 1];
      if (a !== b && digits[index + 2] === a && digits[index + 3] === b) {
        let end = index + 4;
        while (
          end + 1 < digits.length &&
          digits[end] === a &&
          digits[end + 1] === b
        ) {
          end += 2;
        }
        matches.push(digits.slice(index, end));
      }
    }
    return [...new Set(matches)];
  }

  function scoreNumber(rawNumber, settings = {}) {
    const digits = normalizePhone(rawNumber);
    // 01X is a shared operator prefix, so automatic rules rank only the
    // subscriber portion. Custom patterns can still match the full number.
    const subscriberDigits = /^01[3-9]\d{8}$/.test(digits)
      ? digits.slice(3)
      : digits;
    const enabled = {
      repeated: settings.repeated !== false,
      sequences: settings.sequences !== false,
      pairs: settings.pairs !== false
    };
    const preferred = Array.isArray(settings.preferred)
      ? settings.preferred
      : splitPatterns(settings.preferred);
    const avoided = Array.isArray(settings.avoided)
      ? settings.avoided
      : splitPatterns(settings.avoided);

    const reasons = [];
    let score = 0;

    if (enabled.repeated) {
      const runs = findRepeatedRuns(subscriberDigits);
      for (const run of runs) {
        score += 55 + Math.max(0, run.length - 4) * 15;
        reasons.push(`Repeated ${run}`);
      }
    }

    if (enabled.sequences) {
      const sequences = findSequences(subscriberDigits);
      for (const sequence of sequences) {
        score += 45 + Math.max(0, sequence.length - 4) * 12;
        reasons.push(`Sequence ${sequence}`);
      }
    }

    if (enabled.pairs) {
      const pairs = findAlternatingPairs(subscriberDigits);
      for (const pair of pairs) {
        score += 40 + Math.max(0, pair.length - 4) * 10;
        reasons.push(`Pair ${pair}`);
      }
    }

    for (const pattern of preferred) {
      if (digits.includes(pattern)) {
        const endingBonus = digits.endsWith(pattern) ? 25 : 0;
        score += 70 + Math.min(pattern.length, 8) * 4 + endingBonus;
        reasons.push(
          `${digits.endsWith(pattern) ? "Ends with" : "Contains"} ${pattern}`
        );
      }
    }

    for (const pattern of avoided) {
      if (digits.includes(pattern)) {
        score -= 120;
        reasons.push(`Avoided ${pattern}`);
      }
    }

    return {
      number: digits,
      score: Math.max(0, score),
      reasons,
      isMatch: score > 0 && !reasons.some((reason) => reason.startsWith("Avoided"))
    };
  }

  function rankNumbers(numbers, settings = {}) {
    const unique = [...new Set(numbers.map(normalizePhone).filter(Boolean))];
    return unique
      .map((number) => scoreNumber(number, settings))
      .sort((a, b) => b.score - a.score || a.number.localeCompare(b.number));
  }

  return {
    toAsciiDigits,
    normalizePhone,
    splitPatterns,
    findRepeatedRuns,
    findSequences,
    findAlternatingPairs,
    scoreNumber,
    rankNumbers
  };
});
