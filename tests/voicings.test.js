import test from 'node:test';
import assert from 'node:assert/strict';
import { ChordAnalyzer } from '../chord-analyzer.js';
import { parseInterval, parsePitch } from '../notes.js';
import { VOICING_COST } from '../voicings.js';

const a = new ChordAnalyzer();
const voicings = (chord, options) => a.generateVoicings(chord, options).map((voicing) => voicing.notes.join(' '));
const midiOf = (value) => (typeof value === 'string' ? parsePitch(value).midi : value);

// An independent statement of the ranking rules, used to check the search
// against every possible voicing. It scores a complete voicing from scratch.
function role(label) {
  if (label === 'R') return 'root';
  const degree = label === null ? 0 : parseInterval(label).degree;
  if (degree === 3) return 'third';
  if (degree === 5) return 'fifth';
  return degree === 7 || label === '6' ? 'seventh' : 'other';
}

function referenceCost(chord, pitches, { low, high, previous = [], rootless = false, freeBass = true }) {
  const C = VOICING_COST;
  const tones = chord.chordNotes.filter((note) => !rootless || note.interval !== 'R');
  const labelOf = (midi) => tones.find((note) => note.pitchClass === midi % 12)?.interval ?? null;
  const mean = pitches.reduce((sum, midi) => sum + midi, 0) / pitches.length;
  let cost =
    C.perSemitoneOfSpan * (pitches.at(-1) - pitches[0]) + C.perSemitoneFromCentre * Math.abs(mean - (low + high) / 2);
  if (freeBass) cost += (rootless ? C.rootlessBass : C.bass)[role(labelOf(pitches[0]))];
  pitches.forEach((midi, index) => {
    if (previous.length) cost += C.perSemitoneMoved * Math.abs(midi - previous[index]);
    if (!index) return;
    const below = pitches[index - 1];
    const gap = midi - below;
    if (gap < 3) cost += C.closeNeighbours;
    if (gap === 1) cost += C.semitoneCluster;
    // Seconds below E3, thirds and fourths below Bb2, tritones and fifths below Bb1.
    if (gap <= 5 && below < (gap <= 2 ? 52 : 46)) cost += C.lowCloseInterval;
    else if (gap <= 7 && below < 34) cost += C.veryLowInterval;
    for (const lower of pitches.slice(0, index)) {
      const distance = midi - lower;
      const flatNine = labelOf(midi) === 'b9' && labelOf(lower) === 'R';
      if (distance > 12 && distance % 12 === 1 && !flatNine) cost += C.minorNinth;
      if (lower % 12 === midi % 12) {
        const kind = role(labelOf(midi));
        cost += kind === 'root' ? C.doubledRoot : kind === 'fifth' ? C.doubledFifth : C.doubledOther;
        break;
      }
    }
  });
  const played = new Set(pitches.map((midi) => midi % 12));
  const sounding = tones.filter((note) => played.has(note.pitchClass)).map((note) => note.interval);
  if (sounding.includes('3') && sounding.includes('11')) cost += C.eleventhOverMajorThird;
  const hasMajorThird = tones.some((note) => note.interval === '3');
  for (const note of tones) {
    const required = chord.requiredIntervals.includes(note.interval);
    const dispensable = note.interval === '5' || (note.interval === '11' && hasMajorThird);
    if (!played.has(note.pitchClass) && !required && !dispensable) cost += C.omittedTone;
  }
  // Costs are multiples of 1/(4 × notes); without rounding, equal ones can differ by about 1e-15.
  return Math.round(cost * 1e6) / 1e6;
}

// Every voicing the constraints allow, best first.
function everyVoicing(name, options) {
  const chord = a.parseChord(name, { order: 'degree' });
  const {
    noteCount,
    maxSpan = 24,
    maxAdjacentSpan = 12,
    rootless = false,
    allowDoubling = false,
    rootInBass = false,
  } = options;
  const low = midiOf(options.low ?? 'C3');
  const high = midiOf(options.high ?? 'C5');
  const previous = (options.previous ?? []).map(midiOf).sort((x, y) => x - y);
  const tones = chord.chordNotes.filter((note) => !rootless || note.interval !== 'R');
  const allowed = new Set(tones.map((note) => note.pitchClass));
  const required = tones
    .filter((note) => chord.requiredIntervals.includes(note.interval))
    .map((note) => note.pitchClass);
  const bassClass = rootInBass ? chord.rootPitchClass : chord.slashBass !== null ? chord.bassPitchClass : null;
  if (bassClass !== null) {
    allowed.add(bassClass);
    required.push(bassClass);
  }
  const pitches = [];
  for (let midi = low; midi <= high; midi++) if (allowed.has(midi % 12)) pitches.push(midi);
  const found = [];
  const grow = (start, current) => {
    if (current.length === noteCount) {
      const classes = new Set(current.map((midi) => midi % 12));
      if (required.every((pitchClass) => classes.has(pitchClass))) {
        const cost = referenceCost(chord, current, { low, high, previous, rootless, freeBass: bassClass === null });
        found.push({ pitches: [...current], cost });
      }
      return;
    }
    for (let index = start; index < pitches.length; index++) {
      const midi = pitches[index];
      if (!current.length && bassClass !== null && midi % 12 !== bassClass) continue;
      if (current.length && (midi - current[0] > maxSpan || midi - current.at(-1) > maxAdjacentSpan)) break;
      if (!allowDoubling && current.some((other) => other % 12 === midi % 12)) continue;
      current.push(midi);
      grow(index + 1, current);
      current.pop();
    }
  };
  grow(0, []);
  return found.sort((x, y) => x.cost - y.cost || lexical(x.pitches, y.pitches));
}

