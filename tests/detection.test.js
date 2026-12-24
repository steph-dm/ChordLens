import test from 'node:test';
import assert from 'node:assert/strict';
import { ChordAnalyzer, CHORD_TEMPLATES } from '../chord-analyzer.js';
import { RANKING, SCORING } from '../score.js';

const a = new ChordAnalyzer();
const names = (notes, options) => a.detectNotes(notes, options).map((result) => result.name);

test('detectKeys and analyzeKeys take piano keys; detect and analyze remain as aliases', () => {
  assert.deepEqual(a.detectKeys([40, 44, 47]), a.detectMidi([60, 64, 67]));
  assert.deepEqual(a.analyzeKeys([40, 44, 47]), a.analyzeMidi([60, 64, 67]));
  assert.deepEqual(a.detect([40, 44, 47]), a.detectKeys([40, 44, 47]));
  assert.deepEqual(a.analyze([40, 44, 47]), a.analyzeKeys([40, 44, 47]));
  assert.equal(a.detectKeys([40, 44, 47])[0].name, 'C');
  assert.equal(a.detectKeys([1, 5, 8])[0].name, 'A');
  assert.equal(a.detectKeys([88])[0].name, 'C8');
});

test('input errors say what was received and which method to use instead', () => {
  assert.throws(() => a.detectKeys([89]), {
    name: 'RangeError',
    message:
      'Piano key must be an integer from 1 to 88; received 89 (use detectMidi() for MIDI numbers or detectNotes() for names)',
  });
  assert.throws(() => a.detectMidi(['C4']), {
    name: 'RangeError',
    message: 'MIDI note must be an integer from 0 to 127; received "C4" (use detectNotes() for names such as "C4")',
  });
  assert.throws(() => a.detectNotes([60]), {
    name: 'RangeError',
    message: 'Invalid note with octave: 60 (use detectMidi() for MIDI numbers or detectKeys() for piano keys)',
  });
  assert.throws(() => a.detectNotes(['H4']), { name: 'RangeError', message: 'Invalid note with octave: H4' });
  assert.throws(() => a.detectMidi('60'), { name: 'TypeError', message: 'Notes must be an array' });
  assert.throws(() => a.detectMidi([60], { rootHint: 5 }), RangeError);
  assert.throws(() => a.detectMidi([60], { minScore: 'high' }), RangeError);
  assert.throws(() => a.detectMidi([60], { minScore: NaN }), RangeError);
});

test('two pitch classes are an interval even when one is doubled at the octave', () => {
  const doubled = a.analyzeNotes(['C4', 'E4', 'E5']);
  assert.equal(doubled.status, 'interval');
  assert.equal(doubled.interval.name, 'Major 3rd');
  assert.equal(doubled.interval.lower.fullName, 'C4');
  assert.equal(doubled.interval.upper.fullName, 'E4');
  assert.equal(doubled.explanation, 'Major 3rd; no supported chord matches.');
  assert.equal(a.analyzeNotes(['C3', 'E4', 'E5']).interval.name, 'Major 10th');
  assert.equal(a.analyzeNotes(['C3', 'C4', 'E5']).interval.name, 'Major 3rd + 2 octaves');
  assert.equal(a.analyzeNotes(['C2', 'F#3', 'C4', 'F#4']).interval.name, 'Tritone + 1 octave');
  // A power chord with a doubling is still a chord, and also has an interval.
  const power = a.analyzeNotes(['C4', 'C5', 'G5']);
  assert.equal(power.status, 'chord');
  assert.equal(power.interval.name, 'Perfect 12th');
  // Octaves alone: two notes make an interval, three do not.
  assert.equal(a.analyzeNotes(['C4', 'C5']).interval.name, 'Octave');
  assert.equal(a.analyzeNotes(['C3', 'C4', 'C5']).interval, null);
  assert.equal(a.analyzeNotes(['C4', 'E4', 'G4']).interval, null);
  assert.equal(a.analyzeNotes(['C4', 'E4', 'E5'], { allowIncomplete: true }).status, 'chord');
});

