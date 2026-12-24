import test from 'node:test';
import assert from 'node:assert/strict';
import { ChordAnalyzer } from '../chord-analyzer.js';
import { parseKey } from '../harmony.js';

const a = new ChordAnalyzer();
const numerals = (chords, options) => a.analyzeProgression(chords, options).chords.map((chord) => chord.romanNumeral);
const functions = (chords, options) => a.analyzeProgression(chords, options).chords.map((chord) => chord.function);
const keyOf = (chords, options) => a.analyzeProgression(chords, options).key.name;

test('numerals do not depend on which enharmonic spelling the chords or the key use', () => {
  const I_IV_V_I = ['I', 'IV', 'V', 'I'];
  assert.deepEqual(numerals(['Db', 'Gb', 'Ab', 'Db'], { key: 'C# major' }), I_IV_V_I);
  assert.deepEqual(numerals(['C#', 'F#', 'G#', 'C#'], { key: 'Db major' }), I_IV_V_I);
  assert.deepEqual(numerals(['A#', 'D#', 'F', 'A#'], { key: 'Bb major' }), I_IV_V_I);
  assert.deepEqual(numerals(['A#m', 'D#m', 'F', 'A#m'], { key: 'Bb minor' }), ['i', 'iv', 'V', 'i']);
  // Every chord of a major key is diatonic however it is spelled, so none is "other".
  assert.deepEqual(functions(['Db', 'Gb', 'Ab', 'Db'], { key: 'C# major' }), [
    'tonic',
    'predominant',
    'dominant',
    'tonic',
  ]);
  // Detection results can be fed straight back in.
  const detected = [
    [58, 62, 65],
    [63, 67, 70],
    [53, 57, 60],
    [58, 62, 65],
  ].map((midi) => a.detectMidi(midi, { accidentals: 'sharps' })[0]);
  assert.deepEqual(
    detected.map((chord) => chord.name),
    ['A#', 'D#', 'F', 'A#'],
  );
  assert.deepEqual(numerals(detected, { key: 'Bb major' }), I_IV_V_I);
  assert.deepEqual(numerals(detected), I_IV_V_I);
});

test('estimated keys get conventional names that agree with the chords', () => {
  // [chords, expected key, expected numerals]
  const rows = [
    [['C#m', 'A', 'B', 'C#m'], 'C# minor', ['i', 'VI', 'VII', 'i']],
    [['F#m', 'D', 'E', 'F#m'], 'F# minor', ['i', 'VI', 'VII', 'i']],
    [['F#', 'B', 'C#', 'F#'], 'F# major', ['I', 'IV', 'V', 'I']],
    [['Gb', 'Cb', 'Db', 'Gb'], 'Gb major', ['I', 'IV', 'V', 'I']],
    [['Bb', 'Eb', 'F', 'Bb'], 'Bb major', ['I', 'IV', 'V', 'I']],
    [['Eb', 'Ab', 'Bb', 'Eb'], 'Eb major', ['I', 'IV', 'V', 'I']],
    [['G#m', 'C#m', 'D#7', 'G#m'], 'G# minor', ['i', 'iv', 'V7', 'i']],
    [['D#m', 'G#m', 'A#7', 'D#m'], 'D# minor', ['i', 'iv', 'V7', 'i']],
    [['Ebm', 'Abm', 'Bb7', 'Ebm'], 'Eb minor', ['i', 'iv', 'V7', 'i']],
  ];
  for (const [chords, key, expected] of rows) {
    for (const useFlats of [undefined, true, false]) {
      const analysis = a.analyzeProgression(chords, { useFlats });
      assert.equal(analysis.key.name, key, chords.join(' '));
      assert.deepEqual(
        analysis.chords.map((chord) => chord.romanNumeral),
        expected,
        chords.join(' '),
      );
    }
  }
  // With no chord on the tonic to decide, the preference chooses between six sharps and six flats.
  for (const candidate of a.analyzeProgression(['C#7'], { accidentals: 'sharps' }).keyCandidates) {
    assert.ok(Math.abs(candidate.signature) <= 7, candidate.name);
  }
  assert.equal(keyOf(['Db7'], { accidentals: 'flats' }), 'Gb major');
  assert.equal(keyOf(['C#7'], { accidentals: 'sharps' }), 'F# major');
  // No candidate key ever needs more than seven accidentals.
  for (const chords of [
    ['A#', 'D#'],
    ['Fb', 'Cb'],
    ['B#m', 'E#m'],
  ]) {
    for (const candidate of a.analyzeProgression(chords).keyCandidates) {
      assert.ok(Math.abs(candidate.signature) <= 7, `${candidate.name} from ${chords}`);
    }
  }
});

