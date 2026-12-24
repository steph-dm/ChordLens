export type Accidentals = 'auto' | 'sharps' | 'flats';

export interface NoteRecord {
  name: string;
  pitchClass: number;
  /** Chord role, or null for a non-chord tone / unclassified pitch. */
  interval: string | null;
}
export interface ChordTone extends NoteRecord {
  interval: string;
}
export interface PlayedNote extends NoteRecord {
  midi: number;
  /** 1–88 piano key, or null for MIDI notes outside A0–C8. */
  key: number | null;
  octave: number;
  fullName: string;
}
export interface ParsedNote {
  letter: string;
  accidental: string;
  alteration: number;
  naturalPitch: number;
  name: string;
  pitch: number;
  letterIndex: number;
}
export interface SpellingOptions {
  /**
   * `auto` (default) spells each chord with as few accidentals as it can and
   * keeps the names given to detectNotes(); `sharps` and `flats` force one style.
   */
  accidentals?: Accidentals;
  /** Older boolean form: true is `flats`, false is `sharps`. `accidentals` wins when both are given. */
  useFlats?: boolean;
}
export interface DetectionOptions extends SpellingOptions {
  maxResults?: number;
  /** Order of chord tones: by `degree` (R 3 5 7 9 …, default) or by `pitch` above the root. */
  order?: 'pitch' | 'degree';
  ranking?: 'balanced' | 'bass' | 'simple';
  allowRootless?: boolean;
  /** Accept a chord whose only missing required tone is its perfect fifth. */
  allowIncomplete?: boolean;
  /** Number of unexpected pitch classes to tolerate, 0–2. */
  maxExtraNotes?: number;
  rootHint?: string | null;
  /** Explicit major/minor key, e.g. "Db major", "A minor", "Am". */
  key?: string | null;
  ambiguityThreshold?: number;
  /** Drop candidates scoring below this value; null (default) keeps them all. */
  minScore?: number | null;
}
export interface AnalyzerOptions extends DetectionOptions {
  /** Maximum cached pitch-set/bass matches, 0–4096; default 256. */
  cacheSize?: number;
  templates?: readonly TemplateDefinition[];
}
export interface BuilderOptions extends SpellingOptions {
  order?: 'pitch' | 'degree';
  /** Preserve supplied root spelling by default; `simplify` respells it using `accidentals`. */
  spelling?: 'preserve' | 'simplify';
}
export interface Inversion {
  /** 0 root, 1 third, 2 fifth, 3 seventh, 4 other degree, -1 non-chord bass. */
  inversion: number;
  inversionName: string;
  bassDegree: string | null;
}
export interface DetectionResult extends Inversion {
  kind: 'chord' | 'note' | 'octaves';
  name: string;
  /** Descriptive name, including an omitted fifth and a bass other than the root. */
  fullName: string;
  symbol: string;
  root: string;
  rootPitchClass: number;
  bass: string;
  bassPitchClass: number;
  bassKey: number | null;
  slash: string | null;
  /** Theoretical chord-tone names. Structured tones are in chordNotes. */
  notes: string[];
  chordNotes: ChordTone[];
  playedNotes: PlayedNote[];
  matchedNotes: PlayedNote[];
  omittedNotes: ChordTone[];
  extraNotes: PlayedNote[];
  intervals: string[];
  matchedIntervals: string[];
  /** Played pitch names with octaves, independent of the chord. */
  inputNotes: string[];
  omittedCount: number;
  matchedCount: number;
  exact: boolean;
  rootMissing: boolean;
  incomplete: boolean;
  /** Relative ranking value, never a probability or percentage. */
  score: number;
  scoreBreakdown: Record<string, number>;
  weight: number;
  rank: number;
  ambiguous: boolean;
  /** The score is too low to trust the name without other evidence. */
  weak: boolean;
  /** Distance below the top candidate's score. */
  scoreGap: number;
  explanation: string;
}
export interface IntervalAnalysis {
  name: string;
  semitones: number;
  simpleSemitones: number;
  octaves: number;
  lower: PlayedNote;
  upper: PlayedNote;
}
export interface Analysis {
  status: 'empty' | 'single-note' | 'octaves' | 'interval' | 'chord' | 'unknown';
  results: DetectionResult[];
  playedNotes: PlayedNote[];
  /** Set for two pitches, and for two pitch classes with octave doublings. */
  interval: IntervalAnalysis | null;
  ambiguous: boolean;
  /** The best candidate is a weak match. */
  weak: boolean;
  /** Top score minus runner-up score, calculated before truncation. */
  scoreGap: number | null;
  explanation: string;
}
export interface ChordDefinition extends Inversion {
  root: string;
  rootPitchClass: number;
  symbol: string;
  name: string;
  fullName: string;
  /** The template's category, or `computed` for a chord built from its name alone. */
  category: string;
  /** Chord-tone names. Structured tones are in chordNotes. */
  notes: string[];
  chordNotes: ChordTone[];
  omittedNotes: ChordTone[];
  requiredIntervals: string[];
  bass: string;
  bassPitchClass: number;
  /** The bass named after a slash, or null when the name has none. */
  slashBass: string | null;
}
export interface TemplateDefinition {
  symbol: string;
  fullName: string;
  /** Inferred from the chord's roles when omitted. */
  category?: string;
  intervals: readonly number[];
  required: readonly number[];
  labels: Readonly<Record<number, string>>;
  weight: number;
}
export interface ChordTemplate extends TemplateDefinition {
  readonly symbol: string;
  readonly fullName: string;
  readonly category: string;
  readonly weight: number;
  readonly intervals: readonly number[];
  readonly required: readonly number[];
  readonly labels: Readonly<Record<number, string>>;
}
export interface ChordType {
  symbol: string;
  displaySymbol: string;
  fullName: string;
  category: string;
  intervalCount: number;
  intervals: string[];
  requiredIntervals: string[];
}
export interface VoicingOptions {
  /** Bounds are MIDI numbers or full pitches, e.g. C3. Defaults C3–C5. */
  low?: number | string;
  high?: number | string;
  noteCount?: number;
  maxResults?: number;
  maxSpan?: number;
  maxAdjacentSpan?: number;
  rootless?: boolean;
  /** Put the root at the bottom, in any octave. */
  rootInBass?: boolean;
  /** Let a pitch class appear in more than one octave, e.g. a four-note triad. */
  allowDoubling?: boolean;
  /** Fixed bass MIDI note or full pitch. Overrides the slash bass. */
  bass?: number | string;
  /** Previous voicing, ascending or unordered; must have noteCount notes. */
  previous?: readonly (number | string)[];
}
export interface Voicing {
  name: string;
  midi: number[];
  keys: (number | null)[];
  /** Pitch names with octaves, lowest first. Structured notes are in playedNotes. */
  notes: string[];
  playedNotes: PlayedNote[];
  span: number;
  score: number;
  movement: number | null;
  omittedNotes: ChordTone[];
  bassInterval: string | null;
}
export interface KeyContext {
  tonic: string;
  mode: 'major' | 'minor';
  name: string;
  pitchClasses: number[];
  notes: string[];
  /** Key signature: sharps count up and flats count down (D major 2, F major -1). */
  signature: number;
}
export interface ProgressionOptions extends SpellingOptions {
  /** A key such as "C major"; omitted or null estimates it. */
  key?: string | null;
}
export interface ProgressionChord {
  name: string;
  root: string;
  degree: number;
  alteration: number;
  quality: 'major' | 'minor' | 'dominant' | 'diminished' | 'half-diminished' | 'augmented' | 'suspended' | 'other';
  romanNumeral: string;
  diatonic: boolean;
  harmonicCompatible: boolean;
  function: 'tonic' | 'predominant' | 'dominant' | 'secondary-dominant' | 'other';
  inversion: number;
  bassDegree: number;
  secondaryDominantOf: string | null;
}
export interface ProgressionPattern {
  name: string;
  start: number;
  end: number;
}
export interface ProgressionAnalysis {
  key: KeyContext & { source: 'provided' | 'estimated' };
  keyCandidates: (KeyContext & { score: number })[];
  chords: ProgressionChord[];
  patterns: ProgressionPattern[];
  explanation: string;
}
export interface CacheStats {
  size: number;
  capacity: number;
  hits: number;
  misses: number;
}

