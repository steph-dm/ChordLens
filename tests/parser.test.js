import test from 'node:test';
import assert from 'node:assert/strict';
import { ChordAnalyzer, CHORD_TEMPLATES } from '../chord-analyzer.js';
import { splitOmissions } from '../grammar.js';
import { normalizeSymbol, parseChordSymbol, parseChordType } from '../symbols.js';
import { inferCategory } from '../template-utils.js';

const a = new ChordAnalyzer();
const tones = (name) => a.parseChord(name)?.notes.join(' ') ?? null;

test('every catalogue symbol is its own canonical form', () => {
  for (const template of CHORD_TEMPLATES) {
    assert.equal(normalizeSymbol(template.symbol), template.symbol, template.symbol);
    assert.equal(parseChordType(template.symbol).definition, null, template.symbol);
    const chord = a.parseChord('C' + template.symbol);
    assert.equal(chord.symbol, template.symbol);
    assert.equal(chord.chordNotes.length, template.intervals.length);
  }
});

test('a parenthesised suffix may follow the root directly', () => {
  // [input, canonical name, tones]
  const rows = [
    ['C(add9)', 'Cadd9', 'C E G D'],
    ['C(maj7)', 'Cmaj7', 'C E G B'],
    ['C(sus4)', 'Csus4', 'C F G'],
    ['C(b5)', 'C(b5)', 'C E Gb'],
    ['C(#5)', 'Caug', 'C E G#'],
    ['C(9)', 'C9', 'C E G Bb D'],
    ['C7(9)', 'C9', 'C E G Bb D'],
    ['C7(13)', 'C13', 'C E G Bb D F A'],
    ['Cm(9)', 'Cm9', 'C Eb G Bb D'],
    ['Cm(maj7)', 'CmMaj7', 'C Eb G B'],
    ['C(add9)/E', 'Cadd9/E', 'C E G D'],
    ['C(no5)', 'C(no5)', 'C E'],
  ];
  for (const [input, name, expected] of rows) {
    assert.equal(a.parseChord(input)?.name, name, input);
    assert.equal(tones(input), expected, input);
  }
  for (const bad of ['C(', 'C)', 'C()', 'C((add9))', 'C(add9', 'Cadd9)', 'C(,add9)', 'C7(b9)junk']) {
    assert.equal(a.parseChord(bad), null, bad);
  }
});

test('common notation that used to be rejected now parses', () => {
  const rows = [
    ['Cmaj6', 'C6'],
    ['CM6', 'C6'],
    ['Cmi7', 'Cm7'],
    ['CMI7', 'Cm7'],
    ['Cma7', 'Cmaj7'],
    ['CMA7', 'Cmaj7'],
    ['C^7', 'Cmaj7'],
    ['C7+', 'C7#5'],
    ['C7+5', 'C7#5'],
    ['C7-5', 'C7b5'],
    ['C7-9', 'C7b9'],
    ['C7+9', 'C7#9'],
    ['C+9', 'C9#5'],
    ['C+7', 'C7#5'],
    ['Caug9', 'C9#5'],
    ['Cm7-5', 'Cm7b5'],
    ['Cdom7', 'C7'],
    ['Cdom9', 'C9'],
    ['C2', 'Cadd9'],
    ['C4', 'Csus4'],
    ['Csus9', 'C9sus4'],
    ['Csus7', 'C7sus4'],
    ['Cmaj6/9', 'C6/9'],
    ['Cmaj69', 'C6/9'],
    ['C6add9', 'C6/9'],
    ['CMadd9', 'Cadd9'],
    ['Cm/maj7', 'CmMaj7'],
    ['Cm9(maj7)', 'CmMaj9'],
    ['C7susb9', 'C7sus4b9'],
    ['C7(no3)(no5)', 'C7(no3)(no5)'],
    ['C7no3no5', 'C7(no3)(no5)'],
    ['C7(omit3,omit5)', 'C7(no3)(no5)'],
    ['C13(no9)', 'C13(no9)'],
    ['C9(no7)', 'C9(no7)'],
    ['Cmaj13(no11)', 'Cmaj13(no11)'],
    ['C13(no5th)', 'C13(no5)'],
    ['CmΔ', 'CmMaj7'],
    ['CmMaj', 'CmMaj7'],
    ['Cadd6', 'C6'],
    ['Cmadd6', 'Cm6'],
    ['C7add6', 'C7add13'],
    ['C6(maj7)', 'Cmaj7add13'],
    ['C7b6', 'C7b13'],
    ['C7(add b9)', 'C7b9'],
  ];
  for (const [input, name] of rows) assert.equal(a.parseChord(input)?.name, name, input);
  assert.equal(tones('C7(no3)(no5)'), 'C Bb');
  assert.equal(tones('C13(no9)'), 'C E G Bb F A');
  assert.equal(tones('C9(no7)'), 'C E G D');
  // An omitted degree must exist in the chord.
  for (const bad of ['C(no7)', 'C7(no9)', 'C5(no3)', 'Csus4(no3)']) assert.equal(a.parseChord(bad), null, bad);
});