test('chromatic roots are numbered by their spelling, with a conventional default', () => {
  const inC = (chord) => numerals([chord], { key: 'C' })[0];
  assert.equal(inC('Ab'), 'bVI');
  assert.equal(inC('G#dim'), '#v°');
  assert.equal(inC('F#dim7'), '#iv°7');
  assert.equal(inC('Gb7'), 'bV7');
  assert.equal(inC('Db'), 'bII');
  assert.equal(inC('Eb'), 'bIII');
  assert.equal(inC('Bb'), 'bVII');
  // A spelling two letters away from its degree falls back to the usual name.
  assert.equal(inC('Cb'), 'VII');
  assert.equal(inC('B#'), 'I');
  assert.equal(inC('B##'), 'bII');
  assert.equal(inC('Fbb'), 'bIII');
  assert.equal(inC('E##'), '#IV');
  assert.equal(numerals(['B##'], { key: 'A minor' })[0], '#III');
  assert.equal(numerals(['G#dim7', 'Am'], { key: 'A minor' })[0], 'vii°7');
  assert.equal(numerals(['Bb'], { key: 'A minor' })[0], 'bII');
  assert.equal(numerals(['F#dim'], { key: 'A minor' })[0], '#vi°');
});

test('diatonic major triads are not secondary dominants', () => {
  assert.deepEqual(numerals(['C', 'F', 'G', 'C'], { key: 'C' }), ['I', 'IV', 'V', 'I']);
  assert.deepEqual(functions(['C', 'F', 'G', 'C'], { key: 'C' }), ['tonic', 'predominant', 'dominant', 'tonic']);
  assert.deepEqual(numerals(['G', 'C', 'D', 'G'], { key: 'G' }), ['I', 'IV', 'V', 'I']);
  assert.deepEqual(numerals(['C6', 'F', 'G7', 'C'], { key: 'C' }), ['I6', 'IV', 'V7', 'I']);
  assert.deepEqual(numerals(['Cadd9', 'F'], { key: 'C' }), ['Iadd9', 'IV']);
  assert.deepEqual(numerals(['Am', 'G', 'C', 'F'], { key: 'A minor' }), ['i', 'VII', 'III', 'VI']);
  assert.ok(
    a
      .analyzeProgression(['C', 'F', 'G', 'C'], { key: 'C' })
      .chords.every((chord) => chord.secondaryDominantOf === null),
  );
});

test('chromatic chords resolving down a fifth are secondary dominants', () => {
  const rows = [
    [['C7', 'F', 'G7', 'C'], 'C', ['V7/IV', 'IV', 'V7', 'I'], 'IV'],
    [['A7', 'Dm', 'G7', 'C'], 'C', ['V7/ii', 'ii', 'V7', 'I'], 'ii'],
    [['D7', 'G7', 'C'], 'C', ['V7/V', 'V7', 'I'], 'V'],
    [['D', 'G', 'C'], 'C', ['V/V', 'V', 'I'], 'V'],
    [['E7', 'Am', 'Dm', 'G', 'C'], 'C', ['V7/vi', 'vi', 'ii', 'V', 'I'], 'vi'],
    [['D7', 'Gsus4', 'G', 'C'], 'C', ['V7/V', 'Vsus4', 'V', 'I'], 'V'],
    [['B7', 'Em', 'Am'], 'A minor', ['V7/v', 'v', 'i'], 'v'],
    [['Eb7', 'Ab', 'G7', 'C'], 'C', ['V7/bVI', 'bVI', 'V7', 'I'], 'bVI'],
  ];
  for (const [chords, key, expected, target] of rows) {
    const analysis = a.analyzeProgression(chords, { key });
    assert.deepEqual(
      analysis.chords.map((chord) => chord.romanNumeral),
      expected,
      chords.join(' '),
    );
    assert.equal(analysis.chords[0].secondaryDominantOf, target);
    assert.equal(analysis.chords[0].function, 'secondary-dominant');
  }
  // V of the tonic is simply V, in major and in harmonic minor.
  assert.equal(numerals(['E7', 'Am'], { key: 'A minor' })[0], 'V7');
  assert.equal(functions(['E7', 'Am'], { key: 'A minor' })[0], 'dominant');
  // A chromatic major chord that does not resolve down a fifth is left alone.
  assert.equal(numerals(['D7', 'F', 'C'], { key: 'C' })[0], 'II7');
});