export class ChordAnalyzer {
  constructor(options?: AnalyzerOptions);
  accidentals: Accidentals;
  /** Older boolean view of `accidentals`: true only for `flats`. */
  useFlats: boolean;
  maxResults: number;
  readonly templates: readonly ChordTemplate[];
  /** Detect from piano keys 1–88 (middle C is 40). */
  detectKeys(keys: readonly number[], options?: DetectionOptions): DetectionResult[];
  /** Detect from MIDI note numbers 0–127 (middle C is 60). */
  detectMidi(notes: readonly number[], options?: DetectionOptions): DetectionResult[];
  /** Detect from named pitches such as "C4". */
  detectNotes(notes: readonly string[], options?: DetectionOptions): DetectionResult[];
  analyzeKeys(keys: readonly number[], options?: DetectionOptions): Analysis;
  analyzeMidi(notes: readonly number[], options?: DetectionOptions): Analysis;
  analyzeNotes(notes: readonly string[], options?: DetectionOptions): Analysis;
  /** @deprecated Use detectKeys(). This takes piano keys 1–88, not MIDI numbers. */
  detect(keys: readonly number[], options?: DetectionOptions): DetectionResult[];
  /** @deprecated Use analyzeKeys(). This takes piano keys 1–88, not MIDI numbers. */
  analyze(keys: readonly number[], options?: DetectionOptions): Analysis;
  keyToNote(key: number, options?: SpellingOptions): PlayedNote & { key: number };
  midiToNote(midi: number, options?: SpellingOptions): PlayedNote;
  noteToMidi(name: string, octave: number): number | null;
  noteToKey(name: string, octave: number): number | null;
  getChordNotes(root: string, type?: string, options?: BuilderOptions): ChordDefinition | null;
  parseChord(chord: string, options?: BuilderOptions): ChordDefinition | null;
  getChordTypes(): ChordType[];
  registerTemplate(template: TemplateDefinition): this;
  clearCache(): void;
  getCacheStats(): CacheStats;
  generateVoicings(chord: string, options?: VoicingOptions): Voicing[];
  analyzeProgression(chords: readonly (string | DetectionResult)[], options?: ProgressionOptions): ProgressionAnalysis;
}

export const CHORD_TEMPLATES: readonly ChordTemplate[];
export default ChordAnalyzer;
