import test from 'node:test';
import assert from 'node:assert/strict';
import { ChordAnalyzer } from '../chord-analyzer.js';

// Musical regressions: each row is a set of pitches and the chord it must be
// read as. Rows are [description, pitches, expectation, analyzer].
const analyzer = new ChordAnalyzer();
const analyzerSharps = new ChordAnalyzer({ accidentals: 'sharps' });
const analyzerFlats = new ChordAnalyzer({ accidentals: 'flats' });
const analyzers = { auto: analyzer, sharps: analyzerSharps, flats: analyzerFlats };

function pianoKey(noteName, octave) {
  const key = analyzer.noteToKey(noteName, octave);
  if (key === null) throw new Error(`Invalid note: ${noteName}${octave}`);
  return key;
}

const keysOf = (pitches) => pitches.split(' ').map((pitch) => pianoKey(pitch.slice(0, -1), Number(pitch.slice(-1))));
const topName = (results) => results[0]?.name ?? null;
const topSymbol = (results) => results[0]?.symbol ?? null;
const topRoot = (results) => results[0]?.root ?? null;
const hasCandidate = (results, name) => results.some((result) => result.name === name);

// Every expectation key is compared with the best candidate; `none` expects no candidate.
function checkRows(rows) {
  for (const [description, pitches, expected, which = 'auto'] of rows) {
    const results = analyzers[which].detectKeys(keysOf(pitches));
    if (expected.none) {
      assert.equal(results.length, 0, description);
      continue;
    }
    assert.ok(results.length > 0, `${description}: no candidates`);
    for (const [field, value] of Object.entries(expected)) {
      assert.equal(results[0][field], value, `${description}: ${field}`);
    }
  }
}

test('1. Key / Note Mapping', () => {
  let note;
  note = analyzer.keyToNote(1);
  assert.ok(note.name === 'A' && note.octave === 0, 'Key 1 = A0');

  note = analyzer.keyToNote(88);
  assert.ok(note.name === 'C' && note.octave === 8, 'Key 88 = C8');

  note = analyzer.keyToNote(40);
  assert.ok(note.name === 'C' && note.octave === 4, 'Key 40 = C4 (Middle C)');

  note = analyzer.keyToNote(49);
  assert.ok(note.name === 'A' && note.octave === 4, 'Key 49 = A4');

  note = analyzerFlats.keyToNote(42);
  assert.ok(note.name === 'D' && note.octave === 4, 'Key 42 = D4 (flat mode)');

  note = analyzerFlats.keyToNote(41);
  assert.ok(note.name === 'Db' && note.octave === 4, 'Key 41 = Db4 (flat mode)');

  note = analyzer.keyToNote(41);
  assert.ok(note.name === 'C#' && note.octave === 4, 'Key 41 = C#4 (sharp mode)');

  assert.ok(analyzer.noteToKey('A', 0) === 1, 'noteToKey(A, 0) = 1');
  assert.ok(analyzer.noteToKey('C', 8) === 88, 'noteToKey(C, 8) = 88');
  assert.ok(analyzer.noteToKey('C', 4) === 40, 'noteToKey(C, 4) = 40');
  assert.ok(analyzer.noteToKey('A', 4) === 49, 'noteToKey(A, 4) = 49');

  assert.ok(analyzer.noteToKey('G', 0) === null, 'noteToKey(G, 0) out of range');
});

test('2. Basic Triads', () => {
  checkRows([
    ['C minor (C-Eb-G)', 'C4 D#4 G4', { root: 'C', symbol: 'm' }],
    ['C diminished (C-Eb-Gb)', 'C4 D#4 F#4', { root: 'C', symbol: 'dim' }],
    ['C augmented (C-E-G#)', 'C4 E4 G#4', { root: 'C', symbol: 'aug' }],
    ['C sus2 (C-D-G)', 'C4 D4 G4', { root: 'C', symbol: 'sus2' }],
    ['C sus4 (C-F-G)', 'C4 F4 G4', { root: 'C', symbol: 'sus4' }],
    ['C5 power chord (C-G)', 'C4 G4', { root: 'C', symbol: '5' }],
    ['D major (D-F#-A)', 'D4 F#4 A4', { name: 'D' }],
    ['F# minor (F#-A-C#)', 'F#3 A3 C#4', { root: 'F#', symbol: 'm' }],
    ['Bb major (Bb-D-F) flat mode', 'A#3 D4 F4', { root: 'Bb', symbol: '' }, 'flats'],
    ['Ab major (Ab-C-Eb) flat mode', 'G#3 C4 D#4', { root: 'Ab', symbol: '' }, 'flats'],
  ]);
});