test('roots are letters only: the o suffix means diminished on every root, including D', () => {
  // Solfège is not recognised, so "Do" is D + o, exactly as "Co" is C + o.
  for (const [input, name] of [
    ['Do', 'Ddim'],
    ['do', 'Ddim'],
    ['Do7', 'Ddim7'],
    ['Co', 'Cdim'],
    ['Co7', 'Cdim7'],
    ['Dbo7', 'Dbdim7'],
    ['D#o', 'D#dim'],
    ['Ddim', 'Ddim'],
    ['D°', 'Ddim'],
    ['D°7', 'Ddim7'],
    ['Ddom7', 'D7'],
    ['D(omit5)', 'D(no5)'],
    ['Domit5', 'D(no5)'],
  ]) {
    assert.equal(a.parseChord(input)?.name, name, input);
  }
  assert.deepEqual(a.parseChord('Do').notes, ['D', 'F', 'Ab']);
  // No solfège syllable is a root, and "Dom7" is not a spelling of D7.
  for (const name of ['Re', 'Mi', 'Fa7', 'Sol', 'La', 'Si', 'Ti', 'Dom7']) assert.equal(a.parseChord(name), null, name);
});

test('chord types added to the catalogue are built, named and detected', () => {
  // [symbol, tones on C, full name]
  const rows = [
    ['7b9#11', 'C E G Bb Db F#', 'Dominant 7th Flat 9 Sharp 11'],
    ['7#9#11', 'C E G Bb D# F#', 'Dominant 7th Sharp 9 Sharp 11'],
    ['13#9', 'C E G Bb D# A', 'Dominant 13th Sharp 9'],
    ['m7#5', 'C Eb G# Bb', 'Minor 7th Sharp 5'],
    ['m9b5', 'C Eb Gb Bb D', 'Half-Diminished 9th'],
    ['dimMaj7', 'C Eb Gb B', 'Diminished Major 7th'],
    ['maj7sus4', 'C F G B', 'Major 7th Suspended 4th'],
    ['mb6', 'C Eb G Ab', 'Minor Flat 6'],
    ['7alt', 'C E Gb Bb Db D# Ab', 'Altered Dominant 7th'],
  ];
  for (const [symbol, expected, fullName] of rows) {
    const chord = a.parseChord('C' + symbol);
    assert.equal(chord.notes.join(' '), expected, symbol);
    assert.equal(chord.fullName, 'C ' + fullName, symbol);
    assert.notEqual(chord.category, 'computed', symbol);
    // Played in root position with every tone, each is reported under its own name.
    const midi = chord.chordNotes.map((note) => 48 + ((note.pitchClass + 12) % 12));
    midi[0] = 36;
    const found = a
      .detectMidi(midi, { maxResults: 50 })
      .find((candidate) => candidate.symbol === symbol && candidate.root === 'C');
    assert.ok(found?.exact, `${symbol} detected`);
  }
  for (const [alias, name] of [
    ['C7(b9,#11)', 'C7b9#11'],
    ['C7(♭9, ♯11)', 'C7b9#11'],
    ['Cø9', 'Cm9b5'],
    ['Cdim(maj7)', 'CdimMaj7'],
    ['C°Δ7', 'CdimMaj7'],
    ['Cm(b6)', 'Cmb6'],
    ['Cmaddb6', 'Cmb6'],
    ['Calt', 'C7alt'],
    ['C7altered', 'C7alt'],
  ]) {
    assert.equal(a.parseChord(alias)?.name, name, alias);
  }
  assert.equal(a.detectNotes(['C3', 'E3', 'Bb3', 'Eb4', 'Ab4'])[0].name, 'C7#5#9');
  assert.equal(a.detectNotes(['C3', 'E3', 'Bb3', 'Db4', 'Eb4', 'Gb4', 'Ab4'])[0].name, 'C7alt');
});