test('key estimation gets common progressions right', () => {
  const rows = [
    [['C', 'Am', 'F', 'G'], 'C major'],
    [['C', 'G', 'Am', 'F'], 'C major'],
    [['C', 'F', 'G'], 'C major'],
    [['C', 'F', 'G', 'C'], 'C major'],
    [['G', 'Em', 'C', 'D'], 'G major'],
    [['Dm7', 'G7'], 'C major'],
    [['Dm7', 'G7', 'Cmaj7'], 'C major'],
    [['G7'], 'C major'],
    [['C'], 'C major'],
    [['Am'], 'A minor'],
    [['Am', 'Dm', 'E7', 'Am'], 'A minor'],
    [['Am', 'F', 'C', 'G'], 'A minor'],
    [['Bm7b5', 'E7', 'Am'], 'A minor'],
    [['Em7', 'A7', 'Dmaj7'], 'D major'],
    [['Cm', 'Fm', 'G7', 'Cm'], 'C minor'],
    [['F', 'Bb', 'C7', 'F'], 'F major'],
  ];
  for (const [chords, key] of rows) assert.equal(keyOf(chords), key, chords.join(' '));
  const analysis = a.analyzeProgression(['C', 'Am', 'F', 'G']);
  assert.deepEqual(
    analysis.chords.map((chord) => chord.romanNumeral),
    ['I', 'vi', 'IV', 'V'],
  );
  assert.equal(analysis.key.source, 'estimated');
  assert.equal(analysis.keyCandidates.length, 5);
  assert.equal(analysis.keyCandidates[0].name, 'C major');
  assert.ok(analysis.keyCandidates.every((candidate, index, all) => !index || candidate.score <= all[index - 1].score));
  // Equal scores are not settled by alphabetical order.
  const tied = a.analyzeProgression(['Dm7', 'G7']).keyCandidates;
  assert.equal(tied[0].name, 'C major');
});

test('altered and extended dominants keep their quality, function and numeral', () => {
  const rows = [
    ['G7', 'V7', 'dominant', 'dominant'],
    ['G7#5', 'V7#5', 'dominant', 'dominant'],
    ['G+7', 'V7#5', 'dominant', 'dominant'],
    ['G7#5#9', 'V7#5#9', 'dominant', 'dominant'],
    ['G9#5', 'V9#5', 'dominant', 'dominant'],
    ['G7b9', 'V7b9', 'dominant', 'dominant'],
    ['G7alt', 'V7alt', 'dominant', 'dominant'],
    ['G13', 'V13', 'dominant', 'dominant'],
    ['G7sus4', 'V7sus4', 'suspended', 'dominant'],
    ['Gaug', 'V+', 'augmented', 'dominant'],
    ['G', 'V', 'major', 'dominant'],
    ['Bdim', 'vii°', 'diminished', 'dominant'],
    ['Bdim7', 'vii°7', 'diminished', 'dominant'],
    ['Bm7b5', 'viiø7', 'half-diminished', 'dominant'],
  ];
  for (const [chord, numeral, quality, harmonicFunction] of rows) {
    const [entry] = a.analyzeProgression([chord], { key: 'C' }).chords;
    assert.equal(entry.romanNumeral, numeral, chord);
    assert.equal(entry.quality, quality, chord);
    assert.equal(entry.function, harmonicFunction, chord);
  }
  for (const five of ['G7', 'G7#5', 'G7#5#9', 'G7b9', 'G13', 'G7sus4', 'G7alt', 'G']) {
    const analysis = a.analyzeProgression(['Dm7', five, 'Cmaj7'], { key: 'C' });
    assert.deepEqual(analysis.patterns, [{ name: 'ii–V–I', start: 0, end: 2 }], five);
  }
  assert.equal(a.analyzeProgression(['Dm7b5', 'G7b9', 'Cm'], { key: 'C minor' }).patterns[0].name, 'ii–V–i');
  assert.deepEqual(a.analyzeProgression(['Dm7', 'Db7', 'Cmaj7'], { key: 'C' }).patterns, []);
});