function lexical(x, y) {
  for (let index = 0; index < x.length; index++) if (x[index] !== y[index]) return x[index] - y[index];
  return 0;
}

function assertOptimal(name, options) {
  const expected = everyVoicing(name, options);
  const actual = a.generateVoicings(name, { maxResults: 5, ...options });
  const label = `${name} ${JSON.stringify(options)}`;
  assert.equal(actual.length, Math.min(5, expected.length), label);
  actual.forEach((voicing, index) => {
    assert.deepEqual(voicing.midi, expected[index].pitches, `${label}, result ${index + 1}`);
    assert.ok(Math.abs(-voicing.score - expected[index].cost) < 1e-3, `${label}, score ${index + 1}`);
  });
}

test('results are the best voicings that exist, in order, across chords and constraints', () => {
  for (const name of [
    'C',
    'Fm',
    'Cmaj7',
    'G7',
    'Dm7',
    'Bm7b5',
    'C6/9',
    'Eb9',
    'A7b9',
    'F#m11',
    'C13',
    'Cmaj7/E',
    'C/F#',
  ]) {
    const size =
      a.parseChord(name).requiredIntervals.length + (a.parseChord(name).slashBass && name === 'C/F#' ? 1 : 0);
    for (const noteCount of [size, size + 1].filter((count) => count >= 2 && count <= 5)) {
      assertOptimal(name, { noteCount });
      assertOptimal(name, { noteCount, low: 'C2', high: 'C5' });
      assertOptimal(name, { noteCount, low: 'E3', high: 'G5', maxSpan: 17, maxAdjacentSpan: 9 });
      assertOptimal(name, { noteCount, allowDoubling: true });
    }
  }
});

test('the search stays exact with previous voicings, rootless chords and a root in the bass', () => {
  let seed = 20261121;
  const random = (from, to) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return from + (seed % (to - from + 1));
  };
  for (const name of ['Cmaj9', 'G13', 'Dm11', 'F7#9b13', 'Bbmaj13#11']) {
    for (let round = 0; round < 4; round++) {
      const noteCount = random(4, 5);
      const previous = Array.from({ length: noteCount }, () => random(40, 80));
      assertOptimal(name, { noteCount, previous, low: 'C2', high: 'C6' });
      assertOptimal(name, { noteCount, previous, low: 'C2', high: 'C6', rootInBass: true });
      assertOptimal(name, { noteCount, previous, low: 'C3', high: 'C6', rootless: true });
      assertOptimal(name, { noteCount, previous, low: 'C2', high: 'C6', allowDoubling: true, maxSpan: 30 });
    }
  }
});

test('the search is exact even for a previous voicing far outside the range', () => {
  // These four inputs returned a worse voicing than the best one before the exact pass was added.
  const cases = [
    [
      'Cmaj11',
      { low: 5, high: 91, noteCount: 6, maxSpan: 40, maxAdjacentSpan: 23, previous: [114, 106, 55, 24, 19, 119] },
    ],
    [
      'C7b9b13',
      { low: 12, high: 119, noteCount: 6, maxSpan: 40, maxAdjacentSpan: 21, previous: [31, 28, 115, 25, 127, 72] },
    ],
    ['Cm11', { low: 3, high: 119, noteCount: 6, maxSpan: 41, maxAdjacentSpan: 24, previous: [39, 122, 91, 6, 85, 20] }],
    [
      'C13#11',
      { low: 10, high: 109, noteCount: 6, maxSpan: 28, maxAdjacentSpan: 21, previous: [113, 110, 104, 91, 10, 46] },
    ],
  ];
  for (const [name, options] of cases) assertOptimal(name, options);
});

