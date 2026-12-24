import { NOTES_FLAT, NOTES_SHARP, accidentalCount, mod12, rootName, spellChordNote } from './notes.js';

// Conventional roots when both spellings of a chord need equally many accidentals.
const MAJOR_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
// Usual spelling of a non-chord tone by its distance above the root.
const RELATIVE = ['R', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];

/** Whether a key signature uses flats or sharps; null for C major and A minor. */
function keyDirection(key) {
  return key.signature < 0 ? 'flats' : key.signature > 0 ? 'sharps' : null;
}

const diatonicName = (pitchClass, key) => key?.notes[key.pitchClasses.indexOf(pitchClass)];

/**
 * Name a pitch class that has no chord role. `spelling` carries
 * `accidentals` ('auto' | 'sharps' | 'flats'), an optional key `context`, and
 * `spelled`, the caller's own names by pitch class.
 */
export function plainName(pitchClass, { accidentals, context = null, spelled = null }) {
  if (accidentals === 'auto' && spelled?.has(pitchClass)) return spelled.get(pitchClass);
  const direction = (context && keyDirection(context)) ?? (accidentals === 'flats' ? 'flats' : 'sharps');
  return diatonicName(pitchClass, context) ?? rootName(pitchClass, direction === 'flats');
}

/** Name a pitch class that does not belong to the chord built on `root`. */
export function relativeName(root, pitchClass, spelling) {
  const { accidentals, context = null, spelled = null } = spelling;
  if (accidentals !== 'auto' || spelled?.has(pitchClass) || diatonicName(pitchClass, context)) {
    return plainName(pitchClass, spelling);
  }
  const candidate = spellChordNote(root, RELATIVE[mod12(pitchClass - root.pitch)]);
  if (accidentalCount(candidate) <= 1) return candidate;
  return rootName(pitchClass, root.alteration < 0);
}

function chordAccidentals(root, t) {
  return t.sorted.reduce((sum, iv) => sum + accidentalCount(spellChordNote(root, t.labels[iv])), 0);
}

/**
 * Choose how to spell a chord root. In order: the caller's own coherent
 * spelling, the key's spelling of a diatonic note, then whichever enharmonic
 * spells the whole chord with fewer accidentals (Bb D F rather than A# C## E#).
 */
export function chooseRootName(pitchClass, t, { accidentals, context = null, spelled = null }) {
  if (accidentals === 'auto' && spelled?.has(pitchClass)) {
    // Keep the caller's root only if their other notes agree with it: A# C## E#
    // is deliberate, while D# G A# is a sharps-only rendering of E flat major.
    const root = spelled.get(pitchClass);
    const agrees = t.sorted.every((iv) => {
      const theirs = spelled.get(mod12(pitchClass + iv));
      return theirs === undefined || theirs === spellChordNote(root, t.labels[iv]);
    });
    if (agrees) return root;
  }
  const diatonic = diatonicName(pitchClass, context);
  if (diatonic) return diatonic;
  if (accidentals !== 'auto' && !context) return rootName(pitchClass, accidentals === 'flats');
  const sharp = NOTES_SHARP[pitchClass];
  const flat = NOTES_FLAT[pitchClass];
  if (sharp === flat) return sharp;
  const difference = chordAccidentals(sharp, t) - chordAccidentals(flat, t);
  if (difference !== 0) return difference < 0 ? sharp : flat;
  const direction = (context && keyDirection(context)) ?? (accidentals === 'auto' ? null : accidentals);
  if (direction) return direction === 'flats' ? flat : sharp;
  return (t.labels[3] === 'b3' ? MINOR_ROOTS : MAJOR_ROOTS)[pitchClass];
}
