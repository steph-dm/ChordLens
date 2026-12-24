import test from 'node:test';
import assert from 'node:assert/strict';
import { ChordAnalyzer, CHORD_TEMPLATES } from '../chord-analyzer.js';
import { accidentalCount, parseNote } from '../notes.js';

const a = new ChordAnalyzer();
const top = (midi, options) => a.detectMidi(midi, options)[0];
const named = (notes, options) => a.detectNotes(notes, options)[0];

test('the default spelling chooses the root that needs fewer accidentals', () => {
  // [description, MIDI notes, expected name, expected chord tones]
  const rows = [
    ['B flat major, not A# C## E#', [58, 62, 65], 'Bb', ['Bb', 'D', 'F']],
    ['E flat major', [63, 67, 70], 'Eb', ['Eb', 'G', 'Bb']],
    ['A flat major seventh', [56, 60, 63, 67], 'Abmaj7', ['Ab', 'C', 'Eb', 'G']],
    ['C sharp minor, not Db Fb Ab', [61, 64, 68], 'C#m', ['C#', 'E', 'G#']],
    ['F sharp minor, not Gb Bbb Db', [66, 69, 73], 'F#m', ['F#', 'A', 'C#']],
    ['G sharp minor', [68, 71, 75], 'G#m', ['G#', 'B', 'D#']],
    ['B flat minor', [58, 61, 65], 'Bbm', ['Bb', 'Db', 'F']],
    ['F sharp dominant seventh', [54, 58, 61, 64], 'F#7', ['F#', 'A#', 'C#', 'E']],
    ['A flat dominant seventh', [56, 60, 63, 66], 'Ab7', ['Ab', 'C', 'Eb', 'Gb']],
    ['G sharp diminished', [56, 59, 62], 'G#dim', ['G#', 'B', 'D']],
    ['D flat major wins a tie', [61, 65, 68], 'Db', ['Db', 'F', 'Ab']],
    ['E flat minor wins a tie', [63, 66, 70], 'Ebm', ['Eb', 'Gb', 'Bb']],
  ];
  for (const [description, midi, name, notes] of rows) {
    const result = top(midi);
    assert.equal(result.name, name, description);
    assert.deepEqual(result.notes, notes, description);
  }
});

test('no built-in chord on any root has more accidentals than a forced style would give it', () => {
  const cost = (names) => names.reduce((sum, name) => sum + accidentalCount(name), 0);
  for (let root = 0; root < 12; root++) {
    for (const template of CHORD_TEMPLATES) {
      const midi = template.intervals.map((iv) => 48 + root + iv);
      const find = (options) =>
        a
          .detectMidi(midi, { maxResults: 100, ...options })
          .find((candidate) => candidate.rootPitchClass === root && candidate.symbol === template.symbol);
      const chosen = find({});
      for (const accidentals of ['sharps', 'flats']) {
        const forced = find({ accidentals });
        assert.ok(cost(chosen.notes) <= cost(forced.notes), `${chosen.name} against ${forced.name}`);
      }
    }
  }
});

test('explicit sharps and flats still force one style, through either option name', () => {
  assert.equal(top([58, 62, 65], { accidentals: 'sharps' }).name, 'A#');
  assert.equal(top([58, 62, 65], { useFlats: false }).name, 'A#');
  assert.equal(top([61, 64, 68], { accidentals: 'flats' }).name, 'Dbm');
  assert.equal(top([61, 64, 68], { useFlats: true }).name, 'Dbm');
  // An explicit accidentals value wins over the older boolean.
  assert.equal(top([58, 62, 65], { useFlats: false, accidentals: 'auto' }).name, 'Bb');
  assert.equal(new ChordAnalyzer({ maxResults: 4 }).maxResults, 4);
  const flats = new ChordAnalyzer({ useFlats: true });
  assert.equal(flats.accidentals, 'flats');
  assert.equal(flats.useFlats, true);
  assert.equal(flats.detectMidi([61, 64, 68])[0].name, 'Dbm');
  assert.equal(flats.detectMidi([61, 64, 68], { accidentals: 'auto' })[0].name, 'C#m');
  flats.accidentals = 'auto';
  assert.equal(flats.useFlats, false);
  assert.throws(() => {
    flats.accidentals = 'naturals';
  }, RangeError);
  assert.throws(() => top([60, 64, 67], { accidentals: 'both' }), RangeError);
  assert.equal(a.midiToNote(61).name, 'C#');
  assert.equal(a.midiToNote(61, { accidentals: 'flats' }).name, 'Db');
  assert.equal(a.keyToNote(41, { useFlats: true }).name, 'Db');
});

