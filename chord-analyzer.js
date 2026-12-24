import { LruCache } from './cache.js';
import { formatCandidates, noteRecords, singlePitchResult, summarize } from './format.js';
import { analyzeHarmony, parseKey } from './harmony.js';
import { findCandidates } from './match.js';
import { midiToNote, noteToMidi, parseInterval, parseNote, parsePitch } from './notes.js';
import { accidentalPreference, boolean, choice, defined, integer, objectOptions } from './options.js';
import { inversionInfo, keyMasks } from './score.js';
import { chooseRootName, plainName } from './spelling.js';
import {
  normalizeSymbol,
  omissionSuffix,
  omissionWords,
  parseChordSymbol,
  parseChordType,
  splitOmissions,
} from './grammar.js';
import { compileTemplate, templateInternals } from './template-utils.js';
import { TEMPLATES } from './templates.js';
import { createVoicings } from './voicings.js';

const DEFAULTS = Object.freeze({
  accidentals: 'auto',
  maxResults: 10,
  order: 'degree',
  ranking: 'balanced',
  allowRootless: false,
  allowIncomplete: false,
  maxExtraNotes: 0,
  rootHint: null,
  key: null,
  ambiguityThreshold: 6,
  minScore: null,
});
// `useFlats` is the older boolean form of `accidentals`.
const DETECT_OPTIONS = [...Object.keys(DEFAULTS), 'useFlats'];
const BUILDER_OPTIONS = ['accidentals', 'useFlats', 'order', 'spelling'];
const SPELLING_OPTIONS = ['accidentals', 'useFlats'];
const BUILT_IN = TEMPLATES.map(templateInternals);
const COMPUTED_LIMIT = 256;
const KEY_CACHE_LIMIT = 32;
const INPUT = Object.freeze({
  keys: {
    label: 'Piano key',
    min: 1,
    max: 88,
    offset: 20,
    hint: 'use detectMidi() for MIDI numbers or detectNotes() for names',
  },
  midi: { label: 'MIDI note', min: 0, max: 127, offset: 0, hint: 'use detectNotes() for names such as "C4"' },
});

/** Validate detection options over a set of defaults and return the merged values. */
function detectionOptions(options, defaults) {
  objectOptions(options, DETECT_OPTIONS);
  const merged = { ...defaults, ...defined(options), accidentals: accidentalPreference(options, defaults.accidentals) };
  delete merged.useFlats;
  integer(merged.maxResults, 'maxResults', 0);
  integer(merged.maxExtraNotes, 'maxExtraNotes', 0, 2);
  integer(merged.ambiguityThreshold, 'ambiguityThreshold', 0, 100);
  boolean(merged.allowRootless, 'allowRootless');
  boolean(merged.allowIncomplete, 'allowIncomplete');
  choice(merged.order, 'order', ['pitch', 'degree']);
  choice(merged.ranking, 'ranking', ['balanced', 'bass', 'simple']);
  if (merged.minScore !== null && !Number.isFinite(merged.minScore))
    throw new RangeError('minScore must be a number or null');
  if (merged.rootHint !== null && !parseNote(merged.rootHint))
    throw new RangeError('rootHint must be a note name or null');
  if (merged.key !== null && typeof merged.key !== 'string')
    throw new TypeError('key must be a string such as "C major", or null');
  return merged;
}

function builderOptions(options, defaults) {
  objectOptions(options, BUILDER_OPTIONS);
  return {
    accidentals: accidentalPreference(options, defaults.accidentals),
    order: choice(options.order === undefined ? defaults.order : options.order, 'order', ['pitch', 'degree']),
    spelling: choice(options.spelling === undefined ? 'preserve' : options.spelling, 'spelling', [
      'preserve',
      'simplify',
    ]),
  };
}

