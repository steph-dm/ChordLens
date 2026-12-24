import { midiToNote, parseInterval, parsePitch } from './notes.js';
import { boolean, integer, objectOptions } from './options.js';

const BEAM_WIDTH = 1024;
// Upper limit on partial voicings examined after the beam pass.
const SEARCH_BUDGET = 200_000;
// MIDI pitches below which an interval of that size sounds muddy: E3, Bb2, Bb1.
const LOW_SECOND = 52;
const LOW_THIRD = 46;
const LOW_FIFTH = 34;
const OPTIONS = [
  'low',
  'high',
  'noteCount',
  'maxResults',
  'maxSpan',
  'maxAdjacentSpan',
  'rootless',
  'rootInBass',
  'allowDoubling',
  'bass',
  'previous',
];

/** Penalties that rank voicings; lower totals are better. */
export const VOICING_COST = Object.freeze({
  perSemitoneOfSpan: 1,
  perSemitoneFromCentre: 0.5,
  perSemitoneMoved: 2,
  closeNeighbours: 4,
  semitoneCluster: 3,
  // Usual low-interval limits: seconds are muddy below E3, thirds and fourths
  // below Bb2, and tritones and fifths below Bb1.
  lowCloseInterval: 6,
  veryLowInterval: 4,
  minorNinth: 5,
  eleventhOverMajorThird: 8,
  omittedTone: 1,
  doubledRoot: 1,
  doubledFifth: 2,
  doubledOther: 6,
  bass: Object.freeze({ root: 0, fifth: 3, third: 4, seventh: 6, other: 10 }),
  rootlessBass: Object.freeze({ root: 0, fifth: 3, third: 0, seventh: 0, other: 8 }),
});

function pitch(value, label) {
  if (typeof value === 'string') {
    const parsed = parsePitch(value);
    if (!parsed) throw new RangeError(`${label} must be a pitch such as C3 or a MIDI number; received "${value}"`);
    return parsed.midi;
  }
  return integer(value, label, 0, 127);
}

function role(label) {
  if (label === 'R') return 'root';
  const degree = label === null ? 0 : parseInterval(label).degree;
  if (degree === 3) return 'third';
  if (degree === 5) return 'fifth';
  return degree === 7 || label === '6' ? 'seventh' : 'other';
}

function comparePitches(a, b) {
  for (let index = 0; index < a.length; index++) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
}

const byCost = (a, b) => a.cost - b.cost || comparePitches(a.pitches, b.pitches);

