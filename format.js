import { midiToNote, mod12, parseNote, spellChordNote } from './notes.js';
import { SCORING, inversionInfo } from './score.js';
import { chooseRootName, plainName, relativeName } from './spelling.js';

const SIMPLE_INTERVALS = [
  'Unison',
  'Minor 2nd',
  'Major 2nd',
  'Minor 3rd',
  'Major 3rd',
  'Perfect 4th',
  'Tritone',
  'Perfect 5th',
  'Minor 6th',
  'Major 6th',
  'Minor 7th',
  'Major 7th',
];
// Names up to two octaves; a compound tritone has no settled name without spelling.
const COMPOUND_INTERVALS = {
  12: 'Octave',
  13: 'Minor 9th',
  14: 'Major 9th',
  15: 'Minor 10th',
  16: 'Major 10th',
  17: 'Perfect 11th',
  19: 'Perfect 12th',
  20: 'Minor 13th',
  21: 'Major 13th',
  22: 'Minor 14th',
  23: 'Major 14th',
};
const tenth = (value) => Math.round(value * 10) / 10;

/** Chord tones of a template on a root, in pitch or degree order. */
export function noteRecords(root, t, order) {
  return (order === 'degree' ? t.degreeSorted : t.sorted).map((iv) => ({
    name: spellChordNote(root, t.labels[iv]),
    pitchClass: mod12(root.pitch + iv),
    interval: t.labels[iv],
  }));
}

/** Played notes with names that do not depend on any chord. */
function plainNotes(midi, spelling) {
  return midi.map((note) => midiToNote(note, { spelling: plainName(note % 12, spelling) }));
}

/**
 * The interval between two pitches, or between the bass and the nearest other
 * pitch class above it when one of the two is doubled at the octave.
 */
function intervalAnalysis(played) {
  const distinct = new Set(played.map((note) => note.pitchClass)).size;
  if (played.length !== 2 && distinct !== 2) return null;
  const lower = played[0];
  const upper = played.length === 2 ? played[1] : played.find((note) => note.pitchClass !== lower.pitchClass);
  const semitones = upper.midi - lower.midi;
  const simpleSemitones = semitones % 12;
  const octaves = Math.floor(semitones / 12);
  let name = semitones < 12 ? SIMPLE_INTERVALS[semitones] : COMPOUND_INTERVALS[semitones];
  if (!name) {
    const plural = octaves === 1 ? '' : 's';
    name =
      simpleSemitones === 0
        ? `${octaves} octaves`
        : `${SIMPLE_INTERVALS[simpleSemitones]} + ${octaves} octave${plural}`;
  }
  return { name, semitones, simpleSemitones, octaves, lower: { ...lower }, upper: { ...upper } };
}

function describe(result) {
  if (result.kind === 'note') return `Single note ${result.playedNotes[0].fullName}.`;
  if (result.kind === 'octaves') return `${result.root} played in ${result.playedNotes.length} octaves.`;
  const parts = [`${result.name}: ${result.matchedIntervals.join(', ')} present`];
  const omitted = result.omittedNotes.filter((note) => !(result.rootMissing && note.interval === 'R'));
  if (omitted.length) parts.push(`${omitted.map((note) => note.interval).join(', ')} omitted`);
  if (result.rootMissing) parts.push('root inferred, not played');
  if (result.incomplete) parts.push('possible incomplete chord');
  if (result.extraNotes.length)
    parts.push(`${result.extraNotes.map((note) => note.fullName).join(', ')} outside this chord`);
  if (result.bassDegree && result.bassDegree !== 'R') parts.push(`${result.bassDegree} in bass`);
  if (result.inversion === -1) parts.push(`non-chord bass ${result.bass}`);
  if (result.ambiguous) parts.push('another interpretation scores similarly');
  if (result.weak) parts.push('weak match');
  return parts.join('; ') + '.';
}

/** The result for input that sounds a single pitch class: one note or octaves. */
export function singlePitchResult(midi, spelling) {
  const played = plainNotes(midi, spelling);
  const [first] = played;
  const single = played.length === 1;
  const withRole = () => played.map((note) => ({ ...note, interval: 'R' }));
  const result = {
    kind: single ? 'note' : 'octaves',
    name: single ? first.fullName : first.name + ' octaves',
    fullName: single ? 'Single Note: ' + first.fullName : first.name + ' in multiple octaves',
    symbol: '',
    root: first.name,
    rootPitchClass: first.pitchClass,
    bass: first.name,
    bassPitchClass: first.pitchClass,
    bassKey: first.key,
    inversion: 0,
    inversionName: 'N/A',
    bassDegree: 'R',
    slash: null,
    notes: [first.name],
    chordNotes: [{ name: first.name, pitchClass: first.pitchClass, interval: 'R' }],
    playedNotes: withRole(),
    matchedNotes: withRole(),
    intervals: ['R'],
    matchedIntervals: ['R'],
    omittedNotes: [],
    extraNotes: [],
    inputNotes: played.map((note) => note.fullName),
    omittedCount: 0,
    matchedCount: 1,
    exact: true,
    rootMissing: false,
    incomplete: false,
    score: 0,
    scoreBreakdown: {},
    weight: 0,
    rank: 1,
    ambiguous: false,
    weak: false,
    scoreGap: 0,
  };
  result.explanation = describe(result);
  return result;
}