test('rare respellings never displace the common reading of the same notes', () => {
  // Cm7#5 is Ab(add9) over C, Cmb6 is Abmaj7 over C, and a triad over a tone is its plain slash chord.
  assert.equal(a.detectNotes(['C3', 'Eb3', 'Ab3', 'Bb3'])[0].name, 'Abadd9/C');
  assert.equal(a.detectNotes(['C3', 'Eb3', 'G3', 'Ab3'])[0].name, 'Abmaj7/C');
  assert.equal(a.detectNotes(['G2', 'F3', 'A3', 'C4'])[0].name, 'G9sus4');
  assert.equal(a.detectNotes(['E3', 'F3', 'A3', 'C4'])[0].name, 'Fmaj7/E');
  // Bass-first ranking is how to ask for the root-position reading.
  assert.equal(a.detectNotes(['C3', 'Eb3', 'G3', 'Ab3'], { ranking: 'bass' })[0].name, 'Cmb6');
  assert.equal(a.detectNotes(['C3', 'Eb3', 'Ab3', 'Bb3'], { ranking: 'bass' })[0].name, 'Cm7#5');
});

test('names the catalogue does not list are computed from their parts', () => {
  const rows = [
    ['C7add13', 'C E G Bb A', 'C Dominant 7th Add 13'],
    ['C7/6', 'C E G Bb A', 'C Dominant 7th Add 13'],
    ['Cm7add11', 'C Eb G Bb F', 'C Minor 7th Add 11'],
    ['Cm7add4', 'C Eb G Bb F', 'C Minor 7th Add 11'],
    ['C13b9#11', 'C E G Bb Db F# A', 'C Dominant 13th Flat 9 Sharp 11'],
    ['Cmaj7#9', 'C E G B D#', 'C Major 7th Sharp 9'],
    ['C9b13', 'C E G Bb D Ab', 'C Dominant 9th Flat 13'],
    ['Cm11b5', 'C Eb Gb Bb D F', 'C Minor 11th Flat 5'],
    ['CmMaj11', 'C Eb G B D F', 'C Minor-Major 11th'],
    ['Cdim9', 'C Eb Gb Bbb D', 'C Diminished 9th'],
    ['Cmaj7sus2', 'C D G B', 'C Major 7th Suspended 2nd'],
    ['Csus2sus4', 'C D F G', 'C Suspended 2nd Suspended 4th'],
    ['Csus24', 'C D F G', 'C Suspended 2nd Suspended 4th'],
    ['C(b5)', 'C E Gb', 'C Major Flat 5'],
  ];
  for (const [input, expected, fullName] of rows) {
    const chord = a.parseChord(input);
    assert.equal(chord?.notes.join(' '), expected, input);
    assert.equal(chord.fullName, fullName, input);
    assert.equal(chord.category, 'computed', input);
    // The canonical name parses back to the same chord.
    assert.deepEqual(a.parseChord(chord.name).notes, chord.notes, chord.name);
    assert.ok(a.generateVoicings(input, { noteCount: chord.requiredIntervals.length }).length > 0, input);
  }
  assert.equal(a.analyzeProgression(['Dm7add11', 'G7add13', 'C6/9'], { key: 'C' }).chords[1].romanNumeral, 'V7add13');
  // Computed chords are never offered by detection, and do not enter the catalogue.
  assert.equal(a.getChordTypes().length, CHORD_TEMPLATES.length);
});