test('compound intervals have their usual names', () => {
  const rows = [
    ['C4', 'Db4', 'Minor 2nd'],
    ['C4', 'F#4', 'Tritone'],
    ['C4', 'B4', 'Major 7th'],
    ['C4', 'C5', 'Octave'],
    ['C4', 'Db5', 'Minor 9th'],
    ['C4', 'D5', 'Major 9th'],
    ['C4', 'Eb5', 'Minor 10th'],
    ['C4', 'E5', 'Major 10th'],
    ['C4', 'F5', 'Perfect 11th'],
    ['C4', 'F#5', 'Tritone + 1 octave'],
    ['C4', 'G5', 'Perfect 12th'],
    ['C4', 'Ab5', 'Minor 13th'],
    ['C4', 'A5', 'Major 13th'],
    ['C4', 'Bb5', 'Minor 14th'],
    ['C4', 'B5', 'Major 14th'],
    ['C4', 'C6', '2 octaves'],
    ['C4', 'D6', 'Major 2nd + 2 octaves'],
    ['C2', 'C6', '4 octaves'],
  ];
  for (const [lower, upper, name] of rows) {
    const interval = a.analyzeNotes([lower, upper]).interval;
    assert.equal(interval.name, name, `${lower}–${upper}`);
    assert.equal(interval.semitones, interval.octaves * 12 + interval.simpleSemitones);
  }
});

test('score breakdowns contain no negative zero and add up to the score', () => {
  for (const notes of [
    ['C4', 'E4', 'G4'],
    ['C4', 'E4', 'B4'],
    ['E3', 'G3', 'C4'],
    ['Db3', 'C4', 'E4', 'G4'],
  ]) {
    for (const options of [
      {},
      { key: 'C major' },
      { ranking: 'simple' },
      { maxExtraNotes: 1, allowRootless: true, allowIncomplete: true },
    ]) {
      for (const result of a.detectNotes(notes, { ...options, maxResults: 50 })) {
        for (const [part, value] of Object.entries(result.scoreBreakdown)) {
          assert.ok(!Object.is(value, -0), `${result.name} ${part}`);
          assert.ok(Number.isFinite(value));
        }
        const sum = Object.values(result.scoreBreakdown).reduce((total, value) => total + value, 0);
        assert.ok(Math.abs(sum - result.score) < 1e-9, result.name);
        assert.equal(result.score, Math.round(result.score * 10) / 10);
        assert.ok(!Object.is(result.scoreGap, -0));
      }
    }
  }
  assert.deepEqual(a.detectNotes(['C4', 'E4', 'G4'])[0].scoreBreakdown, {
    bass: 24,
    completeness: 40,
    commonness: 20,
    omissions: 0,
    rootHint: 0,
    context: 0,
    rootless: 0,
    incomplete: 0,
    extraNotes: 0,
    slash: 0,
    complexity: 0,
  });
});

test('a template weight counts in full, not rounded to the nearest ten', () => {
  const template = (symbol) => CHORD_TEMPLATES.find((entry) => entry.symbol === symbol);
  const commonness = (notes, symbol) =>
    a.detectNotes(notes, { maxResults: 50 }).find((result) => result.symbol === symbol).scoreBreakdown.commonness;
  // 6 (weight 74) and maj7 (weight 80) used to differ by a whole point per ten; now by their real difference.
  assert.equal(commonness(['C4', 'E4', 'G4', 'A4'], '6'), SCORING.commonnessBase + template('6').weight / 10);
  assert.equal(commonness(['C4', 'E4', 'G4', 'B4'], 'maj7'), SCORING.commonnessBase + template('maj7').weight / 10);
  assert.equal(commonness(['C4', 'D4', 'G4'], 'sus2'), 18.8);
  const custom = new ChordAnalyzer({
    templates: [
      {
        symbol: 'qa',
        fullName: 'A',
        intervals: [0, 5, 10],
        required: [0, 5, 10],
        labels: { 0: 'R', 5: '4', 10: 'b7' },
        weight: 55,
      },
      {
        symbol: 'qb',
        fullName: 'B',
        intervals: [0, 5, 11],
        required: [0, 5, 11],
        labels: { 0: 'R', 5: '4', 11: '7' },
        weight: 64,
      },
    ],
  });
  const first = custom.detectNotes(['C4', 'F4', 'Bb4'], { maxResults: 50 }).find((result) => result.symbol === 'qa');
  const second = custom.detectNotes(['C4', 'F4', 'B4'], { maxResults: 50 }).find((result) => result.symbol === 'qb');
  assert.equal(first.scoreBreakdown.commonness, 15.5);
  assert.equal(second.scoreBreakdown.commonness, 16.4);
});