test('voicings of equal cost are ordered by pitch, not by floating-point noise', () => {
  // Each request has ties that summed to values about 1e-15 apart, which used to decide their order.
  let ties = 0;
  for (const [name, options] of [
    ['Em6/9', { low: 49, high: 85, noteCount: 3, rootless: true, allowDoubling: true }],
    ['C6', { low: 15, high: 58, noteCount: 3, maxSpan: 17 }],
    ['F#9#11', { low: 34, high: 75, noteCount: 6, maxSpan: 14, maxAdjacentSpan: 4 }],
  ]) {
    const found = a.generateVoicings(name, { maxResults: 8, ...options });
    for (let index = 1; index < found.length; index++) {
      if (found[index].score !== found[index - 1].score) continue;
      ties++;
      assert.ok(lexical(found[index - 1].midi, found[index].midi) < 0, `${name}, result ${index + 1}`);
    }
  }
  assert.ok(ties >= 3);
});

test('a pitch class may be doubled when asked', () => {
  assert.deepEqual(a.generateVoicings('C', { noteCount: 4 }), []);
  const doubled = a.generateVoicings('C', { noteCount: 4, allowDoubling: true });
  assert.equal(doubled.length, 3);
  for (const voicing of doubled) {
    assert.equal(voicing.midi.length, 4);
    assert.equal(new Set(voicing.midi).size, 4);
    assert.deepEqual([...new Set(voicing.midi.map((midi) => midi % 12))].sort(), [0, 4, 7]);
    assert.deepEqual(voicing.omittedNotes, []);
  }
  assert.deepEqual(doubled[0].notes, ['C4', 'E4', 'G4', 'C5']);
  // The root or fifth is doubled in preference to the third.
  for (const voicing of a.generateVoicings('C', { noteCount: 4, allowDoubling: true, maxResults: 5 })) {
    assert.equal(voicing.midi.filter((midi) => midi % 12 === 4).length, 1, voicing.notes.join(' '));
  }
  assert.equal(a.generateVoicings('C', { noteCount: 6, allowDoubling: true, low: 'C2', high: 'C6' }).length, 3);
  assert.equal(
    a.generateVoicings('C5', { noteCount: 4, allowDoubling: true, low: 'C2', high: 'C5' })[0].notes.length,
    4,
  );
  // Distinct tones are used before any is doubled.
  const seventh = a.generateVoicings('Cmaj7', { noteCount: 4, allowDoubling: true })[0];
  assert.equal(new Set(seventh.midi.map((midi) => midi % 12)).size, 4);
  assert.throws(() => a.generateVoicings('C', { allowDoubling: 'yes' }), TypeError);
});

test('root position and open, clear spacing are preferred by default', () => {
  // [chord, expected best voicing]
  const rows = [
    ['C', 'C4 E4 G4'],
    ['Cmaj7', 'C4 E4 G4 B4'],
    ['C7', 'C4 E4 G4 Bb4'],
    ['Dm7', 'D3 F3 A3 C4'],
    ['G7', 'G3 B3 D4 F4'],
    ['C13', 'C3 E3 Bb3 D4 A4'],
  ];
  for (const [chord, best] of rows) assert.equal(voicings(chord)[0], best, chord);
  for (const chord of ['C', 'Am', 'Cmaj7', 'C7', 'Dm7', 'G7', 'Fmaj9', 'C13', 'Bb6', 'E7#9']) {
    const [best] = a.generateVoicings(chord);
    assert.equal(best.bassInterval, 'R', chord);
  }
  // No default voicing of a 13th chord puts the natural 11th against the major third.
  for (const voicing of a.generateVoicings('C13', { maxResults: 10 })) {
    const roles = voicing.playedNotes.map((note) => note.interval);
    assert.ok(!(roles.includes('3') && roles.includes('11')), voicing.notes.join(' '));
    assert.ok(!['9', '11', '13'].includes(voicing.bassInterval), voicing.notes.join(' '));
  }
  // Nothing is voiced as a semitone cluster when a clearer spacing exists.
  for (const chord of ['Cmaj7', 'Cmaj9', 'Fmaj7', 'Am9']) {
    const [best] = a.generateVoicings(chord);
    assert.ok(
      best.midi.slice(1).every((midi, index) => midi - best.midi[index] > 1),
      chord,
    );
  }
  // Low thirds are avoided: the same chord sits higher or opens up in a low range.
  for (const chord of ['C', 'Dm', 'F', 'G7']) {
    const low = a.generateVoicings(chord, { low: 'C1', high: 'C3' })[0];
    assert.ok(!(low.midi[0] < 46 && low.midi[1] - low.midi[0] <= 5), `${chord}: ${low.notes.join(' ')}`);
  }
  // Rootless voicings start on a guide tone.
  assert.ok(['3', 'b7'].includes(a.generateVoicings('C9', { rootless: true, noteCount: 4 })[0].bassInterval));
  // Voice leading still outweighs these preferences.
  const led = a.generateVoicings('F', { previous: ['C4', 'E4', 'G4'], noteCount: 3, low: 'C4', high: 'C5' })[0];
  assert.deepEqual(led.notes, ['C4', 'F4', 'A4']);
  assert.equal(led.movement, 3);
});

