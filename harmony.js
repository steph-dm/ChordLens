import { mod12, parseNote, spellChordNote } from './notes.js';
import { accidentalPreference, objectOptions } from './options.js';
import { romanSuffix } from './grammar.js';

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const SCALE_LABELS = {
  major: ['R', '2', '3', '4', '5', '6', '7'],
  minor: ['R', '2', 'b3', '4', '5', 'b6', 'b7'],
};
const ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
// How a root outside the scale is usually numbered when its spelling does not say:
// bII, bIII, #IV, bVI, bVII in major; bII, #III, #IV, #VI, #VII in minor.
const CHROMATIC_DEGREES = {
  major: { 1: [2, -1], 3: [3, -1], 6: [4, 1], 8: [6, -1], 10: [7, -1] },
  minor: { 1: [2, -1], 4: [3, 1], 6: [4, 1], 9: [6, 1], 11: [7, 1] },
};
// Conventional key names by tonic pitch class, and the enharmonic keys that a
// chord's own spelling may select instead.
const KEY_NAMES = {
  major: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
  minor: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'],
};
const ENHARMONIC_KEYS = {
  major: { 1: 'C#', 6: 'Gb', 11: 'Cb' },
  minor: { 3: 'D#', 8: 'Ab', 10: 'A#' },
};
const KEY_ESTIMATE = Object.freeze({
  toneInKey: 2,
  raisedLeadingTone: 1,
  toneOutOfKey: -4,
  tonicChord: 4,
  tonicFirst: 4,
  tonicLast: 6,
  dominantSeventh: 6,
  cadence: 6,
});