test('scoring constants live in named tables, one profile per ranking mode', () => {
  assert.deepEqual(Object.keys(RANKING), ['balanced', 'bass', 'simple']);
  for (const profile of Object.values(RANKING)) {
    assert.deepEqual(Object.keys(profile), Object.keys(RANKING.balanced));
    assert.ok(Object.isFrozen(profile));
  }
  assert.ok(Object.isFrozen(SCORING));
  const root = a.detectNotes(['C4', 'E4', 'G4'], { ranking: 'bass' })[0].scoreBreakdown;
  assert.equal(root.bass, RANKING.bass.rootInBass);
  assert.equal(root.completeness, RANKING.bass.exact);
  const hinted = a.detectNotes(['C4', 'E4', 'G4'], { rootHint: 'C' })[0].scoreBreakdown;
  assert.equal(hinted.rootHint, SCORING.rootHint);
  const slash = a.detectNotes(['F#2', 'C4', 'E4', 'G4'])[0].scoreBreakdown;
  assert.equal(slash.slash, SCORING.slashPenalty);
  assert.equal(slash.bass, SCORING.slashBass);
});

test('a triad over a foreign bass is named as a slash chord or a sus chord, not by a tension in the bass', () => {
  // [notes, best name, names that must rank below it]
  const rows = [
    [['G2', 'F3', 'A3', 'C4'], 'G9sus4', ['Fadd9/G']],
    [['C3', 'Bb3', 'D4', 'F4'], 'C9sus4', ['Bbadd9/C']],
    [['D3', 'C4', 'E4', 'G4'], 'D9sus4', ['Cadd9/D']],
    [['C3', 'G3', 'B3', 'D4'], 'G/C', ['Gadd11/C']],
    [['F#2', 'C4', 'E4', 'G4'], 'C/F#', ['Cadd#11/F#']],
  ];
  for (const [notes, best, below] of rows) {
    const found = names(notes);
    assert.equal(found[0], best, notes.join(' '));
    for (const name of below) assert.ok(found.indexOf(name) > 0, `${name} below ${best}`);
  }
  // The plain slash reading outranks the add-chord reading in each case.
  assert.ok(names(['G2', 'F3', 'A3', 'C4']).indexOf('F/G') < names(['G2', 'F3', 'A3', 'C4']).indexOf('Fadd9/G'));
  // Real inversions and seventh chords in inversion are unaffected.
  assert.equal(names(['E3', 'G3', 'C4'])[0], 'C/E');
  assert.equal(names(['C3', 'D4', 'F#4', 'A4'])[0], 'D7/C');
  assert.equal(names(['E3', 'F3', 'A3', 'C4'])[0], 'Fmaj7/E');
  assert.equal(names(['D3', 'C4', 'E4', 'G4', 'Bb4'], { rootHint: 'C' })[0], 'C9/D');
});

test('a key changes which reading of the same notes comes first', () => {
  const diminished = ['C4', 'Eb4', 'Gb4', 'A4'];
  assert.equal(names(diminished)[0], 'Cdim7');
  assert.equal(names(diminished, { key: 'Bb major' })[0], 'Adim7/C');
  assert.equal(names(diminished, { key: 'Db major' })[0], 'Cdim7');
  // C6 or Am7: the gap widens in C major and narrows in A minor.
  const sixth = ['C4', 'E4', 'G4', 'A4'];
  const gap = (key) => a.analyzeNotes(sixth, key ? { key } : {}).scoreGap;
  assert.ok(gap('C major') > gap(null));
  assert.ok(gap('A minor') < gap(null));
  // Out-of-key readings lose ground to diatonic ones.
  const context = (notes, key, name) =>
    a.detectNotes(notes, { key, maxResults: 50 }).find((result) => result.name === name).scoreBreakdown.context;
  assert.ok(context(['D4', 'F4', 'A4'], 'C major', 'Dm') > context(['D4', 'F#4', 'A4'], 'C major', 'D'));
  assert.ok(context(['E4', 'G#4', 'B4'], 'A minor', 'E') > context(['E4', 'G#4', 'B4'], 'C major', 'E'));
  assert.equal(a.detectNotes(['C4', 'E4', 'G4'])[0].scoreBreakdown.context, 0);
});

