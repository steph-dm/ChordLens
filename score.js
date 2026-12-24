import { parseInterval, popcount } from './notes.js';

/** How each ranking mode values the bass note and a complete match. */
export const RANKING = Object.freeze({
  balanced: Object.freeze({
    rootInBass: 24,
    inversion: Object.freeze([18, 12, 8]),
    otherToneInBass: 5,
    tensionInBass: -10,
    nonChordBass: 0,
    exact: 40,
    inexact: 15,
    perChordTone: 0,
  }),
  bass: Object.freeze({
    rootInBass: 40,
    inversion: Object.freeze([18, 12, 8]),
    otherToneInBass: 5,
    tensionInBass: -10,
    nonChordBass: 0,
    exact: 25,
    inexact: 15,
    perChordTone: 0,
  }),
  simple: Object.freeze({
    rootInBass: 10,
    inversion: Object.freeze([10, 10, 10]),
    otherToneInBass: 10,
    tensionInBass: 10,
    nonChordBass: 10,
    exact: 50,
    inexact: 15,
    perChordTone: -1,
  }),
});

/** Adjustments shared by every ranking mode. */
export const SCORING = Object.freeze({
  commonnessBase: 10,
  slashBass: 2,
  slashPenalty: -14,
  // Just enough for a hinted root to win every standard rootless voicing that has a 7th (F-A-B-E as G13).
  rootHint: 66,
  rootless: -18,
  incomplete: -12,
  extraNote: -28,
  outOfKeyTone: -2,
  diatonicRoot: 4,
  diatonicTriad: 8,
  tonicRoot: 3,
  // Templates lighter than this are respellings of common chords (Cm7#5 is
  // Abadd9/C), so they are only credible with their own root in the bass.
  rareBelow: 20,
  rareInversion: -10,
  /** Candidates scoring below this are flagged as weak matches. */
  weakBelow: 45,
});

const tenth = (value) => Math.round(value * 10) / 10;
const rotateUp = (bits, by) => ((bits << by) | (bits >>> (12 - by))) & 4095;

export function inversionInfo(label, slash) {
  if (slash || label === null) return { inversion: -1, inversionName: 'Slash', bassDegree: null };
  if (label === 'R') return { inversion: 0, inversionName: 'Root Position', bassDegree: 'R' };
  const degree = parseInterval(label)?.degree;
  const index = degree === 3 ? 1 : degree === 5 ? 2 : degree === 7 ? 3 : 4;
  const text = ['1st Inversion', '2nd Inversion', '3rd Inversion'][index - 1] ?? `${label} in bass`;
  return { inversion: index, inversionName: text, bassDegree: label };
}

function bassScore(profile, label, slash, weight) {
  if (slash) return SCORING.slashBass;
  if (label === null) return profile.nonChordBass;
  if (label === 'R') return profile.rootInBass;
  if (weight < SCORING.rareBelow) return SCORING.rareInversion;
  const degree = parseInterval(label).degree;
  if (degree === 3) return profile.inversion[0];
  if (degree === 5) return profile.inversion[1];
  if (degree === 7) return profile.inversion[2];
  // A 9th, 11th or 13th in the bass usually means the chord is better named another way.
  return degree >= 9 ? profile.tensionInBass : profile.otherToneInBass;
}

/** Pitch-class masks of a key, for scoring candidates against it. */
export function keyMasks(key) {
  const natural = key.pitchClasses.reduce((bits, pitchClass) => bits | (1 << pitchClass), 0);
  const tonic = key.pitchClasses[0];
  // Minor keys also accept the raised leading tone of the harmonic minor.
  const extended = key.mode === 'minor' ? natural | (1 << ((tonic + 11) % 12)) : natural;
  return { natural, extended, tonic };
}

function contextScore(root, t, masks) {
  if (!masks) return 0;
  let score = SCORING.outOfKeyTone * popcount(rotateUp(t.ivBits, root) & ~masks.natural);
  if (masks.extended & (1 << root)) score += SCORING.diatonicRoot;
  if ((rotateUp(t.triadBits, root) & ~masks.extended) === 0) score += SCORING.diatonicTriad;
  if (root === masks.tonic) score += SCORING.tonicRoot;
  return score;
}

export function scoreMatch(root, bass, t, match, slash, options) {
  const profile = RANKING[options.ranking];
  const label = t.labels[(bass - root + 12) % 12] ?? null;
  const breakdown = {
    bass: bassScore(profile, label, slash, t.weight),
    completeness: match.exact ? profile.exact : profile.inexact,
    commonness: tenth(SCORING.commonnessBase + t.weight / 10),
    omissions: match.omittedCount ? -match.omittedCount * t.omitPenalty : 0,
    rootHint: options.hint?.pitch === root ? SCORING.rootHint : 0,
    context: contextScore(root, t, options.keyMasks),
    rootless: match.rootMissing ? SCORING.rootless : 0,
    incomplete: match.incomplete ? SCORING.incomplete : 0,
    extraNotes: match.extraCount ? match.extraCount * SCORING.extraNote : 0,
    slash: slash ? SCORING.slashPenalty : 0,
    complexity: profile.perChordTone ? profile.perChordTone * t.size : 0,
  };
  const score = tenth(Object.values(breakdown).reduce((sum, value) => sum + value, 0));
  return { score, breakdown };
}