test('2. Basic Triads (specific cases)', () => {
  const r = analyzer.detectKeys([pianoKey('C', 4), pianoKey('E', 4), pianoKey('G', 4)]);
  assert.ok(topName(r) === 'C', 'C major (C-E-G)');
  assert.ok(r[0].inversion === 0, 'C major root position');
});

test('3. Seventh Chords', () => {
  checkRows([
    ['Cmaj7 (C-E-G-B)', 'C4 E4 G4 B4', { root: 'C', symbol: 'maj7' }],
    ['C7 (C-E-G-Bb)', 'C4 E4 G4 A#4', { root: 'C', symbol: '7' }],
    ['Cm7 (C-Eb-G-Bb)', 'C4 D#4 G4 A#4', { root: 'C', symbol: 'm7' }],
    ['Cdim7 (C-Eb-Gb-A)', 'C4 D#4 F#4 A4', { root: 'C', symbol: 'dim7' }],
    ['Cm7b5 (C-Eb-Gb-Bb)', 'C4 D#4 F#4 A#4', { root: 'C', symbol: 'm7b5' }],
    ['CmMaj7 (C-Eb-G-B)', 'C4 D#4 G4 B4', { root: 'C', symbol: 'mMaj7' }],
    ['Cmaj7#5 (C-E-G#-B)', 'C4 E4 G#4 B4', { root: 'C', symbol: 'maj7#5' }],
    ['C7#5 (C-E-G#-Bb)', 'C4 E4 G#4 A#4', { root: 'C', symbol: '7#5' }],
    ['C7b5 (C-E-Gb-Bb)', 'C4 E4 F#4 A#4', { root: 'C', symbol: '7b5' }],
    ['C7sus4 (C-F-G-Bb)', 'C4 F4 G4 A#4', { root: 'C', symbol: '7sus4' }],
    ['C7sus2 (C-D-G-Bb)', 'C4 D4 G4 A#4', { root: 'C', symbol: '7sus2' }],
    ['Cmaj7 no 5th (C-E-B)', 'C4 E4 B4', { root: 'C', symbol: 'maj7' }],
    ['C7 no 5th (C-E-Bb)', 'C4 E4 A#4', { root: 'C', symbol: '7' }],
    ['Cm7 no 5th (C-Eb-Bb)', 'C4 D#4 A#4', { root: 'C', symbol: 'm7' }],
  ]);
});

test('4. Sixth Chords', () => {
  checkRows([
    ['C6 (C-E-G-A)', 'C4 E4 G4 A4', { root: 'C', symbol: '6' }],
    ['Cm6 (C-Eb-G-A)', 'C4 D#4 G4 A4', { root: 'C', symbol: 'm6' }],
    ['Am7 when A in bass (A-C-E-G)', 'A3 C4 E4 G4', { root: 'A', symbol: 'm7' }],
    ['C6 when C in bass (C-E-G-A)', 'C3 E4 G4 A4', { root: 'C', symbol: '6' }],
  ]);
});

test('5. Add Chords', () => {
  checkRows([
    ['Cadd9 (C-D-E-G)', 'C4 D4 E4 G4', { root: 'C', symbol: 'add9' }],
    ['Cmadd9 (C-D-Eb-G)', 'C4 D4 D#4 G4', { root: 'C', symbol: 'madd9' }],
  ]);
});

test('6. Ninth Chords', () => {
  checkRows([
    ['C9 (C-E-G-Bb-D)', 'C4 E4 G4 A#4 D5', { root: 'C', symbol: '9' }],
    ['Cmaj9 (C-E-G-B-D)', 'C4 E4 G4 B4 D5', { root: 'C', symbol: 'maj9' }],
    ['Cm9 (C-Eb-G-Bb-D)', 'C4 D#4 G4 A#4 D5', { root: 'C', symbol: 'm9' }],
    ['C7b9 (C-E-G-Bb-Db)', 'C4 E4 G4 A#4 C#5', { root: 'C', symbol: '7b9' }],
    ['C7#9 Hendrix (C-E-G-Bb-D#)', 'C4 E4 G4 A#4 D#5', { root: 'C', symbol: '7#9' }],
    ['C9 no 5th (C-E-Bb-D)', 'C4 E4 A#4 D5', { root: 'C', symbol: '9' }],
    ['C6/9 (C-E-G-A-D)', 'C4 E4 G4 A4 D5', { root: 'C', symbol: '6/9' }],
  ]);
});