test('weak matches are flagged and can be filtered out', () => {
  const cluster = a.analyzeNotes(['C4', 'D4', 'E4']);
  assert.equal(cluster.status, 'chord');
  assert.equal(cluster.weak, true);
  assert.equal(cluster.results[0].weak, true);
  assert.ok(cluster.results[0].score < SCORING.weakBelow);
  assert.match(cluster.explanation, /weak match/);
  for (const notes of [
    ['C4', 'E4', 'G4'],
    ['C3', 'E3', 'Bb3'],
    ['E3', 'G3', 'C4'],
    ['C4', 'F4', 'Bb4'],
  ]) {
    const analysis = a.analyzeNotes(notes);
    assert.equal(analysis.weak, false, notes.join(' '));
    assert.doesNotMatch(analysis.explanation, /weak match/);
  }
  assert.equal(a.analyzeNotes(['C4']).weak, false);
  assert.equal(a.analyzeNotes([]).weak, false);
  // minScore removes candidates before ranking flags are computed.
  const filtered = a.analyzeNotes(['C4', 'D4', 'E4'], { minScore: SCORING.weakBelow });
  assert.equal(filtered.status, 'unknown');
  assert.deepEqual(filtered.results, []);
  assert.deepEqual(
    a.detectNotes(['C4', 'E4', 'G4'], { minScore: 50 }).map((result) => result.name),
    ['C'],
  );
  assert.equal(a.detectNotes(['C4', 'E4', 'G4'], { minScore: 85 }).length, 0);
  assert.equal(a.detectNotes(['C4', 'E4', 'G4'], { minScore: null })[0].name, 'C');
  assert.equal(new ChordAnalyzer({ minScore: 45 }).analyzeNotes(['C4', 'D4', 'E4']).status, 'unknown');
  // The cache holds unfiltered candidates, so the option cannot leak between calls.
  assert.equal(a.detectNotes(['C4', 'D4', 'E4'])[0].name, 'D7sus2/C');
});

test('allowIncomplete accepts any chord whose only missing required tone is its perfect fifth', () => {
  const incomplete = { allowIncomplete: true };
  assert.deepEqual(names(['C4', 'E4'], incomplete), ['C(no5)']);
  assert.deepEqual(names(['C4', 'Eb4'], incomplete), ['Cm(no5)']);
  const added = a.detectNotes(['C4', 'D4', 'E4'], incomplete)[0];
  assert.equal(added.name, 'Cadd9(no5)');
  assert.equal(added.incomplete, true);
  assert.equal(added.exact, false);
  assert.equal(added.fullName, 'C Major Add 9 (no 5th)');
  assert.deepEqual(
    added.omittedNotes.map((note) => note.interval),
    ['5'],
  );
  assert.match(added.explanation, /possible incomplete chord/);
  assert.equal(names(['C4', 'D4', 'Eb4'], incomplete)[0], 'Cmadd9(no5)');
  assert.equal(names(['E3', 'C4', 'D4'], incomplete)[0], 'Cadd9(no5)/E');
  // The result round-trips through the parser and the progression analyzer.
  assert.deepEqual(a.parseChord(added.name).notes, ['C', 'E', 'D']);
  assert.equal(a.analyzeProgression([added], { key: 'C' }).chords[0].romanNumeral, 'Iadd9(no5)');
  // Two notes still only suggest a plain triad, and other missing tones are not excused.
  assert.deepEqual(names(['C4', 'F4'], incomplete), ['F5/C']);
  assert.deepEqual(names(['C4', 'D4'], incomplete), []);
  assert.deepEqual(names(['C4', 'Bb4'], incomplete), []);
  assert.ok(!names(['C4', 'G4', 'B4'], incomplete).some((name) => name.startsWith('Cmaj7')));
  // Without the option nothing changes.
  assert.deepEqual(names(['C4', 'E4']), []);
  assert.equal(names(['C4', 'D4', 'E4'])[0], 'D7sus2/C');
});