test('rootInBass puts the root at the bottom in any octave', () => {
  for (const chord of ['C6/9', 'Fmaj9', 'Bb13', 'Em11']) {
    const found = a.generateVoicings(chord, { rootInBass: true, maxResults: 10, low: 'C2', high: 'C5' });
    assert.ok(found.length > 0, chord);
    assert.ok(
      found.every((voicing) => voicing.bassInterval === 'R'),
      chord,
    );
    assert.ok(new Set(found.map((voicing) => voicing.midi[0])).size > 1, `${chord} uses more than one octave`);
  }
  const previous = ['E3', 'G3', 'C4', 'D4'];
  assert.notEqual(a.generateVoicings('Cadd9', { previous, noteCount: 4 })[0].bassInterval, 'R');
  assert.equal(a.generateVoicings('Cadd9', { previous, noteCount: 4, rootInBass: true })[0].bassInterval, 'R');
  assert.equal(a.generateVoicings('C/C')[0].bassInterval, 'R');
  assert.equal(a.generateVoicings('C', { rootInBass: true, bass: 'C3' })[0].midi[0], 48);
  assert.throws(() => a.generateVoicings('C/E', { rootInBass: true }), {
    name: 'RangeError',
    message: /conflicts with the requested bass/,
  });
  assert.throws(() => a.generateVoicings('C', { rootInBass: true, bass: 'E3' }), RangeError);
  assert.throws(() => a.generateVoicings('C7', { rootInBass: true, rootless: true }), RangeError);
  assert.throws(() => a.generateVoicings('C', { rootInBass: 1 }), TypeError);
});

test('a slash bass comes from the parsed chord, never from the look of its name', () => {
  for (const name of ['C6/9', 'C6/9(no5)', 'Cm6/9', 'Cm6/9(no5)', 'C7/6']) {
    assert.equal(a.parseChord(name).slashBass, null, name);
    const basses = new Set(a.generateVoicings(name, { maxResults: 30 }).map((voicing) => voicing.bassInterval));
    assert.ok(basses.size > 1, `${name} is free to use any chord tone in the bass`);
  }
  for (const [name, bass] of [
    ['C6/9/E', 'E'],
    ['C6/9(no5)/A', 'A'],
    ['Cm6/9/Eb', 'Eb'],
    ['C/C', 'C'],
    ['C/F#', 'F#'],
  ]) {
    assert.equal(a.parseChord(name).slashBass, bass, name);
    assert.ok(a.generateVoicings(name, { maxResults: 10 }).every((voicing) => voicing.playedNotes[0].name === bass));
  }
  assert.equal(a.getChordNotes('C', '6/9').slashBass, null);
});

test('voicing notes are pitch names; structured notes are in playedNotes', () => {
  const [voicing] = a.generateVoicings('Cmaj9');
  assert.ok(voicing.notes.every((note) => typeof note === 'string'));
  assert.deepEqual(
    voicing.notes,
    voicing.playedNotes.map((note) => note.fullName),
  );
  assert.deepEqual(
    voicing.midi,
    voicing.playedNotes.map((note) => note.midi),
  );
  assert.deepEqual(Object.keys(voicing), [
    'name',
    'midi',
    'keys',
    'notes',
    'playedNotes',
    'span',
    'score',
    'movement',
    'omittedNotes',
    'bassInterval',
  ]);
});

test('invalid pitches are reported as pitches', () => {
  assert.throws(() => a.generateVoicings('C', { low: 'H4' }), {
    name: 'RangeError',
    message: 'low must be a pitch such as C3 or a MIDI number; received "H4"',
  });
  assert.throws(() => a.generateVoicings('C', { bass: 'C' }), {
    name: 'RangeError',
    message: /bass must be a pitch such as C3/,
  });
  assert.throws(() => a.generateVoicings('C', { previous: ['C4', 'E4', 'X'], noteCount: 3 }), {
    message: /previous note must be a pitch/,
  });
  assert.throws(() => a.generateVoicings('C', { high: 128 }), {
    name: 'RangeError',
    message: 'high must be an integer from 0 to 127',
  });
  assert.throws(() => a.generateVoicings('C', { low: 60.5 }), RangeError);
});