/**
 * Turn ranked matching candidates into public results. Spelling, octaves and
 * result count are applied here, after matching, so the cache never holds them.
 */
export function formatCandidates(ranked, midi, bass, options, spelling) {
  const candidates =
    options.minScore === null ? ranked : ranked.filter((candidate) => candidate.score >= options.minScore);
  if (!candidates.length) return [];
  const top = candidates[0].score;
  const ambiguous = candidates.length > 1 && top - candidates[1].score <= options.ambiguityThreshold;
  const inputNotes = plainNotes(midi, spelling).map((note) => note.fullName);
  const lowestKey = midi[0] >= 21 && midi[0] <= 108 ? midi[0] - 20 : null;

  return candidates.slice(0, options.maxResults).map((candidate, index) => {
    const { t, match } = candidate;
    const hinted = options.hint?.pitch === candidate.root;
    const root = parseNote(hinted ? options.hint.name : chooseRootName(candidate.root, t, spelling));
    const chordNotes = noteRecords(root, t, options.order);
    const tones = new Map(chordNotes.map((note) => [note.pitchClass, note]));
    const nameOf = (pitchClass) => tones.get(pitchClass)?.name ?? relativeName(root, pitchClass, spelling);
    const relative = (note) => mod12(note.pitchClass - candidate.root);
    const bassTone = tones.get(bass);
    const bassName = nameOf(bass);
    const playedNotes = midi.map((note) => ({
      ...midiToNote(note, { spelling: nameOf(note % 12) }),
      interval: tones.get(note % 12)?.interval ?? null,
    }));
    const omitted = (note) => (match.omittedBits & (1 << relative(note))) !== 0;
    const suffix = t.symbol + (match.incomplete ? '(no5)' : '');
    const slashName = bass !== candidate.root ? root.name + suffix + '/' + bassName : null;
    const scoreGap = tenth(top - candidate.score);
    const result = {
      kind: 'chord',
      name: slashName ?? root.name + suffix,
      fullName:
        root.name +
        ' ' +
        t.template.fullName +
        (match.incomplete ? ' (no 5th)' : '') +
        (slashName ? ' over ' + bassName : ''),
      symbol: t.symbol,
      root: root.name,
      rootPitchClass: candidate.root,
      bass: bassName,
      bassPitchClass: bass,
      bassKey: lowestKey,
      ...inversionInfo(bassTone?.interval ?? null, candidate.slash),
      slash: slashName,
      notes: chordNotes.map((note) => note.name),
      chordNotes,
      playedNotes,
      matchedNotes: playedNotes.filter((note) => note.interval !== null),
      intervals: chordNotes.map((note) => note.interval),
      matchedIntervals: chordNotes.filter((note) => !omitted(note)).map((note) => note.interval),
      omittedNotes: chordNotes.filter(omitted),
      extraNotes: playedNotes.filter((note) => match.extraBits & (1 << relative(note))),
      inputNotes: [...inputNotes],
      omittedCount: match.omittedCount,
      matchedCount: match.matchedCount,
      exact: match.exact,
      rootMissing: match.rootMissing,
      incomplete: match.incomplete,
      score: candidate.score,
      scoreBreakdown: { ...candidate.breakdown },
      weight: t.weight,
      rank: index + 1,
      ambiguous: ambiguous && scoreGap <= options.ambiguityThreshold,
      weak: candidate.score < SCORING.weakBelow,
      scoreGap,
    };
    result.explanation = describe(result);
    return result;
  });
}

/** The summary returned by the analyze methods. `results` must hold at least two candidates when they exist. */
export function summarize(results, midi, maxResults, spelling) {
  const playedNotes = plainNotes(midi, spelling);
  const interval = intervalAnalysis(playedNotes);
  const [best, runnerUp] = results;
  let status = 'unknown';
  if (!midi.length) status = 'empty';
  else if (best?.kind === 'note') status = 'single-note';
  else if (best?.kind === 'octaves') status = 'octaves';
  else if (best) status = 'chord';
  else if (interval) status = 'interval';
  let explanation = best?.explanation;
  if (!explanation) {
    if (interval) explanation = `${interval.name}; no supported chord matches.`;
    else explanation = midi.length ? 'No supported chord matches these notes.' : 'No notes are sounding.';
  }
  return {
    status,
    results: results.slice(0, maxResults),
    playedNotes,
    interval,
    ambiguous: best?.ambiguous ?? false,
    weak: best?.weak ?? false,
    scoreGap: runnerUp ? tenth(best.score - runnerUp.score) : null,
    explanation,
  };
}