test('chord tones are listed by degree unless pitch order is requested', () => {
  const ninth = a.detectNotes(['C3', 'E3', 'G3', 'Bb3', 'D4'])[0];
  assert.deepEqual(ninth.notes, ['C', 'E', 'G', 'Bb', 'D']);
  assert.deepEqual(ninth.intervals, ['R', '3', '5', 'b7', '9']);
  assert.equal(ninth.explanation, 'C9: R, 3, 5, b7, 9 present.');
  assert.equal(
    a.detectNotes(['C3', 'E3', 'G3', 'B3', 'F4'])[0].explanation,
    'Cmaj11: R, 3, 5, 7, 11 present; 9 omitted.',
  );
  const byPitch = a.detectNotes(['C3', 'E3', 'G3', 'Bb3', 'D4'], { order: 'pitch' })[0];
  assert.deepEqual(byPitch.notes, ['C', 'D', 'E', 'G', 'Bb']);
  assert.deepEqual(a.parseChord('Cm11').notes, ['C', 'Eb', 'G', 'Bb', 'D', 'F']);
  assert.deepEqual(new ChordAnalyzer({ order: 'pitch' }).parseChord('Cm11').notes, ['C', 'D', 'Eb', 'F', 'G', 'Bb']);
});

test('fullName describes an omitted fifth and a bass other than the root', () => {
  assert.equal(a.detectNotes(['C4', 'E4', 'G4'])[0].fullName, 'C Major');
  assert.equal(a.detectNotes(['E3', 'G3', 'C4'])[0].fullName, 'C Major over E');
  assert.equal(a.detectNotes(['F#2', 'C4', 'E4', 'G4'])[0].fullName, 'C Major over F#');
  assert.equal(a.detectNotes(['C4', 'E4'], { allowIncomplete: true })[0].fullName, 'C Major (no 5th)');
  assert.equal(a.detectNotes(['E4', 'C5'], { allowIncomplete: true })[0].fullName, 'C Major (no 5th) over E');
  assert.equal(a.detectNotes(['Bb3', 'C4', 'E4', 'G4'])[0].fullName, 'C Dominant 7th over Bb');
  assert.equal(a.parseChord('C').fullName, 'C Major');
  assert.equal(a.parseChord('C/E').fullName, 'C Major over E');
  assert.equal(a.parseChord('C/C').fullName, 'C Major');
  assert.equal(a.parseChord('C(no5)/E').fullName, 'C Major (no 5th) over E');
  assert.equal(a.parseChord('C7(no3)(no5)').fullName, 'C Dominant 7th (no 3rd, no 5th)');
  assert.equal(a.parseChord('Dm7/C').fullName, 'D Minor 7th over C');
});

test('a rootless reading explains the missing root once', () => {
  const result = a.detectNotes(['E3', 'G3', 'Bb3', 'D4'], { allowRootless: true, rootHint: 'C' })[0];
  assert.equal(result.explanation, 'C9/E: 3, 5, b7, 9 present; root inferred, not played; 3 in bass.');
  assert.deepEqual(
    result.omittedNotes.map((note) => note.interval),
    ['R'],
  );
});

test('a root hint wins the standard rootless left-hand voicings on every root', () => {
  // Semitones above the absent root: the 3-5-7-9 and 7-9-3-5 shapes, and their altered relatives.
  const shapes = [
    [4, 7, 11, 14],
    [11, 14, 16, 19],
    [3, 7, 10, 14],
    [10, 14, 15, 19],
    [4, 7, 10, 14],
    [10, 14, 16, 19],
    [4, 9, 10, 14],
    [10, 14, 16, 21],
    [4, 7, 10, 13],
    [10, 13, 16, 19],
    [4, 8, 10, 14],
    [10, 14, 16, 20],
  ];
  const roots = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  for (const [root, rootHint] of roots.entries()) {
    for (const shape of shapes) {
      const midi = shape.map((semitones) => 48 + root + semitones);
      const [top] = a.detectMidi(midi, { allowRootless: true, rootHint });
      assert.equal(top.rootPitchClass, root, `${rootHint} ${shape}: ${top.name}`);
    }
  }
  const options = { allowRootless: true, rootHint: 'G' };
  assert.equal(a.detectNotes(['F3', 'A3', 'B3', 'E4'], options)[0].name, 'G13/F');
});