test('names passed to detectNotes are kept when they describe the chord coherently', () => {
  const flat = named(['Eb4', 'G4', 'Bb4']);
  assert.equal(flat.name, 'Eb');
  assert.deepEqual(flat.inputNotes, ['Eb4', 'G4', 'Bb4']);
  assert.deepEqual(
    flat.playedNotes.map((note) => note.fullName),
    ['Eb4', 'G4', 'Bb4'],
  );
  // A deliberate theoretical spelling is respected.
  const sharp = named(['A#3', 'C##4', 'E#4']);
  assert.equal(sharp.name, 'A#');
  assert.deepEqual(sharp.notes, ['A#', 'C##', 'E#']);
  assert.equal(named(['Gb3', 'Bb3', 'Db4']).name, 'Gb');
  assert.equal(named(['F#3', 'A#3', 'C#4']).name, 'F#');
  // D# G A# cannot be a spelled D sharp major (that needs F##), so it is read as E flat.
  const mixed = named(['D#4', 'G4', 'A#4']);
  assert.equal(mixed.name, 'Eb');
  assert.deepEqual(mixed.inputNotes, ['D#4', 'G4', 'A#4']);
  // Forcing a style overrides the caller's names.
  assert.equal(named(['Eb4', 'G4', 'Bb4'], { accidentals: 'sharps' }).name, 'D#');
  // Non-chord results keep the caller's names too.
  assert.equal(a.detectNotes(['Bb3'])[0].name, 'Bb3');
  assert.deepEqual(
    a.analyzeNotes(['Db4', 'Eb4', 'E4']).playedNotes.map((note) => note.name),
    ['Db', 'Eb', 'E'],
  );
});

test('a key steers the spelling of chromatic chords as well as diatonic ones', () => {
  const rows = [
    ['bVII in F major', [63, 67, 70], 'F major', 'Eb', ['Eb', 'G', 'Bb']],
    ['Neapolitan in C minor', [61, 65, 68], 'C minor', 'Db', ['Db', 'F', 'Ab']],
    ['V7 in A minor', [64, 68, 71, 74], 'A minor', 'E7', ['E', 'G#', 'B', 'D']],
    ['V7/ii in B flat major keeps C#', [57, 61, 64, 67], 'Bb major', 'A7', ['A', 'C#', 'E', 'G']],
    ['vii°/vi in C major', [56, 59, 62], 'C major', 'G#dim', ['G#', 'B', 'D']],
    ['bVI in C major', [56, 60, 63], 'C major', 'Ab', ['Ab', 'C', 'Eb']],
    ['diatonic IV in D flat major', [54, 58, 61], 'Db major', 'Gb', ['Gb', 'Bb', 'Db']],
    ['diatonic V in F sharp major', [61, 65, 68], 'F# major', 'C#', ['C#', 'E#', 'G#']],
    ['tie follows a flat key', [61, 65, 68, 71], 'Ab major', 'Db7', ['Db', 'F', 'Ab', 'Cb']],
    ['tie follows a sharp key', [61, 65, 68, 71], 'B minor', 'C#7', ['C#', 'E#', 'G#', 'B']],
  ];
  for (const [description, midi, key, name, notes] of rows) {
    const result = top(midi, { key });
    assert.equal(result.name, name, description);
    assert.deepEqual(result.notes, notes, description);
  }
  // Single notes outside the key follow its signature.
  assert.equal(a.detectMidi([61], { key: 'F major' })[0].name, 'Db4');
  assert.equal(a.detectMidi([61], { key: 'D major' })[0].name, 'C#4');
  assert.equal(a.detectMidi([70], { key: 'F major' })[0].name, 'Bb4');
});

test('a slash bass outside the chord is spelled relative to the root', () => {
  assert.equal(top([54, 60, 64, 67]).name, 'C/F#');
  assert.ok(a.detectMidi([58, 62, 66, 69]).some((candidate) => candidate.name === 'D/Bb'));
  assert.ok(a.detectMidi([49, 60, 64, 67]).some((candidate) => candidate.name === 'C/Db'));
  const result = a.detectMidi([58, 60, 64, 67], { maxResults: 20 }).find((candidate) => candidate.slash === 'C/Bb');
  assert.equal(result.inversion, -1);
  assert.equal(parseNote(result.bass).pitch, 10);
});