test('contradictory or unknown names are rejected rather than guessed', () => {
  const bad = [
    'Cm7#9',
    'C7b5#11',
    'C7#5b13',
    'Cm5',
    'Cmaj2',
    'Cdim6',
    'Cmsus4',
    'Cdimsus4',
    'C7alt9',
    'Cmaj7alt',
    'C79',
    'C7#6',
    'C7b4',
  ];
  bad.push('C7b9b9', 'C7(b9)(b9)', 'Csussus', 'Cadd9add9', 'C7(no5)(no5)', 'C7#5+', 'Cmaj7maj7');
  bad.push('C7b9addb9', 'C7addb9b9', 'C6#11add#11', 'Cmaj7#11(add #11)');
  for (const name of [...bad, 'Cnonsense', 'C7unknown', 'Cquartal', 'C/9', 'C7/', 'C/E/G', 'H7', '', 'N.C.']) {
    assert.equal(a.parseChord(name), null, name);
  }
  assert.throws(() => normalizeSymbol(null), TypeError);
  assert.throws(() => parseChordType(7), TypeError);
  assert.equal(parseChordType('nonsense'), null);
  assert.equal(normalizeSymbol('nonsense'), 'nonsense');
  // Very long input is rejected quickly.
  const started = performance.now();
  for (const long of [
    'C' + '('.repeat(50000),
    'C7' + '(b9)'.repeat(20000),
    'C' + 'b5#9'.repeat(20000),
    'C' + 'sus'.repeat(30000),
  ]) {
    assert.equal(a.parseChord(long), null);
  }
  assert.ok(performance.now() - started < 2000);
  // The search for a trailing omission scans the whole text in WebKit, so it must not run once per repetition.
  const { omissions, repeated } = splitOmissions('quartal' + '(no5)'.repeat(20000));
  assert.equal(repeated, true);
  assert.deepEqual(omissions, [5, 5]);
  assert.equal(splitOmissions('quartal(no7)no5').repeated, false);
});

test('sharp-five chords have one canonical form; older names are aliases', () => {
  const rows = [
    ['C7#5', 'C7#5'],
    ['Caug7', 'C7#5'],
    ['C+7', 'C7#5'],
    ['Cmaj7#5', 'Cmaj7#5'],
    ['CaugMaj7', 'Cmaj7#5'],
    ['C+M7', 'Cmaj7#5'],
    ['C9#5', 'C9#5'],
    ['Caug9', 'C9#5'],
    ['Cmaj9#5', 'Cmaj9#5'],
    ['Caugmaj9', 'Cmaj9#5'],
    ['Caug', 'Caug'],
    ['C+', 'Caug'],
  ];
  for (const [input, name] of rows) assert.equal(a.parseChord(input).name, name, input);
  assert.equal(a.detectNotes(['C4', 'E4', 'G#4', 'Bb4'])[0].name, 'C7#5');
  assert.equal(a.detectNotes(['C4', 'E4', 'G#4', 'B4'])[0].name, 'Cmaj7#5');
  const symbols = CHORD_TEMPLATES.map((template) => template.symbol);
  assert.ok(!symbols.includes('aug7') && !symbols.includes('augMaj7'));
});