test('7. Eleventh Chords', () => {
  checkRows([
    ['C11 full (C-E-G-Bb-D-F)', 'C3 E4 G4 A#4 D5 F5', { root: 'C', symbol: '11' }],
    ['Cm11 (C-Eb-G-Bb-D-F)', 'C3 D#4 G4 A#4 D5 F5', { root: 'C', symbol: 'm11' }],
    ['Cmaj11 (C-E-G-B-D-F)', 'C3 E4 G4 B4 D5 F5', { root: 'C', symbol: 'maj11' }],
  ]);
});

test('7. Eleventh Chords (specific cases)', () => {
  let r;
  r = analyzer.detectKeys([pianoKey('C', 3), pianoKey('G', 4), pianoKey('A#', 4), pianoKey('D', 5), pianoKey('F', 5)]);
  assert.ok(topRoot(r) === 'C' && (topSymbol(r) === '9sus4' || topSymbol(r) === '11'), 'C11 no 3rd → C9sus4 or C11');
  assert.ok(hasCandidate(r, 'C11'), 'C11 is a candidate for C-G-Bb-D-F');

  r = analyzer.detectKeys([pianoKey('C', 3), pianoKey('D#', 4), pianoKey('A#', 4), pianoKey('F', 5)]);
  assert.ok(topName(r) === 'F7sus4/C' && hasCandidate(r, 'Cm11'), 'Cm11 shell also forms a complete F7sus4/C');
  assert.ok(
    analyzer.detectKeys([pianoKey('C', 3), pianoKey('D#', 4), pianoKey('A#', 4), pianoKey('F', 5)], {
      ranking: 'bass',
    })[0].name === 'Cm11',
    'Bass ranking preserves Cm11 shell interpretation',
  );
});

test('8. Thirteenth Chords', () => {
  checkRows([
    ['C13 full voicing', 'C3 E4 G4 A#4 D5 F5 A5', { root: 'C', symbol: '13' }],
    ['C13 minimal (C-E-Bb-A)', 'C3 E4 A#4 A5', { root: 'C', symbol: '13' }],
    ['C13 omit 5,11 (C-E-Bb-D-A)', 'C3 E4 A#4 D5 A5', { root: 'C', symbol: '13' }],
    ['Cm13 full voicing', 'C3 D#4 G4 A#4 D5 F5 A5', { root: 'C', symbol: 'm13' }],
    ['Cm13 minimal (C-Eb-Bb-A)', 'C3 D#4 A#4 A5', { root: 'C', symbol: 'm13' }],
  ]);
});

test('8. Thirteenth Chords (specific cases)', () => {
  const r = analyzer.detectKeys([pianoKey('C', 3), pianoKey('E', 4), pianoKey('B', 4), pianoKey('A', 5)]);
  assert.ok(topName(r) === 'Amadd9/C' && hasCandidate(r, 'Cmaj13'), 'Cmaj13 shell also forms a complete Amadd9/C');
  assert.ok(
    analyzer.detectKeys([pianoKey('C', 4), pianoKey('E', 4), pianoKey('B', 4), pianoKey('A', 5)], {
      ranking: 'bass',
    })[0].name === 'Cmaj13',
    'Bass ranking preserves Cmaj13 shell interpretation',
  );
});

test('9. Altered Chords', () => {
  checkRows([
    ['C7#11 (C-E-F#-G-Bb)', 'C4 E4 F#4 G4 A#4', { root: 'C', symbol: '7#11' }],
    ['C7b13 (C-E-G-Ab-Bb)', 'C4 E4 G4 G#4 A#4', { root: 'C', symbol: '7b13' }],
    ['C7#5b9 (C-E-G#-Bb-Db)', 'C4 E4 G#4 A#4 C#5', { root: 'C', symbol: '7#5b9' }],
    ['C7#5#9 (C-E-G#-Bb-D#)', 'C4 E4 G#4 A#4 D#5', { root: 'C', symbol: '7#5#9' }],
    ['C7b5b9 (C-E-Gb-Bb-Db)', 'C4 E4 F#4 A#4 C#5', { root: 'C', symbol: '7b5b9' }],
  ]);
});

