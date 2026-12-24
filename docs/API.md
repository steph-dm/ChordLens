# ChordLens API

Import `ChordAnalyzer` from `chordlens`. The default export is also `ChordAnalyzer`. The package is ESM; CommonJS callers can `require('chordlens')` on Node 20.19+ or 22.12+, or use `await import('chordlens')` from an async function. All runtime operations are synchronous and run locally.

## Input and conversion

| Method | Input | Output |
| --- | --- | --- |
| `detectKeys(keys, options?)` | Array of integer piano keys, 1–88 | Ranked `DetectionResult[]` |
| `detectMidi(notes, options?)` | Array of integer MIDI notes, 0–127 | Same result shape |
| `detectNotes(notes, options?)` | Array of full pitch strings, e.g. `Bb3`, `F#4` | Same result shape |
| `analyzeKeys`, `analyzeMidi`, `analyzeNotes` | Corresponding input format | Analysis summary and ranked results |
| `keyToNote(key, { accidentals? }?)` | Integer piano key | Structured played note |
| `midiToNote(midi, { accidentals? }?)` | Integer MIDI number | Structured played note |
| `noteToKey(name, octave)` | Note name and integer octave | Piano key, or `null` |
| `noteToMidi(name, octave)` | Note name and integer octave | MIDI number, or `null` |

`detect()` and `analyze()` are deprecated aliases of `detectKeys()` and `analyzeKeys()`. They take piano keys, not MIDI numbers.

Arrays may be unordered. Repeated identical keys are deduplicated. Octave doublings preserve their actual pitches, but matching uses distinct pitch classes and the lowest sounding note as bass. For example, `C3, E4, G5` and `C3, E3, G3` have the same harmonic candidates.

MIDI covers C−1 through G9. Piano converters cover A0 through C8. The structured `key`/`bassKey` field is `null` outside the piano range, even when the MIDI note itself is valid.

Note names support lowercase letters, ASCII/Unicode sharps and flats, `x` and the double-accidental characters, and repeated accidentals for theoretical spellings. The octave belongs to the natural letter: B♯3 is C4, and C♭4 is B3. `parsePitch()` in `chordlens/notes` parses the combined name and octave, and `midiToNote(midi, { useFlats?, spelling? })` there converts back.

## Detection options

Constructor defaults apply to every detection/analysis call. A per-call option overrides that default. `rootHint`, `key` and `minScore` accept `null`, which clears them. Unknown option names throw rather than being silently ignored.