export function parseKey(value) {
  if (typeof value !== 'string') throw new TypeError('Key must be a string such as C major or A minor');
  const invalid = () => new RangeError(`Invalid key: ${value}`);
  // The tonic is case-sensitive about its accidental, so "BB" is not B flat.
  // The mode is one word: \S* rather than .* keeps long malformed input linear.
  const match = value.trim().match(/^([A-Ga-g](?:[#♯]+|[b♭]+)?)\s*(\S*)$/u);
  const tonic = match && parseNote(match[1]);
  if (!tonic) throw invalid();
  let mode;
  if (match[2] === '' || match[2] === 'M') mode = 'major';
  else if (match[2] === 'm') mode = 'minor';
  else if (/^(?:major|maj)$/i.test(match[2])) mode = 'major';
  else if (/^(?:minor|min)$/i.test(match[2])) mode = 'minor';
  else throw invalid();
  const notes = SCALE_LABELS[mode].map((label) => spellChordNote(tonic, label));
  const pitchClasses = SCALES[mode].map((iv) => mod12(tonic.pitch + iv));
  // Sharps count up and flats count down: D major is 2, F major is -1.
  const signature = notes.reduce((sum, note) => sum + parseNote(note).alteration, 0);
  return { tonic: tonic.name, mode, name: `${tonic.name} ${mode}`, pitchClasses, notes, signature };
}

function degreeInfo(name, key) {
  const note = parseNote(name);
  const tonic = parseNote(key.tonic);
  const scale = SCALES[key.mode];
  const semitones = mod12(note.pitch - tonic.pitch);
  // A note of the scale is that degree however it happens to be spelled.
  const index = scale.indexOf(semitones);
  if (index >= 0) return { degree: index + 1, alteration: 0 };
  const letter = (note.letterIndex - tonic.letterIndex + 7) % 7;
  let alteration = mod12(semitones - scale[letter]);
  if (alteration > 6) alteration -= 12;
  if (Math.abs(alteration) === 1) return { degree: letter + 1, alteration };
  const [degree, conventional] = CHROMATIC_DEGREES[key.mode][semitones];
  return { degree, alteration: conventional };
}

function quality(chord) {
  const roles = chord.chordNotes.map((note) => note.interval);
  const has = (role) => roles.includes(role);
  if (has('b3') && has('b5')) return has('b7') ? 'half-diminished' : 'diminished';
  if (has('b3')) return 'minor';
  if (has('3') && has('b7')) return 'dominant';
  if (has('3') && has('#5')) return 'augmented';
  if (has('3')) return 'major';
  return has('2') || has('4') ? 'suspended' : 'other';
}

const accidentals = (alteration) => (alteration < 0 ? 'b'.repeat(-alteration) : '#'.repeat(alteration));

function numeral(degree, alteration, chordQuality) {
  const lower = ['minor', 'diminished', 'half-diminished'].includes(chordQuality);
  const mark = { diminished: '°', 'half-diminished': 'ø', augmented: '+' }[chordQuality] ?? '';
  return accidentals(alteration) + (lower ? ROMANS[degree - 1].toLowerCase() : ROMANS[degree - 1]) + mark;
}

function roman(chord, key) {
  const { degree, alteration } = degreeInfo(chord.root, key);
  const chordQuality = quality(chord);
  const tonicPitch = parseNote(key.tonic).pitch;
  // In minor, the diminished chord on the raised leading tone is written vii°.
  const leadingTone = key.mode === 'minor' && degree === 7 && alteration === 1 && chordQuality === 'diminished';
  // The numeral already shows the fifth of ø and + chords.
  const drop = { 'half-diminished': 'b5', augmented: '#5' }[chordQuality] ?? null;
  const diatonic = chord.chordNotes.every((note) => key.pitchClasses.includes(note.pitchClass));
  const harmonic = new Set([...key.pitchClasses, mod12(tonicPitch + 11)]);
  const harmonicCompatible = key.mode === 'minor' && chord.chordNotes.every((note) => harmonic.has(note.pitchClass));
  let harmonicFunction = 'other';
  if (diatonic || harmonicCompatible) {
    if ([1, 3, 6].includes(degree)) harmonicFunction = 'tonic';
    if ([2, 4].includes(degree)) harmonicFunction = 'predominant';
    if ([5, 7].includes(degree)) harmonicFunction = 'dominant';
  } else if (
    degree === 5 &&
    alteration === 0 &&
    ['dominant', 'major', 'augmented', 'suspended'].includes(chordQuality)
  ) {
    // An altered or extended V keeps its function: G7b9 and G7#5 in C.
    harmonicFunction = 'dominant';
  } else if (degree === 7 && alteration === 0 && key.mode === 'major' && chordQuality === 'diminished') {
    // So does the fully diminished seventh on the leading tone: Bdim7 in C.
    harmonicFunction = 'dominant';
  }
  return {
    name: chord.name,
    root: chord.root,
    degree,
    alteration,
    quality: chordQuality,
    romanNumeral: numeral(degree, leadingTone ? 0 : alteration, chordQuality) + romanSuffix(chord.symbol, drop),
    diatonic,
    harmonicCompatible,
    function: harmonicFunction,
    inversion: chord.inversion,
    bassDegree: degreeInfo(chord.bass, key).degree,
    secondaryDominantOf: null,
  };
}

function keyName(pitchClass, mode, chords, preference) {
  const usual = KEY_NAMES[mode][pitchClass];
  const other = ENHARMONIC_KEYS[mode][pitchClass];
  if (!other) return usual;
  const roots = chords.filter((chord) => chord.rootPitchClass === pitchClass).map((chord) => chord.root);
  if (roots.includes(other) && !roots.includes(usual)) return other;
  if (roots.includes(usual)) return usual;
  // F#/Gb major and D#/Eb minor need six accidentals either way.
  const sixEither = (mode === 'major' && pitchClass === 6) || (mode === 'minor' && pitchClass === 3);
  if (sixEither && preference !== 'auto')
    return [usual, other].find((name) => name.includes('b') === (preference === 'flats'));
  return usual;
}

function estimateKeys(chords, preference) {
  const qualities = chords.map(quality);
  const candidates = [];
  for (let pitchClass = 0; pitchClass < 12; pitchClass++) {
    for (const mode of ['major', 'minor']) {
      const scale = SCALES[mode].map((iv) => mod12(pitchClass + iv));
      const raised = mode === 'minor' ? mod12(pitchClass + 11) : null;
      const fifth = mod12(pitchClass + 7);
      const isTonic = (index) => chords[index]?.rootPitchClass === pitchClass && qualities[index] === mode;
      let score = 0;
      chords.forEach((chord, index) => {
        for (const note of chord.chordNotes) {
          if (scale.includes(note.pitchClass)) score += KEY_ESTIMATE.toneInKey;
          else score += note.pitchClass === raised ? KEY_ESTIMATE.raisedLeadingTone : KEY_ESTIMATE.toneOutOfKey;
        }
        if (isTonic(index)) {
          score += KEY_ESTIMATE.tonicChord;
          if (index === 0) score += KEY_ESTIMATE.tonicFirst;
          if (index === chords.length - 1) score += KEY_ESTIMATE.tonicLast;
        }
        if (chord.rootPitchClass === fifth) {
          if (qualities[index] === 'dominant') score += KEY_ESTIMATE.dominantSeventh;
          if (['dominant', 'major'].includes(qualities[index]) && isTonic(index + 1)) score += KEY_ESTIMATE.cadence;
        }
      });
      candidates.push({ ...parseKey(`${keyName(pitchClass, mode, chords, preference)} ${mode}`), score });
    }
  }
  return candidates.sort(
    (a, b) =>
      b.score - a.score ||
      (a.mode === b.mode ? 0 : a.mode === 'major' ? -1 : 1) ||
      Math.abs(a.signature) - Math.abs(b.signature) ||
      a.name.localeCompare(b.name),
  );
}

// A major or dominant chord from outside the key that resolves down a fifth.
function markSecondaryDominants(chords, entries, key) {
  const tonicPitch = parseNote(key.tonic).pitch;
  for (let i = 0; i < chords.length - 1; i++) {
    const chord = chords[i];
    const next = chords[i + 1];
    const entry = entries[i];
    const target = entries[i + 1];
    const roles = chord.chordNotes.map((note) => note.interval);
    const dominantShape = roles.includes('3') && !roles.includes('7');
    const inKey = entry.diatonic || entry.harmonicCompatible;
    const resolves = mod12(chord.rootPitchClass - next.rootPitchClass) === 7 && next.rootPitchClass !== tonicPitch;
    if (!dominantShape || inKey || !resolves) continue;
    if (!['major', 'minor', 'dominant', 'suspended'].includes(target.quality)) continue;
    const targetQuality = target.quality === 'minor' ? 'minor' : 'major';
    entry.secondaryDominantOf = numeral(target.degree, target.alteration, targetQuality);
    entry.romanNumeral = 'V' + romanSuffix(chord.symbol) + '/' + entry.secondaryDominantOf;
    entry.function = 'secondary-dominant';
  }
}

function findPatterns(entries, key) {
  const patterns = [];
  for (let i = 0; i < entries.length - 2; i++) {
    const [two, five, one] = entries.slice(i, i + 3);
    const degrees = two.degree === 2 && five.degree === 5 && one.degree === 1;
    const unaltered = [two, five, one].every((chord) => chord.alteration === 0);
    const qualities =
      ['minor', 'half-diminished', 'diminished'].includes(two.quality) &&
      ['dominant', 'major', 'augmented', 'suspended'].includes(five.quality) &&
      ['major', 'minor'].includes(one.quality);
    if (degrees && unaltered && qualities) {
      patterns.push({ name: key.mode === 'minor' ? 'ii–V–i' : 'ii–V–I', start: i, end: i + 2 });
    }
  }
  return patterns;
}

/**
 * Analyse parsed chords in a key. `defaults.accidentals` is the analyzer's own
 * preference, used when the caller gives none.
 */
export function analyzeHarmony(chords, options = {}, defaults = {}) {
  objectOptions(options, ['key', 'accidentals', 'useFlats']);
  const preference = accidentalPreference(options, defaults.accidentals ?? 'auto');
  const provided = options.key !== undefined && options.key !== null;
  if (!chords.length && !provided) throw new RangeError('An empty progression needs an explicit key');
  const candidates = estimateKeys(chords, preference);
  const key = provided ? parseKey(options.key) : parseKey(candidates[0].name);
  const entries = chords.map((chord) => roman(chord, key));
  markSecondaryDominants(chords, entries, key);
  const numerals = entries.map((chord) => chord.romanNumeral).join(' – ');
  const caveat = provided
    ? ''
    : ' Key estimated from chord tones, cadences and the first and last chords; other interpretations may fit.';
  return {
    key: { ...key, source: provided ? 'provided' : 'estimated' },
    keyCandidates: candidates.slice(0, 5),
    chords: entries,
    patterns: findPatterns(entries, key),
    explanation: `${numerals} in ${key.name}.${caveat}`,
  };
}