test('10. Inversions', () => {
  checkRows([
    ['C/G second inversion', 'G3 C4 E4', { root: 'C', inversion: 2 }],
    ['Cmaj7/B third inversion', 'B3 C4 E4 G4', { root: 'C', symbol: 'maj7', inversion: 3 }],
    ['D major root position', 'D4 F#4 A4', { name: 'D', inversion: 0 }],
    ['D/F# first inversion', 'F#3 A3 D4', { root: 'D', inversion: 1 }],
    ['D/A second inversion', 'A3 D4 F#4', { root: 'D', inversion: 2 }],
  ]);
});

test('10. Inversions (specific cases)', () => {
  let r;
  r = analyzer.detectKeys([pianoKey('E', 3), pianoKey('G', 4), pianoKey('C', 5)]);
  assert.ok(topRoot(r) === 'C' && r[0].inversion === 1, 'C/E first inversion');
  assert.ok(r[0].slash === 'C/E', 'C/E slash notation');

  r = analyzer.detectKeys([pianoKey('C', 3), pianoKey('A', 3), pianoKey('E', 4)]);
  assert.ok(hasCandidate(r, 'Am/C') || (topRoot(r) === 'A' && r[0].bass === 'C'), 'Am/C detected');
});

test('11. Slash Chords', () => {
  const r = analyzer.detectKeys([pianoKey('F#', 3), pianoKey('C', 4), pianoKey('E', 4), pianoKey('G', 4)]);
  const slashResult = r.find((c) => c.root === 'C' && c.symbol === '' && c.bass === 'F#');
  assert.ok(slashResult !== undefined, 'C/F# slash chord detected');
});

test('12. Various Keys', () => {
  checkRows([
    ['G major', 'G4 B4 D5', { name: 'G' }],
    ['Eb major', 'D#4 G4 A#4', { root: 'Eb', symbol: '' }, 'flats'],
    ['F#m7', 'F#4 A4 C#5 E5', { root: 'F#', symbol: 'm7' }],
    ['Bbmaj7', 'A#3 D4 F4 A4', { root: 'Bb', symbol: 'maj7' }, 'flats'],
    ['E7', 'E4 G#4 B4 D5', { root: 'E', symbol: '7' }],
    ['Ab dim (flat mode)', 'G#4 B4 D5', { root: 'Ab', symbol: 'dim' }, 'flats'],
  ]);
});

test('13. Symmetrical Chords', () => {
  checkRows([
    ['C aug (C in bass)', 'C4 E4 G#4', { root: 'C', symbol: 'aug' }],
    ['E aug (E in bass)', 'E3 G#3 C4', { root: 'E', symbol: 'aug' }],
    ['Cdim7 (C in bass)', 'C4 D#4 F#4 A4', { root: 'C', symbol: 'dim7' }],
    ['dim7 with D# in bass = root position', 'D#3 F#3 A3 C4', { symbol: 'dim7', inversion: 0 }],
  ]);
});

test('14. Note Spelling', () => {
  let r;
  r = analyzer.getChordNotes('C', 'maj7');
  assert.ok(r !== null, 'getChordNotes returns result for Cmaj7');
  assert.ok(r.notes.join('-') === 'C-E-G-B', 'Cmaj7 notes = C-E-G-B');

  r = analyzer.getChordNotes('C', 'm');
  assert.ok(r.notes.join('-') === 'C-Eb-G', 'Cm notes = C-Eb-G');

  r = analyzer.getChordNotes('F#', 'maj7');
  assert.ok(r.notes.join('-') === 'F#-A#-C#-E#', 'F#maj7 notes = F#-A#-C#-E#');

  r = analyzerFlats.getChordNotes('Db', '');
  assert.ok(r.notes.join('-') === 'Db-F-Ab', 'Db major notes = Db-F-Ab');

  r = analyzer.getChordNotes('C', '7#9');
  const noteNames = r.notes;
  assert.ok(
    noteNames.includes('C') && noteNames.includes('E') && noteNames.includes('D#'),
    'C7#9 includes C, E, D# (#9)',
  );

  r = analyzer.getChordNotes('C', 'dim7');
  const dim7Notes = r.notes;
  assert.ok(dim7Notes[0] === 'C' && dim7Notes[1] === 'Eb' && dim7Notes[2] === 'Gb', 'Cdim7 spelling: C-Eb-Gb-...');
});

test('15. Edge Cases', () => {
  checkRows([
    ['Duplicate C → still C major', 'C3 C4 E4 G4', { root: 'C', symbol: '' }],
    ['Wide voicing C major', 'C2 E4 G5', { root: 'C', symbol: '' }],
    ['Major third alone is not a complete chord', 'C4 E4', { none: true }],
  ]);
});