test('numerals mark each quality once and use one style for the major seventh', () => {
  const rows = [
    ['Cmaj7', 'Imaj7'],
    ['CmMaj7', 'imaj7'],
    ['Caug', 'I+'],
    ['Cmaj7#5', 'I+maj7'],
    ['CaugMaj7', 'I+maj7'],
    ['Cmaj9#5', 'I+maj9'],
    ['Cm7b5', 'iø7'],
    ['Cm9b5', 'iø9'],
    ['Cdim', 'i°'],
    ['Cdim7', 'i°7'],
    ['CdimMaj7', 'i°maj7'],
    ['Cm6/9', 'i6/9'],
    ['Csus4', 'Isus4'],
    ['C5', 'I5'],
    ['Cm(b6)', 'i(b6)'],
    ['C(b5)', 'I(b5)'],
    ['Cm(no5)', 'i(no5)'],
    ['C7(no3)', 'I7(no3)'],
  ];
  for (const [chord, numeral] of rows) assert.equal(numerals([chord], { key: 'C' })[0], numeral, chord);
  assert.equal(numerals(['G7#5', 'C'], { key: 'C' })[0].includes('+'), false);
});

test('keys are parsed strictly and reject what they cannot read with a clear error', () => {
  for (const [text, name] of [
    ['C', 'C major'],
    ['CM', 'C major'],
    ['Cm', 'C minor'],
    ['c', 'C major'],
    ['bb', 'Bb major'],
    ['Bbm', 'Bb minor'],
    ['bm', 'B minor'],
    ['B m', 'B minor'],
    ['Cmin', 'C minor'],
    ['C MAJOR', 'C major'],
    [' f#  Minor ', 'F# minor'],
    ['C♯ minor', 'C# minor'],
    ['E♭', 'Eb major'],
  ]) {
    assert.equal(parseKey(text).name, name, text);
  }
  for (const bad of ['BB', 'AB', 'C#b', 'Cb#', 'H', '', 'C dorian', 'C harmonic minor', 'Cx', 'C major minor']) {
    assert.throws(() => parseKey(bad), { name: 'RangeError', message: `Invalid key: ${bad}` }, bad);
    assert.throws(() => a.detectMidi([60, 64, 67], { key: bad }), {
      name: 'RangeError',
      message: `Invalid key: ${bad}`,
    });
    assert.throws(() => new ChordAnalyzer({ key: bad }), RangeError);
  }
  for (const bad of [5, {}, []]) {
    assert.throws(() => parseKey(bad), TypeError);
    assert.throws(() => a.detectMidi([60, 64, 67], { key: bad }), TypeError);
  }
  // Long malformed input is rejected in linear time.
  const started = performance.now();
  assert.throws(() => parseKey('C' + ' '.repeat(100000) + 'x\ny'), RangeError);
  assert.ok(performance.now() - started < 2000);
  assert.equal(parseKey('D major').signature, 2);
  assert.equal(parseKey('F major').signature, -1);
  assert.equal(parseKey('C major').signature, 0);
  assert.equal(parseKey('Eb minor').signature, -6);
});

test('progression options follow the same rules as every other method', () => {
  // key: null means "estimate", as it means "no key" for detection.
  assert.equal(a.analyzeProgression(['C', 'F', 'G', 'C'], { key: null }).key.source, 'estimated');
  assert.equal(a.analyzeProgression(['C'], { key: undefined }).key.source, 'estimated');
  assert.throws(() => a.analyzeProgression([], { key: null }), RangeError);
  assert.throws(() => a.analyzeProgression(['C'], null), { name: 'TypeError', message: 'Options must be an object' });
  assert.throws(() => a.analyzeProgression(['C'], { nonsense: 1 }), {
    name: 'TypeError',
    message: 'Unknown option: nonsense',
  });
  assert.throws(() => a.detectMidi([60], { nonsense: 1 }), { name: 'TypeError', message: 'Unknown option: nonsense' });
  assert.throws(() => a.analyzeProgression(['C'], { useFlats: 'yes' }), TypeError);
  assert.throws(() => a.analyzeProgression(['C'], { accidentals: 'yes' }), RangeError);
  // The analyzer's own preference is the default.
  const flats = new ChordAnalyzer({ accidentals: 'flats' });
  const sharps = new ChordAnalyzer({ accidentals: 'sharps' });
  assert.equal(flats.analyzeProgression(['C#7']).key.name, 'Gb major');
  assert.equal(sharps.analyzeProgression(['Db7']).key.name, 'F# major');
  assert.equal(flats.analyzeProgression(['Db7'], { accidentals: 'sharps' }).key.name, 'F# major');
});