export function createVoicings(chord, options = {}) {
  objectOptions(options, OPTIONS);
  const low = pitch(options.low === undefined ? 'C3' : options.low, 'low');
  const high = pitch(options.high === undefined ? 'C5' : options.high, 'high');
  if (low > high) throw new RangeError('low must not exceed high');
  const maxResults = integer(options.maxResults === undefined ? 3 : options.maxResults, 'maxResults', 0, 100);
  const rootless = boolean(options.rootless === undefined ? false : options.rootless, 'rootless');
  const rootInBass = boolean(options.rootInBass === undefined ? false : options.rootInBass, 'rootInBass');
  const allowDoubling = boolean(options.allowDoubling === undefined ? false : options.allowDoubling, 'allowDoubling');
  const maxSpan = integer(options.maxSpan === undefined ? 24 : options.maxSpan, 'maxSpan', 1, 48);
  const maxAdjacentSpan = integer(
    options.maxAdjacentSpan === undefined ? 12 : options.maxAdjacentSpan,
    'maxAdjacentSpan',
    1,
    24,
  );
  const fixedBass = options.bass === undefined ? null : pitch(options.bass, 'bass');

  let bassPitchClass = fixedBass !== null ? fixedBass % 12 : chord.slashBass !== null ? chord.bassPitchClass : null;
  if (rootInBass) {
    if (bassPitchClass !== null && bassPitchClass !== chord.rootPitchClass) {
      throw new RangeError('rootInBass conflicts with the requested bass note');
    }
    bassPitchClass = chord.rootPitchClass;
  }
  if (rootless && bassPitchClass === chord.rootPitchClass) {
    throw new RangeError('Rootless voicing cannot have the root in the bass');
  }

  const tones = chord.chordNotes.filter((note) => !rootless || note.interval !== 'R');
  const labels = new Map(tones.map((note) => [note.pitchClass, note.interval]));
  const allowed = new Set(labels.keys());
  const required = new Set(
    tones.filter((note) => chord.requiredIntervals.includes(note.interval)).map((note) => note.pitchClass),
  );
  if (bassPitchClass !== null) {
    allowed.add(bassPitchClass);
    required.add(bassPitchClass);
  }
  const defaultNoteCount = Math.max(2, Math.min(allowed.size, 5));
  const noteCount = integer(options.noteCount === undefined ? defaultNoteCount : options.noteCount, 'noteCount', 2, 8);
  let previous = [];
  if (options.previous !== undefined) {
    if (!Array.isArray(options.previous)) throw new TypeError('previous must be an array of MIDI notes or pitches');
    previous = Array.from(options.previous, (note) => pitch(note, 'previous note')).sort((a, b) => a - b);
    if (previous.length !== noteCount) throw new RangeError('previous must contain noteCount notes');
  }
  const bassOutsideRange = fixedBass !== null && (fixedBass < low || fixedBass > high);
  const tooManyNotes = noteCount > allowed.size && !allowDoubling;
  if (!maxResults || noteCount < required.size || tooManyNotes || bassOutsideRange) return [];

  const pitches = [];
  for (let midi = low; midi <= high; midi++) {
    if (allowed.has(midi % 12)) pitches.push(midi);
  }
  // Pitch classes still reachable from each position, to drop dead ends early.
  const reachable = new Array(pitches.length + 1).fill(0);
  for (let index = pitches.length - 1; index >= 0; index--) {
    reachable[index] = reachable[index + 1] | (1 << (pitches[index] % 12));
  }
  const requiredBits = [...required].reduce((bits, pitchClass) => bits | (1 << pitchClass), 0);
  const centre = (low + high) / 2;
  const bassCost = bassPitchClass !== null ? null : rootless ? VOICING_COST.rootlessBass : VOICING_COST.bass;
  const hasMajorThird = tones.some((note) => note.interval === '3');
  const optional = tones.filter((note) => !required.has(note.pitchClass));

  // Add the pitch at `index` to a partial voicing, or return null if it cannot lead anywhere.
  function extend(state, index) {
    const midi = pitches[index];
    const pitchClass = midi % 12;
    const depth = state.pitches.length;
    const doubled = (state.bits & (1 << pitchClass)) !== 0;
    if (doubled && !allowDoubling) return null;
    if (!depth && (fixedBass !== null ? midi !== fixedBass : bassPitchClass !== null && pitchClass !== bassPitchClass))
      return null;
    const bits = state.bits | (1 << pitchClass);
    const remaining = noteCount - depth - 1;
    const missing = requiredBits & ~bits;
    if (missing & ~reachable[index + 1]) return null;
    let stillNeeded = 0;
    for (let rest = missing; rest; rest &= rest - 1) stillNeeded++;
    if (stillNeeded > remaining) return null;

    const label = labels.get(pitchClass) ?? null;
    let cost = state.fixed;
    if (!depth) {
      if (bassCost) cost += bassCost[role(label)];
    } else {
      const below = state.pitches[depth - 1];
      const gap = midi - below;
      if (gap < 3) cost += VOICING_COST.closeNeighbours;
      if (gap === 1) cost += VOICING_COST.semitoneCluster;
      if (gap <= 5 && below < (gap <= 2 ? LOW_SECOND : LOW_THIRD)) cost += VOICING_COST.lowCloseInterval;
      else if (gap <= 7 && below < LOW_FIFTH) cost += VOICING_COST.veryLowInterval;
      for (const lower of state.pitches) {
        const distance = midi - lower;
        // A minor ninth is harsh except as the b9 above the root.
        const flatNine = label === 'b9' && labels.get(lower % 12) === 'R';
        if (distance > 12 && distance % 12 === 1 && !flatNine) cost += VOICING_COST.minorNinth;
      }
    }
    if (previous.length) cost += VOICING_COST.perSemitoneMoved * Math.abs(midi - previous[depth]);
    if (doubled) {
      const kind = role(label);
      cost +=
        kind === 'root'
          ? VOICING_COST.doubledRoot
          : kind === 'fifth'
            ? VOICING_COST.doubledFifth
            : VOICING_COST.doubledOther;
    }
    const hasEleventh = state.eleventh || label === '11';
    const hasThird = state.third || label === '3';
    if (hasEleventh && hasThird && !(state.eleventh && state.third)) cost += VOICING_COST.eleventhOverMajorThird;
    const nextPitches = [...state.pitches, midi];
    return { pitches: nextPitches, bits, next: index + 1, fixed: cost, eleventh: hasEleventh, third: hasThird };
  }

  // Penalties that only grow as notes are added: a lower bound for every completion.
  const settled = (state) => state.fixed + VOICING_COST.perSemitoneOfSpan * (state.pitches.at(-1) - state.pitches[0]);
  const centred = (state) => {
    const mean = state.pitches.reduce((sum, midi) => sum + midi, 0) / state.pitches.length;
    return settled(state) + VOICING_COST.perSemitoneFromCentre * Math.abs(mean - centre);
  };
  function finalCost(state) {
    let cost = centred(state);
    for (const note of optional) {
      const dispensable = note.interval === '5' || (note.interval === '11' && hasMajorThird);
      if (!(state.bits & (1 << note.pitchClass)) && !dispensable) cost += VOICING_COST.omittedTone;
    }
    // Drop floating-point noise from the mean, so that equal costs tie and the lower pitches come first.
    return Math.round(cost * 1e6) / 1e6;
  }
  const withinSpans = (state, index) => {
    const midi = pitches[index];
    return midi - state.pitches[0] <= maxSpan && midi - state.pitches.at(-1) <= maxAdjacentSpan;
  };
  const start = { pitches: [], bits: 0, next: 0, fixed: 0, eleventh: false, third: false };

  // Pass 1: a beam search finds good voicings quickly.
  let beam = [start];
  for (let depth = 0; depth < noteCount && beam.length; depth++) {
    const nextBeam = [];
    for (const state of beam) {
      for (let index = state.next; index < pitches.length; index++) {
        if (depth && !withinSpans(state, index)) break;
        const next = extend(state, index);
        if (next) nextBeam.push({ ...next, cost: depth === noteCount - 1 ? finalCost(next) : centred(next) });
      }
    }
    beam = nextBeam.sort(byCost).slice(0, BEAM_WIDTH);
  }

  // Pass 2: an exact search, pruned by the best voicings so far, confirms or improves them.
  let best = beam.slice(0, maxResults);
  const seen = new Set(best.map((state) => state.pitches.join()));
  let worst = best.length === maxResults ? best.at(-1).cost : Infinity;
  let budget = SEARCH_BUDGET;
  // The least the remaining voices must still move, given where they can go.
  const movementAhead = (state, remaining) => {
    if (!previous.length) return 0;
    const depth = state.pitches.length;
    const last = state.pitches[depth - 1];
    const limit = Math.min(high, state.pitches[0] + maxSpan);
    let total = 0;
    for (let i = 0; i < remaining; i++) {
      const lowest = last + 1 + i;
      const highest = limit - (remaining - 1 - i);
      const before = previous[depth + i];
      if (before < lowest) total += lowest - before;
      else if (before > highest) total += before - highest;
    }
    return VOICING_COST.perSemitoneMoved * total;
  };
  const visit = (state, depth) => {
    for (let index = state.next; index < pitches.length && budget > 0; index++) {
      if (depth && !withinSpans(state, index)) break;
      budget--;
      const next = extend(state, index);
      if (!next) continue;
      const remaining = noteCount - depth - 1;
      const bound = settled(next) + remaining * VOICING_COST.perSemitoneOfSpan + movementAhead(next, remaining);
      if (bound > worst) continue;
      if (remaining) {
        visit(next, depth + 1);
        continue;
      }
      const cost = finalCost(next);
      const id = next.pitches.join();
      if (cost > worst || seen.has(id)) continue;
      seen.add(id);
      best = [...best, { ...next, cost }].sort(byCost).slice(0, maxResults);
      worst = best.length === maxResults ? best.at(-1).cost : Infinity;
    }
  };
  visit(start, 0);

  return best.map((state) => {
    const playedNotes = state.pitches.map((midi) => {
      const tone = chord.chordNotes.find((note) => note.pitchClass === midi % 12);
      const spelling = tone?.name ?? (midi % 12 === chord.bassPitchClass ? chord.bass : undefined);
      return { ...midiToNote(midi, { spelling }), interval: tone?.interval ?? null };
    });
    return {
      name: chord.name,
      midi: [...state.pitches],
      keys: playedNotes.map((note) => note.key),
      notes: playedNotes.map((note) => note.fullName),
      playedNotes,
      span: state.pitches.at(-1) - state.pitches[0],
      score: -Math.round(state.cost * 1000) / 1000,
      movement: previous.length
        ? state.pitches.reduce((sum, midi, index) => sum + Math.abs(midi - previous[index]), 0)
        : null,
      omittedNotes: chord.chordNotes
        .filter((note) => !(state.bits & (1 << note.pitchClass)))
        .map((note) => ({ ...note })),
      bassInterval: playedNotes[0].interval,
    };
  });
}