test('15. Edge Cases (specific cases)', () => {
  let r;
  r = analyzer.detectKeys([pianoKey('C', 4)]);
  assert.ok(r.length === 1 && r[0].root === 'C', 'Single note returns note info');

  r = analyzer.detectKeys([]);
  assert.ok(r.length === 0, 'Empty input returns empty');

  r = analyzer.detectKeys([1, 2]);
  assert.ok(r.length === 0, 'Lowest adjacent keys have no chord match');

  r = analyzer.detectKeys([87, 88]);
  assert.ok(r.length === 0, 'Highest adjacent keys have no chord match');
});

test('16. Sus Extensions', () => {
  checkRows([
    ['C9sus4 (C-D-F-G-Bb)', 'C4 D4 F4 G4 A#4', { root: 'C', symbol: '9sus4' }],
    ['C13sus4 (C-D-F-G-A-Bb)', 'C3 D4 F4 G4 A4 A#4', { root: 'C', symbol: '13sus4' }],
  ]);
});

test('17. Utility Methods', () => {
  const types = analyzer.getChordTypes();
  assert.ok(types.length > 40, `getChordTypes returns ${types.length} types (expected > 40)`);
  assert.ok(
    types.some((t) => t.symbol === 'maj7'),
    'Types include maj7',
  );
  assert.ok(
    types.some((t) => t.symbol === '13'),
    'Types include 13',
  );
  assert.ok(
    types.some((t) => t.symbol === '7#9'),
    'Types include 7#9',
  );
});

test('18. Jazz Voicings', () => {
  checkRows([
    ['Cmaj9 jazz voicing', 'C3 E3 B3 D4 G4', { root: 'C', symbol: 'maj9' }],
    ['Dm9 jazz voicing', 'D3 F3 A3 C4 E4', { root: 'D', symbol: 'm9' }],
    ['G13 shell voicing (G-B-F-E)', 'G3 B3 F4 E5', { root: 'G', symbol: '13' }],
    ['Bbmaj7#11', 'A#3 D4 F4 A4 E5', { root: 'Bb', symbol: 'maj7#11' }, 'flats'],
    ['A7b9', 'A3 C#4 E4 G4 A#4', { root: 'A', symbol: '7b9' }],
  ]);
});

test('19. Parsing and Alias Support', () => {
  let chord;
  assert.ok(analyzer.noteToKey('B♭', 3) === analyzer.noteToKey('A#', 3), 'Unicode flat parsing (B♭3 = A#3)');
  assert.ok(analyzer.noteToKey('Fx', 4) === analyzer.noteToKey('G', 4), 'Double-sharp parsing (Fx4 = G4)');
  assert.ok(analyzer.noteToKey('E𝄫', 4) === analyzer.noteToKey('D', 4), 'Double-flat parsing (E𝄫4 = D4)');

  chord = analyzer.getChordNotes('B♭', 'maj7');
  assert.ok(chord?.name === 'Bbmaj7', 'Unicode root parsing in getChordNotes');

  chord = analyzer.getChordNotes('C', 'sus');
  assert.ok(chord?.symbol === 'sus4', 'sus alias resolves to sus4');

  chord = analyzer.getChordNotes('C', 'M7');
  assert.ok(chord?.symbol === 'maj7', 'M7 alias resolves to maj7');

  chord = analyzer.getChordNotes('C', 'Δ7');
  assert.ok(chord?.symbol === 'maj7', 'Δ7 alias resolves to maj7');

  chord = analyzer.getChordNotes('C', 'major13');
  assert.ok(chord?.symbol === 'maj13', 'major13 alias resolves to maj13');

  chord = analyzer.getChordNotes('C', 'min7');
  assert.ok(chord?.symbol === 'm7', 'min7 alias resolves to m7');

  chord = analyzer.getChordNotes('C', 'ø7');
  assert.ok(chord?.symbol === 'm7b5', 'ø7 alias resolves to m7b5');

  chord = analyzer.getChordNotes('C', '°7');
  assert.ok(chord?.symbol === 'dim7', '°7 alias resolves to dim7');

  chord = analyzer.getChordNotes('C', '+');
  assert.ok(chord?.symbol === 'aug', '+ alias resolves to augmented');

  chord = analyzer.getChordNotes('C', '7♭9');
  assert.ok(chord?.symbol === '7b9', 'Unicode accidental alias resolves in chord types');
});