test('categories describe the chord family', () => {
  const category = Object.fromEntries(a.getChordTypes().map((type) => [type.symbol, type.category]));
  const rows = {
    5: 'power',
    '': 'triad',
    m: 'triad',
    dim: 'triad',
    aug: 'triad',
    sus2: 'suspended',
    sus4: 'suspended',
    '7sus4': 'suspended',
    6: 'sixth',
    m6: 'sixth',
    '6/9': 'sixth',
    maj7: 'seventh',
    7: 'seventh',
    m7: 'seventh',
    dim7: 'seventh',
    m7b5: 'seventh',
    add9: 'added',
    madd11: 'added',
    9: 'extended',
    m11: 'extended',
    maj13: 'extended',
    '7b9': 'altered',
    '7#5': 'altered',
    '13#11': 'altered',
    '7alt': 'altered',
  };
  for (const [symbol, expected] of Object.entries(rows)) assert.equal(category[symbol], expected, symbol || 'major');
  const families = new Set(Object.values(category));
  assert.deepEqual([...families].sort(), [
    'added',
    'altered',
    'extended',
    'power',
    'seventh',
    'sixth',
    'suspended',
    'triad',
  ]);
  assert.equal(inferCategory([0, 5, 10], { 0: 'R', 5: '4', 10: 'b7' }), 'suspended');
  // An explicit category on a custom template is kept.
  const custom = new ChordAnalyzer({
    templates: [
      {
        symbol: 'quartal',
        fullName: 'Quartal',
        category: 'quartal',
        intervals: [0, 5, 10],
        required: [0, 5, 10],
        labels: { 0: 'R', 5: '4', 10: 'b7' },
        weight: 90,
      },
    ],
  });
  assert.equal(custom.getChordTypes().at(-1).category, 'quartal');
  assert.equal(custom.parseChord('Cquartal(no5)'), null);
  assert.equal(custom.parseChord('Cquartal(no7)').notes.join(' '), 'C F');
});

test('registering a template explains exactly why a symbol is refused', () => {
  const base = {
    fullName: 'Test',
    intervals: [0, 5, 10],
    required: [0, 5, 10],
    labels: { 0: 'R', 5: '4', 10: 'b7' },
    weight: 50,
  };
  const analyzer = new ChordAnalyzer();
  const refuse = (symbol, pattern) =>
    assert.throws(
      () => analyzer.registerTemplate({ ...base, symbol }),
      { name: 'RangeError', message: pattern },
      symbol,
    );
  refuse('7', /already registered/);
  refuse('piano5', /must not end in an omission/);
  refuse('quartalno5', /must not end in an omission/);
  refuse('M', /is an alias of ""/);
  refuse('add13', /is an alias of "6"/);
  refuse('min7', /already registered|alias of "m7"/);
  refuse('#quartal', /cannot be told apart from a root or bass note/);
  refuse('bquartal', /cannot be told apart from a root or bass note/);
  refuse('q/E', /cannot be told apart from a root or bass note/);
  assert.throws(() => analyzer.registerTemplate({ ...base, symbol: 'has space' }), {
    name: 'TypeError',
    message: /without spaces or parentheses/,
  });
  assert.throws(() => analyzer.registerTemplate({ ...base, symbol: 'q', fullName: ' ' }), {
    name: 'TypeError',
    message: /fullName/,
  });
  analyzer.registerTemplate({ ...base, symbol: 'quartal' });
  refuse('quartal', /already registered/);
  // A custom symbol may reuse a computed name; it then takes over that name.
  analyzer.registerTemplate({
    ...base,
    symbol: 'm7add11',
    intervals: [0, 3, 5, 10],
    required: [0, 3, 5, 10],
    labels: { 0: 'R', 3: 'b3', 5: '11', 10: 'b7' },
  });
  assert.equal(analyzer.parseChord('Cm7add4').notes.join(' '), 'C Eb Bb F');
  assert.equal(a.parseChord('Cm7add4').notes.join(' '), 'C Eb G Bb F');
});

test('the syntax-only parser keeps its contract', () => {
  assert.deepEqual(parseChordSymbol('F♯7/A♯'), {
    root: 'F#',
    rootPitchClass: 6,
    symbol: '7',
    bass: 'A#',
    bassPitchClass: 10,
    name: 'F#7/A#',
  });
  assert.equal(parseChordSymbol('C6/9').bass, null);
  assert.equal(parseChordSymbol('C7(omit5)').symbol, '7(no5)');
  assert.equal(parseChordSymbol('Cquartal').symbol, 'quartal');
  assert.equal(parseChordSymbol('Do').name, 'Ddim');
  assert.equal(parseChordSymbol(12), null);
});