/** Convert one of the three input formats to sorted, distinct MIDI numbers. */
function readInput(values, format) {
  if (!Array.isArray(values)) throw new TypeError('Notes must be an array');
  const names = new Map();
  const midi = Array.from(values, (value) => {
    if (format === 'notes') {
      const note = parsePitch(value);
      if (!note) {
        const hint =
          typeof value === 'number' ? ' (use detectMidi() for MIDI numbers or detectKeys() for piano keys)' : '';
        throw new RangeError(`Invalid note with octave: ${String(value)}${hint}`);
      }
      if (!names.has(note.pitchClass)) names.set(note.pitchClass, new Set());
      names.get(note.pitchClass).add(note.name);
      return note.midi;
    }
    const { label, min, max, offset, hint } = INPUT[format];
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      const received = typeof value === 'string' ? `"${value}"` : String(value);
      throw new RangeError(`${label} must be an integer from ${min} to ${max}; received ${received} (${hint})`);
    }
    return value + offset;
  });
  // Keep the caller's spelling of a pitch class when they used only one.
  const spelled = new Map();
  for (const [pitchClass, used] of names) {
    if (used.size === 1) spelled.set(pitchClass, [...used][0]);
  }
  return { midi: [...new Set(midi)].sort((a, b) => a - b), spelled };
}

export class ChordAnalyzer {
  #defaults;
  #templates = [...BUILT_IN];
  #bySymbol = new Map(BUILT_IN.map((t) => [t.symbol, t]));
  #computed = new Map();
  #keys = new Map();
  #cache;