test('20. Theory Edge Cases', () => {
  checkRows([
    ['G#m detected in sharp mode', 'G#4 B4 D#5', { root: 'G#', symbol: 'm' }],
    ['Abm detected in flat mode', 'G#4 B4 D#5', { root: 'Ab', symbol: 'm' }, 'flats'],
    ['Db7 detected (tritone sub context)', 'C#4 F4 G#4 B4', { root: 'Db', symbol: '7' }, 'flats'],
    ['Chromatic cluster C-C#-D has no strict chord match', 'C4 C#4 D4', { none: true }],
    ['G#-C-E detects augmented', 'G#3 C4 E4', { symbol: 'aug' }],
    ['Db major detected in flat mode', 'C#4 F4 G#4', { root: 'Db', symbol: '' }, 'flats'],
    ['C13#11 detected from full voicing', 'C3 E4 F#4 G4 A4 A#4 D5', { root: 'C', symbol: '13#11' }],
    ['Minor third alone is not a complete chord', 'C4 D#4', { none: true }],
  ]);
});

test('20. Theory Edge Cases (specific cases)', () => {
  let r, chord;
  r = analyzer.getChordNotes('C', 'dim7');
  const cdim7Notes = r.notes;
  assert.ok(cdim7Notes[3] === 'Bbb', 'Cdim7 seventh note = Bbb (double flat)');

  r = analyzer.getChordNotes('F#', '7');
  assert.ok(r.notes.join('-') === 'F#-A#-C#-E', 'F#7 sharp-key spelling: F#-A#-C#-E');

  r = analyzerFlats.getChordNotes('Bb', '7');
  assert.ok(r.notes.join('-') === 'Bb-D-F-Ab', 'Bb7 flat-key spelling: Bb-D-F-Ab');

  r = analyzer.detectKeys([
    pianoKey('C', 4),
    pianoKey('D', 4),
    pianoKey('E', 4),
    pianoKey('F', 4),
    pianoKey('G', 4),
    pianoKey('A', 4),
    pianoKey('B', 4),
  ]);
  assert.ok(r.length > 0, 'All white keys C-B returns candidates without crash');

  assert.ok(analyzer.noteToKey('D', 4) === 42, 'noteToKey(D, 4) = 42');
  const note = analyzer.keyToNote(42);
  assert.ok(note.name === 'D' && note.octave === 4, 'keyToNote(42) = D4');

  r = analyzerFlats.getChordNotes('Gb', '');
  assert.ok(r.notes.join('-') === 'Gb-Bb-Db', 'Gb major notes = Gb-Bb-Db');

  r = analyzer.detectKeys([pianoKey('A#', 3), pianoKey('C', 4), pianoKey('E', 4), pianoKey('G', 4)]);
  assert.ok(
    r.some((c) => c.name === 'C/Bb' && c.inversion === -1),
    'Non-chord slash bass is spelled relative to the root',
  );
  r = analyzerSharps.detectKeys([pianoKey('A#', 3), pianoKey('C', 4), pianoKey('E', 4), pianoKey('G', 4)]);
  assert.ok(
    r.some((c) => c.name === 'C/A#' && c.inversion === -1),
    'Non-chord slash bass follows an explicit sharps preference',
  );

  r = analyzer.detectKeys([pianoKey('C', 2), pianoKey('C', 5)]);
  assert.ok(
    r.length === 1 && r[0].kind === 'octaves' && r[0].playedNotes.length === 2,
    'Octaves retain both played pitches',
  );

  chord = analyzer.getChordNotes('C', '-7');
  assert.ok(chord?.symbol === 'm7', "'-7' alias resolves to m7");

  chord = analyzer.getChordNotes('C', 'ø');
  assert.ok(chord?.symbol === 'm7b5', "'ø' alias resolves to m7b5");

  r = analyzer.getChordNotes('E', 'maj7');
  assert.ok(r.notes.join('-') === 'E-G#-B-D#', 'Emaj7 spelling = E-G#-B-D#');

  r = analyzer.detectKeys([pianoKey('C', 4), pianoKey('E', 4), pianoKey('G', 4)], { maxResults: 1 });
  assert.ok(r.length === 1, 'maxResults=1 returns exactly 1 result');

  r = analyzer.detectKeys([40, 40, 44, 47]);
  assert.ok(topRoot(r) === 'C' && topSymbol(r) === '', 'Duplicate keys still detect C major');
});
