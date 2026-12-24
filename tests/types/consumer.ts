import ChordAnalyzer, { CHORD_TEMPLATES } from 'chordlens';
import type {
  Accidentals,
  Analysis,
  ChordDefinition,
  ChordTone,
  DetectionResult,
  PlayedNote,
  ProgressionAnalysis,
  TemplateDefinition,
  Voicing,
} from 'chordlens';
import {
  accidentalCount,
  midiToNote,
  noteToMidi,
  parseNote,
  parsePitch,
  spellChordNote,
  NOTES_SHARP,
} from 'chordlens/notes';
import { normalizeSymbol, parseChordSymbol, parseChordType } from 'chordlens/symbols';
import { compileTemplate, TEMPLATES } from 'chordlens/templates';

const a = new ChordAnalyzer({ accidentals: 'flats', maxResults: 3, cacheSize: 20, minScore: null });
const preference: Accidentals = a.accidentals;
const result: DetectionResult | undefined = a.detectMidi([60, 64, 67] as const)[0];
const fromKeys: DetectionResult[] = a.detectKeys([40, 44, 47], { accidentals: 'auto', order: 'degree', minScore: 45 });
const analysis: Analysis = a.analyzeNotes(['E3', 'G3', 'Bb3', 'D4'], { allowRootless: true, rootHint: 'C' });
const summary: Analysis = a.analyzeKeys([40, 44, 47], { useFlats: true });
const weak: boolean = analysis.weak || (result?.weak ?? false);
const chord: ChordDefinition | null = a.parseChord('F#7/A#', { accidentals: 'sharps', spelling: 'simplify' });
const tone: ChordTone | undefined = chord?.chordNotes[0];
const names: string[] = chord?.notes ?? [];
const slashBass: string | null | undefined = chord?.slashBass;
const voicings: Voicing[] = a.generateVoicings('Cmaj9', {
  previous: ['C3', 'E3', 'B3', 'D4'],
  noteCount: 4,
  rootInBass: true,
  allowDoubling: false,
});
const pitchNames: string[] = voicings[0]?.notes ?? [];
const played: PlayedNote[] = voicings[0]?.playedNotes ?? [];
const progression: ProgressionAnalysis = a.analyzeProgression(['Dm7', 'G7', 'Cmaj7'], {
  key: null,
  accidentals: 'auto',
});
const isDominant: boolean = progression.chords[1]?.quality === 'dominant';
const signature: number = progression.key.signature;
const custom: TemplateDefinition = {
  symbol: 'quartal',
  fullName: 'Quartal',
  intervals: [0, 5, 10],
  required: [0, 5, 10],
  labels: { 0: 'R', 5: '4', 10: 'b7' },
  weight: 80,
};
a.registerTemplate(compileTemplate(custom));
parsePitch('C4')?.midi;
const parsed = parseNote('F#');
if (parsed) spellChordNote(parsed, '3');
noteToMidi('B#', 3);
accidentalCount('Bb').toFixed();
midiToNote(60, { useFlats: true, spelling: 'B#' }).fullName;
midiToNote(60, true, 'B#').fullName;
parseChordSymbol('C6/9')?.symbol;
parseChordType('7(b9,#11)')?.omissions.length;
normalizeSymbol('maj7').length;
a.keyToNote(40).key.toFixed();
a.keyToNote(40, { accidentals: 'flats' }).name;
a.noteToKey('C', 4)?.toFixed();
// Deprecated aliases still type-check.
a.detect([40, 44, 47]);
a.analyze([40, 44, 47]);
void [
  preference,
  result,
  fromKeys,
  analysis,
  summary,
  weak,
  tone,
  names,
  slashBass,
  pitchNames,
  played,
  progression,
  isDominant,
  signature,
];

// @ts-expect-error MIDI input cannot be note-name strings
a.detectMidi(['C4']);
// @ts-expect-error return may be null
a.parseChord('unknown').name;
// @ts-expect-error unsupported ranking
a.detectKeys([], { ranking: 'random' });
// @ts-expect-error unsupported accidentals value
a.detectMidi([], { accidentals: 'naturals' });
// @ts-expect-error notes are names, not objects
a.parseChord('C')!.notes[0]!.name;
// @ts-expect-error voicing notes are names, not objects
voicings[0]!.notes[0]!.fullName;
// @ts-expect-error matching internals are not part of a template
CHORD_TEMPLATES[0]!._ivBits;
// @ts-expect-error templates are immutable
CHORD_TEMPLATES[0]!.intervals.push(1);
// @ts-expect-error note-name tables are immutable
NOTES_SHARP[0] = 'broken';
// @ts-expect-error compiled template definitions are immutable
TEMPLATES[0]!.weight = 200;
// @ts-expect-error unknown option
new ChordAnalyzer({ ui: true });
// @ts-expect-error unknown voicing option
a.generateVoicings('C', { doubling: true });
// @ts-expect-error removed export
import('chordlens/notes').then((notes) => notes.spellNote);