  constructor(options = {}) {
    objectOptions(options, [...DETECT_OPTIONS, 'cacheSize', 'templates']);
    const { cacheSize = 256, templates = [], ...defaults } = options;
    this.#cache = new LruCache(integer(cacheSize, 'cacheSize', 0, 4096));
    this.#defaults = detectionOptions(defaults, DEFAULTS);
    if (this.#defaults.key !== null) this.#key(this.#defaults.key);
    if (!Array.isArray(templates)) throw new TypeError('templates must be an array');
    for (const template of templates) this.registerTemplate(template);
  }

  get accidentals() {
    return this.#defaults.accidentals;
  }
  set accidentals(value) {
    this.#defaults.accidentals = choice(value, 'accidentals', ['auto', 'sharps', 'flats']);
  }
  get useFlats() {
    return this.#defaults.accidentals === 'flats';
  }
  set useFlats(value) {
    this.#defaults.accidentals = boolean(value, 'useFlats') ? 'flats' : 'sharps';
  }
  get maxResults() {
    return this.#defaults.maxResults;
  }
  set maxResults(value) {
    this.#defaults.maxResults = integer(value, 'maxResults', 0);
  }
  get templates() {
    return Object.freeze(this.#templates.map((t) => t.template));
  }

  registerTemplate(definition) {
    const template = compileTemplate(definition);
    const { symbol } = template;
    if (this.#bySymbol.has(symbol)) throw new RangeError(`Template symbol "${symbol}" is already registered`);
    if (splitOmissions(symbol).omissions.length) {
      throw new RangeError(`Template symbol "${symbol}" must not end in an omission such as no5`);
    }
    const canonical = normalizeSymbol(symbol);
    if (canonical !== symbol) {
      throw new RangeError(
        `Template symbol "${symbol}" is an alias of "${canonical}"; register a symbol that is not already a chord name`,
      );
    }
    if (parseChordSymbol('C' + symbol)?.symbol !== symbol) {
      throw new RangeError(
        `Template symbol "${symbol}" cannot be told apart from a root or bass note when it follows one`,
      );
    }
    const t = templateInternals(template);
    this.#templates.push(t);
    this.#bySymbol.set(symbol, t);
    this.#computed.clear();
    this.clearCache();
    return this;
  }

  clearCache() {
    this.#cache.clear();
  }
  getCacheStats() {
    return this.#cache.stats();
  }

  detectKeys(keys, options = {}) {
    return this.#detect(readInput(keys, 'keys'), this.#options(options));
  }
  detectMidi(notes, options = {}) {
    return this.#detect(readInput(notes, 'midi'), this.#options(options));
  }
  detectNotes(notes, options = {}) {
    return this.#detect(readInput(notes, 'notes'), this.#options(options));
  }
  analyzeKeys(keys, options = {}) {
    return this.#analyze(readInput(keys, 'keys'), this.#options(options));
  }
  analyzeMidi(notes, options = {}) {
    return this.#analyze(readInput(notes, 'midi'), this.#options(options));
  }
  analyzeNotes(notes, options = {}) {
    return this.#analyze(readInput(notes, 'notes'), this.#options(options));
  }
  /** @deprecated Use detectKeys(); this takes piano keys 1–88, not MIDI numbers. */
  detect(keys, options = {}) {
    return this.detectKeys(keys, options);
  }
  /** @deprecated Use analyzeKeys(); this takes piano keys 1–88, not MIDI numbers. */
  analyze(keys, options = {}) {
    return this.analyzeKeys(keys, options);
  }

  // Per-call options plus the values derived from them once: hint, key and key masks.
  #options(options) {
    const merged = detectionOptions(options, this.#defaults);
    merged.hint = merged.rootHint === null ? null : parseNote(merged.rootHint);
    merged.context = merged.key === null ? null : this.#key(merged.key);
    merged.keyMasks = merged.context?.masks ?? null;
    return merged;
  }

  #key(text) {
    let key = this.#keys.get(text);
    if (!key) {
      key = parseKey(text);
      key.masks = keyMasks(key);
      if (this.#keys.size >= KEY_CACHE_LIMIT) this.#keys.clear();
      this.#keys.set(text, key);
    }
    return key;
  }

  #rank(midi, options) {
    const pitchClasses = [...new Set(midi.map((note) => note % 12))];
    const bass = pitchClasses[0];
    const mask = pitchClasses.reduce((bits, pitchClass) => bits | (1 << pitchClass), 0);
    const id = [
      mask,
      bass,
      options.ranking,
      options.allowRootless,
      options.allowIncomplete,
      options.maxExtraNotes,
      options.hint?.pitch ?? '',
      options.context?.name ?? '',
    ].join('|');
    let candidates = this.#cache.get(id);
    if (!candidates) {
      candidates = findCandidates(pitchClasses, bass, this.#templates, options);
      this.#cache.set(id, candidates);
    }
    return { candidates, bass };
  }

  #detect({ midi, spelled }, options) {
    if (!midi.length || options.maxResults === 0) return [];
    const spelling = { accidentals: options.accidentals, context: options.context, spelled };
    if (midi.every((note) => note % 12 === midi[0] % 12)) return [singlePitchResult(midi, spelling)];
    const { candidates, bass } = this.#rank(midi, options);
    return formatCandidates(candidates, midi, bass, options, spelling);
  }

  #analyze(input, options) {
    // Two results are needed to judge ambiguity even when the caller wants fewer.
    const results = this.#detect(input, { ...options, maxResults: Math.max(options.maxResults, 2) });
    const spelling = { accidentals: options.accidentals, context: options.context, spelled: input.spelled };
    return summarize(results, input.midi, options.maxResults, spelling);
  }

  #plainNote(midi, options) {
    objectOptions(options, SPELLING_OPTIONS);
    const accidentals = accidentalPreference(options, this.#defaults.accidentals);
    return midiToNote(midi, { spelling: plainName(midi % 12, { accidentals }) });
  }

  keyToNote(key, options = {}) {
    integer(key, 'Piano key', 1, 88);
    return this.#plainNote(key + 20, options);
  }
  midiToNote(midi, options = {}) {
    integer(midi, 'MIDI note', 0, 127);
    return this.#plainNote(midi, options);
  }
  noteToMidi(name, octave) {
    return noteToMidi(name, octave);
  }
  noteToKey(name, octave) {
    const midi = noteToMidi(name, octave);
    return midi !== null && midi >= 21 && midi <= 108 ? midi - 20 : null;
  }

  // Find the template for a chord type: a registered symbol, a name the grammar
  // maps to one, or a chord built from the name's parts.
  #resolveType(type) {
    const split = splitOmissions(type);
    if (split.repeated) return null;
    const registered = this.#bySymbol.get(split.symbol);
    if (registered) return { t: registered, omissions: split.omissions };
    const parsed = parseChordType(type);
    if (!parsed) return null;
    let t = this.#bySymbol.get(parsed.symbol) ?? this.#computed.get(parsed.symbol);
    if (!t && parsed.definition) {
      t = templateInternals(compileTemplate({ ...parsed.definition, category: 'computed' }, { allowAnySymbol: true }));
      if (this.#computed.size >= COMPUTED_LIMIT) this.#computed.clear();
      this.#computed.set(parsed.symbol, t);
    }
    return t ? { t, omissions: parsed.omissions } : null;
  }

  getChordNotes(root, type = '', options = {}) {
    const { accidentals, order, spelling } = builderOptions(options, this.#defaults);
    let parsed = parseNote(root);
    if (!parsed || typeof type !== 'string') return null;
    const resolved = this.#resolveType(type);
    if (!resolved) return null;
    const { t, omissions } = resolved;
    if (spelling === 'simplify') parsed = parseNote(chooseRootName(parsed.pitch, t, { accidentals }));
    const allNotes = noteRecords(parsed, t, order);
    const degree = (label) => parseInterval(label).degree;
    // Every omitted degree must name a tone the chord actually has.
    if (omissions.some((omitted) => !allNotes.some((note) => degree(note.interval) === omitted))) return null;
    const chordNotes = allNotes.filter((note) => !omissions.includes(degree(note.interval)));
    const symbol = t.symbol + omissionSuffix(omissions);
    return {
      root: parsed.name,
      rootPitchClass: parsed.pitch,
      symbol,
      name: parsed.name + symbol,
      fullName: parsed.name + ' ' + t.template.fullName + omissionWords(omissions),
      category: t.template.category,
      notes: chordNotes.map((note) => note.name),
      chordNotes,
      omittedNotes: allNotes.filter((note) => omissions.includes(degree(note.interval))),
      requiredIntervals: t.template.required
        .map((iv) => t.labels[iv])
        .filter((label) => !omissions.includes(degree(label))),
      bass: parsed.name,
      bassPitchClass: parsed.pitch,
      slashBass: null,
      ...inversionInfo('R', false),
    };
  }

  parseChord(value, options = {}) {
    const builder = builderOptions(options, this.#defaults);
    const parsed = parseChordSymbol(value);
    if (!parsed) return null;
    const chord = this.getChordNotes(parsed.root, parsed.symbol, options);
    if (!chord || parsed.bass === null) return chord;
    const bassNote = chord.chordNotes.find((note) => note.pitchClass === parsed.bassPitchClass);
    const simplified = bassNote?.name ?? plainName(parsed.bassPitchClass, { accidentals: builder.accidentals });
    chord.bass = builder.spelling === 'simplify' ? simplified : parsed.bass;
    chord.bassPitchClass = parsed.bassPitchClass;
    chord.slashBass = chord.bass;
    Object.assign(chord, inversionInfo(bassNote?.interval ?? null, !bassNote));
    chord.name += '/' + chord.bass;
    if (chord.bassPitchClass !== chord.rootPitchClass) chord.fullName += ' over ' + chord.bass;
    return chord;
  }

  getChordTypes() {
    return this.#templates.map((t) => ({
      symbol: t.symbol,
      displaySymbol: t.symbol || '(major)',
      fullName: t.template.fullName,
      category: t.template.category,
      intervalCount: t.size,
      intervals: t.degreeSorted.map((iv) => t.labels[iv]),
      requiredIntervals: t.template.required.map((iv) => t.labels[iv]),
    }));
  }

  generateVoicings(chordName, options = {}) {
    const chord = this.parseChord(chordName, { order: 'degree' });
    if (!chord) throw new RangeError(`Unsupported chord: ${String(chordName)}`);
    return createVoicings(chord, options);
  }

  analyzeProgression(chords, options = {}) {
    if (!Array.isArray(chords)) throw new TypeError('Progression must be an array');
    const parsed = Array.from(chords, (entry, index) => {
      const name = typeof entry === 'string' ? entry : entry?.kind === 'chord' ? entry.name : null;
      const chord = name === null ? null : this.parseChord(name);
      if (!chord) throw new RangeError(`Unsupported chord at progression index ${index}`);
      return chord;
    });
    return analyzeHarmony(parsed, options, { accidentals: this.#defaults.accidentals });
  }
}

export { TEMPLATES as CHORD_TEMPLATES };
export default ChordAnalyzer;
