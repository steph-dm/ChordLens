import { mod12, popcount } from './notes.js';
import { scoreMatch } from './score.js';

const rotate = (bits, root) => ((bits >>> root) | (bits << (12 - root))) & 4095;

/** Test one template against the played pitch classes, expressed relative to a root. */
function matchTemplate(bits, t, options, slash) {
  const extraBits = bits & ~t.ivBits;
  const extraCount = popcount(extraBits);
  if (extraCount > options.maxExtraNotes || (slash && extraCount > 0)) return null;
  const rootMissing = !(bits & 1);
  let required = t.reqBits;
  if (rootMissing) {
    // A rootless reading needs both guide tones: a third and a seventh.
    if (slash || !options.allowRootless || !(bits & t.thirdBits) || !(bits & t.seventhBits)) return null;
    required &= ~1;
  }
  const missingRequired = required & ~bits;
  const incomplete = missingRequired !== 0;
  if (incomplete) {
    const onlyFifth = missingRequired === 1 << 7 && t.hasPerfectFifth;
    if (!options.allowIncomplete || rootMissing || !onlyFifth) return null;
  }
  const matchedCount = popcount(bits & t.ivBits);
  // Root plus third is enough to suggest a triad; anything richer needs three tones.
  const minimum = rootMissing || extraCount || (incomplete && !t.plainTriad) ? 3 : 2;
  if (matchedCount < minimum) return null;
  const omittedBits = t.ivBits & ~bits;
  return {
    omittedBits,
    omittedCount: popcount(omittedBits),
    matchedCount,
    exact: omittedBits === 0 && extraCount === 0,
    rootMissing,
    incomplete,
    extraBits,
    extraCount,
  };
}

/**
 * Every interpretation of a set of pitch classes over a bass, best first.
 * The second pass treats the bass as a separate note under an upper chord.
 */
export function findCandidates(pitchClasses, bass, templates, options) {
  const mask = pitchClasses.reduce((bits, pitchClass) => bits | (1 << pitchClass), 0);
  const roots = options.allowRootless ? Array.from({ length: 12 }, (_, i) => i) : pitchClasses;
  const best = new Map();
  for (const slash of [false, true]) {
    if (slash && pitchClasses.length <= 2) continue;
    const inputMask = slash ? mask & ~(1 << bass) : mask;
    for (const root of roots) {
      if (slash && !(inputMask & (1 << root))) continue;
      const bits = rotate(inputMask, root);
      for (const t of templates) {
        // A separate slash bass must not be a chord tone of this template.
        if (slash && t.ivBits & (1 << mod12(bass - root))) continue;
        const match = matchTemplate(bits, t, options, slash);
        if (!match) continue;
        const candidate = { root, t, match, slash, ...scoreMatch(root, bass, t, match, slash, options) };
        const id = root + '|' + t.symbol;
        if (!best.has(id) || best.get(id).score < candidate.score) best.set(id, candidate);
      }
    }
  }
  return [...best.values()].sort(
    (a, b) =>
      b.score - a.score ||
      b.t.weight - a.t.weight ||
      a.t.size - b.t.size ||
      mod12(a.root - bass) - mod12(b.root - bass) ||
      a.t.symbol.localeCompare(b.t.symbol),
  );
}