| Option | Default | Meaning |
| --- | --- | --- |
| `accidentals` | `'auto'` | `'auto'`, `'sharps'`, or `'flats'`; see [spelling](#spelling) |
| `useFlats` | — | Older boolean form: `true` is `'flats'`, `false` is `'sharps'`; `accidentals` wins when both are given |
| `maxResults` | `10` | Nonnegative safe integer; `0` returns no candidates |
| `order` | `'degree'` | `'degree'` lists chord tones as R–3–5–7–9–11–13; `'pitch'` orders them by semitones above the root |
| `ranking` | `'balanced'` | `'balanced'`, `'bass'`, or `'simple'`; see below |
| `allowRootless` | `false` | Consider roots not present, with the safeguards below |
| `allowIncomplete` | `false` | Accept a chord whose only missing required tone is its perfect fifth |
| `maxExtraNotes` | `0` | Tolerate 0–2 unexpected pitch classes; report their played notes explicitly |
| `rootHint` | `null` | Preferred spelled root, e.g. `'C'`; strong preference, not a hard filter |
| `key` | `null` | Major/minor key, e.g. `'Db major'`, `'A minor'`, `'Am'`; aids spelling and ranking |
| `ambiguityThreshold` | `6` | Score distance, 0–100, within which competing interpretations are flagged |
| `minScore` | `null` | Drop candidates scoring below this number |

The constructor additionally accepts `cacheSize` (default 256, integer 0–4096) and `templates` (additional custom definitions). The `analyzer.accidentals` and `analyzer.maxResults` properties are writable with validation; `analyzer.useFlats` remains as a boolean view of `accidentals`.

### Spelling

With `accidentals: 'auto'`, a chord's root is chosen in this order:

1. The spelling given in `rootHint`.
2. The name passed to `detectNotes()`, when the caller's other names agree with it. `A#3 C##4 E#4` stays A♯ major; `D#4 G4 A#4` cannot be a spelled D♯ major, so it becomes E♭.
3. The key's own spelling, for a root that belongs to the key.
4. Whichever enharmonic spells the whole chord with fewer accidentals: B♭ D F rather than A♯ C𝄪 E♯, C♯m rather than D♭m, G♯dim rather than A♭dim. A tie follows the key signature, then convention.

Chord tones then follow their theoretical role above that root. Notes with no chord role, such as a slash bass, are spelled by their usual distance above the root (♭2, ♭3, ♯4, ♭6, ♭7), by the key when they belong to it, or as the caller named them.

`'sharps'` and `'flats'` use one fixed table for roots and non-chord notes, except that notes belonging to a `key` keep the key's spelling.

### Ranking and inference

`balanced` favors complete interpretations while still rewarding a root in the bass. E♭–G–C prefers Cm/E♭ over E♭6 with a missing fifth. `bass` gives the root in the bass much more weight. `simple` favors completeness and smaller chord definitions. See `scoreBreakdown` for ranking contributions; the constants are the `RANKING` and `SCORING` tables in `score.js`.

A triad over a foreign bass is read as a slash chord or a suspended chord rather than as an added-note chord with its 9th or 11th in the bass: G–F–A–C is G9sus4, and F/G ranks ahead of Fadd9/G.

With a `key`, each candidate loses points for tones outside the key and gains them for a root in the key, a root–third–fifth frame in the key, and a root on the tonic. Minor keys also accept the raised leading tone. C–E♭–G♭–A is Cdim7 by default and Adim7/C in B♭ major.

A few catalogue chords are respellings of far more common ones: Cm7♯5 is A♭add9/C, Cm♭6 is A♭maj7/C, and CdimMaj7 is B/C. Their template weights are below 20, which tells the ranking to credit them only with their own root in the bass.

Rootless inference requires at least three matched pitch classes, a played third, a played seventh, and every other required tone of the template. Thus E–G–B♭–D is primarily Em7♭5 without context; with `allowRootless: true, rootHint: 'C'`, C9/E becomes preferred. Its missing root remains explicit. A two-note guide-tone pair is reported as an interval rather than enough evidence for rootless inference.

Incomplete inference excuses a missing perfect fifth and nothing else. Root plus third suggests a plain major or minor triad (`C(no5)`); any richer chord needs three matched tones (`Cadd9(no5)` from C–D–E).

Extra-note tolerance is conservative: at least three chord tones must match. A tolerated note is a possible passing/foreign note, not proof that it was played accidentally. The separate slash-bass search excludes the bass pitch class from the upper chord, including any octave copies of that pitch.

## Result fields

`DetectionResult` uses the same shape for chords, single notes, and octaves. `kind` distinguishes them. Type declarations give the full schema.

| Field | Meaning |
| --- | --- |
| `name`, `symbol` | Short name with slash bass/explicit incomplete suffix, and canonical chord type |
| `fullName` | Descriptive name, including an omitted fifth and a bass other than the root: `C Major (no 5th) over E` |
| `root`, `rootPitchClass` | Spelled root and its pitch class |
| `bass`, `bassPitchClass`, `bassKey` | Actual lowest note; `bassKey` may be null |
| `inversion`, `inversionName`, `bassDegree` | Root/third/fifth/seventh/other/slash position and the exact bass role |
| `slash` | Full slash name, or null in root position |
| `notes`, `chordNotes` | Full theoretical chord tones, including permitted omitted tones, as names and as structured notes |
| `playedNotes` | Actual distinct pitches with chord-aware spelling and octaves |
| `matchedNotes` | Played notes belonging to the theoretical chord, including octave doublings |
| `omittedNotes` | Theoretical chord tones that were not played |
| `extraNotes` | Actual unexpected pitches in tolerant mode; the separate slash bass is not an extra tone |
| `intervals`, `matchedIntervals` | Theoretical and present roles, once per pitch class |
| `inputNotes` | Played pitch names with octaves, independent of any chord |
| `matchedCount`, `omittedCount` | Distinct pitch-class counts |
| `exact` | No omitted or unexpected tones in the matched chord; an exact upper chord may have a separate slash bass |
| `rootMissing`, `incomplete` | Explicit inference markers |
| `score`, `scoreBreakdown`, `weight`, `rank` | Ranking details; scores are not calibrated confidence percentages |
| `ambiguous` | This candidate is close to the top and another interpretation is also close |
| `weak` | The score is below 45, too low to trust the name without other evidence |
| `scoreGap` | Top score minus this candidate's score; the top candidate has gap zero |
| `explanation` | Short explanation of matched, omitted, inferred, extra, and bass tones |

Every structured note has `name`, `pitchClass`, and `interval`. Played notes also have `midi`, `key`, `octave`, and `fullName`. An unknown/non-chord role is `interval: null`. Returned objects can be changed by callers without corrupting cached results or built-ins.

`notes` is an array of names on every result: detection results, chord definitions and voicings. The structured equivalents are `chordNotes` and `playedNotes`.

### Analysis summary

`analyze*()` returns `status`, `results`, `playedNotes`, `interval`, `ambiguous`, `weak`, `scoreGap`, and `explanation`. Its `scoreGap` is the top score minus the runner-up score, or null if there is no runner-up. Status and ambiguity are computed even when `maxResults: 0` hides candidates.

Possible statuses are `empty`, `single-note`, `octaves`, `interval`, `chord`, and `unknown`. `interval` is set for exactly two pitches, and for two pitch classes with octave doublings, where it measures from the bass to the nearest note of the other pitch class. Names run up to two octaves (`Major 9th`, `Perfect 12th`); wider intervals read `Major 2nd + 2 octaves`. It is a semitone-based description; it does not infer whether a tritone was intended as an augmented fourth or diminished fifth.

## Chord construction and parsing

`getChordNotes(root, type = '', options?)` builds a chord. `parseChord(name, options?)` reads root, type and slash bass. Both return a chord definition, or `null` for a name that cannot be read. For example, `C6/9` has no slash bass, while `C6/9/E` does.

A chord type is a quality, a number, and any mix of suspensions, alterations, additions and omissions, in any order; parentheses, commas and inner slashes only separate the parts. The [chord catalogue](CHORDS.md) lists the accepted spellings. A name that the catalogue does not list, such as `C7add13` or `C13b9#11`, is built from its parts and has `category: 'computed'`. A contradictory name (`Cm7#9`, `C7b5#11`) or one that repeats itself (`C7b9b9`) returns `null`.

Definitions include the root, symbol, names, category, chord tones, omitted tones, required intervals, bass, `slashBass`, and inversion fields. Explicit omissions (`no3`, `no5`, `no7`, `no9`, `no11`, `no13`, or `omit…`) are removed from `chordNotes` and listed in `omittedNotes`; omitting a degree the chord does not have returns `null`. Use `generateVoicings()` to assign actual pitches; parsing a slash chord does not arrange its tones.

| Builder option | Default | Meaning |
| --- | --- | --- |
| `order` | Analyzer's order | `'degree'` or `'pitch'` |
| `spelling` | `'preserve'` | Preserve the supplied root and slash spelling, or `'simplify'` to respell the root |
| `accidentals` | Analyzer's preference | Used by root simplification and generic bass spelling; `useFlats` is the boolean form |

```js
import { ChordAnalyzer } from 'chordlens';
const analyzer = new ChordAnalyzer();
console.log(analyzer.parseChord('C7(b9)/G').name); // => 'C7b9/G'
console.log(analyzer.parseChord('C6/9').slashBass); // => null
console.log(analyzer.parseChord('C(add9)/E').fullName); // => 'C Major Add 9 over E'
console.log(analyzer.parseChord('Cm(no5)/Eb').notes); // => ['C', 'Eb']
console.log(analyzer.parseChord('C7add13').notes); // => ['C', 'E', 'G', 'Bb', 'A']
console.log(analyzer.getChordNotes('C##', 'aug').notes); // => ['C##', 'E##', 'G###']
console.log(analyzer.getChordNotes('F#', '7', { spelling: 'simplify', accidentals: 'flats' }).root); // => 'Gb'
console.log(analyzer.parseChord('Cm7#9')); // => null
```

## Voicing generation

`generateVoicings(chordName, options?)` returns MIDI pitches, piano keys, pitch names (`notes`), structured notes (`playedNotes`), omitted tones, span, bass interval, and ranking cost (`score`, larger is better).

| Option | Default | Constraints |
| --- | --- | --- |
| `low`, `high` | `'C3'`, `'C5'` | Full pitch or MIDI number; inclusive 0–127 |
| `noteCount` | Up to 5 available distinct chord tones | Integer 2–8; all required tones must fit |
| `maxResults` | `3` | Integer 0–100 |
| `maxSpan` | `24` | Total semitone span, integer 1–48 |
| `maxAdjacentSpan` | `12` | Largest adjacent-note gap, integer 1–24 |
| `rootless` | `false` | Remove the root from both allowed and required tones |
| `rootInBass` | `false` | Put the root at the bottom, in any octave |
| `allowDoubling` | `false` | Let a pitch class appear in more than one octave |
| `bass` | Slash bass when specified, otherwise any chord tone | Fixed full pitch or MIDI number; overrides a slash bass |
| `previous` | Absent | Previous pitches, unordered or ordered; same length as noteCount |

Each pitch class appears once unless `allowDoubling` is set, in which case a triad can fill four or more voices; the root and fifth are doubled in preference to other tones. Required chord tones are preserved, except an explicitly omitted/rootless root. A non-chord bass adds one required pitch class. Without enough room or notes, the method returns `[]`. Invalid or contradictory constraints throw. Returned `movement` is null without a previous voicing, otherwise the total semitone movement between ordered voices.

Ranking adds penalties, listed in `VOICING_COST` in `voicings.js`, for: total span; distance from the middle of the range; movement from `previous`; adjacent notes a tone or semitone apart; seconds below E3, thirds and fourths below B♭2, and tritones and fifths below B♭1; a minor ninth between any two notes other than the ♭9 above the root; a natural 11th sounding with a major third; a bass other than the root (or, for rootless voicings, other than a third or seventh); doublings; and optional tones left out. Movement outweighs the others, so a `previous` voicing leads to the smoothest continuation.

The search is exact: a beam pass over 1,024 partial voicings finds good candidates, then a pruned exhaustive pass confirms or replaces them. The exhaustive pass stops after 200,000 partial voicings, which only very wide ranges with many voices can reach; the result is then the best found so far. It does not model fingering or hand size. See the [voicing example](../README.md#voicings-and-progressions).

## Progression analysis

`analyzeProgression(chords, { key?, accidentals? }?)` accepts chord-name strings or detection results with `kind: 'chord'`. Provide a key for a known tonal context; omit it or pass `null` to estimate one. It returns five scored key candidates so the estimate remains inspectable.

Key estimation scores each major and minor key by chord tones inside and outside it (minor keys accept the raised leading tone), tonic chords, a tonic as first or last chord, dominant sevenths on the fifth degree, and V–I cadences. Ties prefer major, then fewer accidentals. Keys are named conventionally (C♯ minor, not D♭ minor) unless a chord on the tonic is spelled otherwise; `accidentals` only decides between F♯ and G♭ major, and D♯ and E♭ minor, when nothing else does. It defaults to the analyzer's own preference.

Each entry includes Roman numeral, degree, chromatic alteration, chord quality, a provisional harmonic function, diatonic membership, compatibility with minor's raised leading tone, inversion, bass degree in the key, and any secondary-dominant target. Degrees are found by pitch, so a chord of the key has the same numeral however it is spelled; a root outside the key is numbered by its spelling (`G#dim` is `#v°`, `Ab` is `bVI`). Minor degrees are relative to natural minor, with conventional `vii°` for a raised-leading-tone diminished chord.

Quality is `major`, `minor`, `dominant` (major third with minor seventh), `diminished`, `half-diminished`, `augmented`, `suspended`, or `other`. The numeral shows quality once: `ii7`, `V7#5`, `viiø7`, `vii°7`, `I+maj7`, `imaj7`. Roman labels retain lead-sheet suffixes; inversion is a separate field, not figured-bass notation. An altered or extended chord on the fifth degree keeps its dominant function.

A major or dominant chord from outside the key that resolves down a fifth to a non-tonic major, minor, dominant or suspended chord is marked as a secondary dominant. Diatonic chords never are: C–F in C major is I–IV. ii–V–I patterns include zero-based start/end indices. This is a tonal heuristic without rhythmic, melodic, modulation, or phrase context; it does not prove a unique harmonic function.

```js
import { ChordAnalyzer } from 'chordlens';
const analyzer = new ChordAnalyzer();
const numerals = (chords, key) => analyzer.analyzeProgression(chords, { key }).chords.map((c) => c.romanNumeral);
console.log(numerals(['D7', 'G7', 'C'], 'C major')); // => ['V7/V', 'V7', 'I']
console.log(numerals(['C', 'F', 'G', 'C'], 'C major')); // => ['I', 'IV', 'V', 'I']
console.log(numerals(['Bm7b5', 'E7', 'Am'], 'A minor')); // => ['iiø7', 'V7', 'i']
console.log(numerals(['Db', 'Gb', 'Ab', 'Db'], 'C# major')); // => ['I', 'IV', 'V', 'I']
console.log(analyzer.analyzeProgression(['C#m', 'A', 'B', 'C#m']).key.name); // => 'C# minor'
```

## Catalogue and custom templates

`getChordTypes()` returns `symbol`, `displaySymbol`, `fullName`, `category`, `intervalCount`, `intervals`, and `requiredIntervals`. Major has `symbol: ''` and `displaySymbol: '(major)'`. Every returned symbol can be passed to the builder. Built-in categories are `power`, `triad`, `suspended`, `sixth`, `seventh`, `added`, `extended`, and `altered`.

`registerTemplate(definition)` adds a definition only to that analyzer and clears its matching cache. The constructor also accepts a `templates` array. Definitions require distinct pitch-class intervals from 0–11, a root in both intervals and required tones, valid role labels, and weight 0–100. Every label's semitone value must agree with its pitch class. `category` is inferred from the roles when omitted. The weight adds a tenth of its value to the score, and a weight below 20 marks a chord that is only credible in root position.

A custom symbol must not already be registered, end in an omission such as `no5`, be an alias of an existing chord name, or be confusable with a root or bass note. Each case throws a `RangeError` that says which.

```js
import { ChordAnalyzer } from 'chordlens';
const analyzer = new ChordAnalyzer();
analyzer.registerTemplate({
  symbol: 'quartal',
  fullName: 'Quartal',
  category: 'quartal',
  intervals: [0, 5, 10],
  required: [0, 5, 10],
  labels: { 0: 'R', 5: '4', 10: 'b7' },
  weight: 90,
});
console.log(analyzer.detectNotes(['C4', 'F4', 'Bb4'])[0].name); // => 'Cquartal'
```

`CHORD_TEMPLATES`, `TEMPLATES` from `chordlens/templates`, and `analyzer.templates` are deeply frozen and hold only the definition fields. The templates subpath also exports `compileTemplate()` and `compileTemplates()` for validation without registration. `chordlens/symbols` exports `normalizeSymbol()`, `parseChordType()` and `parseChordSymbol()`.

## Cache and errors

`getCacheStats()` returns size, capacity, hits, and misses. `clearCache()` clears entries and counters. The bounded LRU caches lightweight matching results by pitch set, bass, and analysis options. Octaves and display formatting are applied after matching, so changing voicing, spelling, `minScore`, or result count cannot return stale played notes. Set constructor `cacheSize: 0` to disable it.

- Detection/analysis require arrays. Wrong containers/options/types throw `TypeError`; invalid ranges, pitches, limits, or enum choices throw `RangeError`. Messages for a wrong kind of note say what was received and which method takes it.
- Invalid or out-of-range `noteToKey`/`noteToMidi` conversions return `null`, including non-integer octaves.
- Unreadable names in `getChordNotes`/`parseChord` return `null`; invalid options always throw, even for an unreadable name.
- Generation and progression analysis throw `RangeError` for unreadable chord names. A valid but unsatisfiable voicing request returns `[]`.
- `analyzeProgression([])` needs an explicit key because silence cannot establish a key.
- An unreadable `key` throws `RangeError: Invalid key: …`.

The standalone `parseChordSymbol()` export parses syntax and normalizes aliases; it does not check the catalogue. Use the analyzer's `parseChord()` when validation is required.
