# ChordLens

Analyze, explain, and explore chords from piano keys, MIDI note numbers, or named pitches.

**69 chord types · no runtime dependencies · TypeScript declarations · Node 18+ and modern browsers**

ChordLens accepts note sets and chord names. It returns interpretations, chord tones, voicing suggestions, and progression analysis. It does not manage MIDI events, devices, audio, or UI.

> **Version 2.** This README describes ChordLens 2.0, which changes names, defaults and result shapes from 1.0.0. See the [changelog](CHANGELOG.md#200--2026-11-21) for what to change in existing code. If `npm view chordlens version` still prints 1.0.0, version 2 has not been published yet: install this checkout instead with `npm install ../ChordLens`.

## Quick start

```sh
npm install chordlens
```

Save this as `example.mjs` and run `node example.mjs`:

```js
import { ChordAnalyzer } from 'chordlens';

const analyzer = new ChordAnalyzer();
const analysis = analyzer.analyzeNotes(['C4', 'E4', 'B4']);
const chord = analysis.results[0];

console.log(analysis.status); // => 'chord'
console.log(chord?.name); // => 'Cmaj7'
console.log(chord?.playedNotes.map((n) => n.name)); // => ['C', 'E', 'B']
console.log(chord?.omittedNotes.map((n) => n.name)); // => ['G']
console.log(chord?.explanation); // => 'Cmaj7: R, 3, 7 present; 5 omitted.'
```

Here C–E–B fits C major seventh with G omitted. `R`, `3`, and `7` are the notes' roles relative to the root C. The octave in `C4` identifies the actual pitch; chord names such as `Cmaj7` do not prescribe octaves.

The package uses ES modules. For `.js` files, set `"type": "module"` in your application's package.json; CommonJS code can `require('chordlens')` on Node 20.19+ or 22.12+ and `await import('chordlens')` on older versions. In this checkout, import from `./chord-analyzer.js` or run `npm run demo`.

## Choose your input

| Input | Candidates only | Summary + candidates | Middle C |
| --- | --- | --- | --- |
| Named pitches, e.g. `['C4', 'E4', 'G4']` | `detectNotes()` | `analyzeNotes()` | `'C4'` |
| MIDI numbers, 0–127 | `detectMidi()` | `analyzeMidi()` | `60` |
| Piano key numbers, 1–88 | `detectKeys()` | `analyzeKeys()` | `40` |

**MIDI and piano numbers are different:** MIDI = piano key + 20. Use the matching method; numbers are never auto-detected. Named pitches require an octave. The older names `detect()` and `analyze()` still work and take piano keys, but are deprecated because they were easy to mistake for the MIDI methods.

Input order does not matter. Duplicate pitches are ignored; octave doublings remain in the played notes. Matching uses note names regardless of octave, with the lowest sounding pitch as bass.

## Read the result

`detect*()` returns a ranked array, best first. `analyze*()` also returns `status`, `interval`, `ambiguous`, `weak`, `scoreGap`, and `explanation`. Status is `empty`, `single-note`, `octaves`, `interval`, `chord`, or `unknown`.

| Candidate field | Meaning |
| --- | --- |
| `name`, `fullName` | Short and descriptive names, e.g. `C/E` and `C Major over E` |
| `root`, `bass`, `inversionName` | Chord root, lowest note, and its position; e.g. `C/E` is C major with E lowest |
| `notes`, `chordNotes` | Complete theoretical chord tones, as names and as structured notes |
| `playedNotes` | Actual pitches with names, octaves, MIDI numbers, and piano keys |
| `matchedNotes`, `omittedNotes`, `extraNotes` | Played chord tones, missing chord tones, and tolerated foreign notes |
| `explanation`, `scoreBreakdown` | Why this interpretation fits and how it was ranked |
| `ambiguous`, `weak` | Another reading scores about as well; the score is too low to trust alone |

Scores express preference, **not confidence percentages**. Several names may fit. `ambiguous` flags close scores; the summary's `scoreGap` compares the top two candidates. `exact` means no missing or extra tones in the matched chord, not a uniquely correct name. `weak` marks loose matches such as a three-note cluster; pass `minScore` to drop them.

For arbitrary input, handle an empty result: `analysis.results[0]?.name ?? 'No match'`. See [result fields](docs/API.md#result-fields) for the full contract.

### Note spelling

By default each chord is spelled with as few accidentals as it can be: MIDI 58–62–65 is B♭ D F, not A♯ C𝄪 E♯. Names passed to `detectNotes()` are kept when they describe the chord, and a `key` decides the spelling of notes inside and outside it. Set `accidentals: 'sharps'` or `'flats'` to force one style.

```js
import { ChordAnalyzer } from 'chordlens';
const analyzer = new ChordAnalyzer();

console.log(analyzer.detectMidi([58, 62, 65])[0].notes); // => ['Bb', 'D', 'F']
console.log(analyzer.detectMidi([61, 64, 68])[0].name); // => 'C#m'
console.log(analyzer.detectMidi([63, 67, 70], { key: 'F major' })[0].name); // => 'Eb'
console.log(analyzer.detectMidi([58, 62, 65], { accidentals: 'sharps' })[0].name); // => 'A#'
```

## Available tools

| Task | Method / option | Example |
| --- | --- | --- |
| Identify chords and inversions | Detection methods above | E3–G3–C4 → C/E |
| Describe two pitches | `analyzeNotes().interval` | C4–E4 → Major 3rd, C4–D5 → Major 9th |
| Supply musical context | `key`, `rootHint` | Prefer interpretations in D major or rooted on D |
| Consider a missing root | `allowRootless` | E–G–Bb–D with a C hint → C9/E |
| Consider a missing fifth | `allowIncomplete` | C–E → C(no5), C–D–E → Cadd9(no5) |
| Tolerate foreign notes | `maxExtraNotes` | Consider C–E–G with Db reported separately |
| Drop loose matches | `minScore` | Report nothing rather than a weak guess |
| Change ranking | `ranking` | `balanced` (default), `bass`, or `simple` |
| Choose note spelling | `accidentals` | `auto` (default), `sharps`, or `flats` |
| Read a chord name | `parseChord('F#7/A#')` | F#–A#–C#–E, with A# in bass |
| Build chord tones | `getChordNotes('C', 'm7')` | C–Eb–G–Bb |
| Suggest actual pitches | `generateVoicings()` | F major within C4–C5 |
| Compare note movement | Voicing option `previous` | Favor pitches near a previous voicing |
| Analyze a sequence | `analyzeProgression()` | Dm7–G7–Cmaj7 → ii7–V7–Imaj7 |
| Convert pitches | `noteToMidi`, `midiToNote`, `noteToKey`, `keyToNote` | C4 ↔ MIDI 60 ↔ piano key 40 |
| List or add chord types | `getChordTypes()`, `registerTemplate()` | Inspect supported types or define your own |

Set detection defaults in `new ChordAnalyzer({ accidentals: 'flats', maxResults: 3 })`; override them per call. Optional omissions defined by a chord template already work by default. Rootless, incomplete, and extra-note interpretations require their respective options. See [options and inference rules](docs/API.md#detection-options).

Chord names are read by a small grammar rather than a fixed list, so `C(add9)`, `Cmaj6`, `Cmi7`, `C7+`, `C7(b9,#11)` and `C7(no3)(no5)` all parse, and a combination outside the catalogue such as `C7add13` still yields its tones. See the [chord catalogue](docs/CHORDS.md).

## Voicings and progressions

A **voicing** chooses actual pitches for a chord. You specify the target chord; the generator does not choose the next chord for you.

```js
import { ChordAnalyzer } from 'chordlens';
const analyzer = new ChordAnalyzer();

const next = analyzer.generateVoicings('F', {
  previous: ['C4', 'E4', 'G4'],
  noteCount: 3,
  low: 'C4',
  high: 'C5',
})[0];
console.log(next.notes); // => ['C4', 'F4', 'A4']
console.log(next.movement); // => 3

console.log(analyzer.generateVoicings('C13')[0].notes); // => ['C3', 'E3', 'Bb3', 'D4', 'A4']
console.log(analyzer.generateVoicings('C', { noteCount: 4, allowDoubling: true })[0].notes); // => ['C4', 'E4', 'G4', 'C5']

const progression = analyzer.analyzeProgression(['Dm7', 'G7', 'Cmaj7'], {
  key: 'C major',
});
console.log(progression.chords.map((c) => c.romanNumeral)); // => ['ii7', 'V7', 'Imaj7']
console.log(analyzer.analyzeProgression(['C', 'Am', 'F', 'G']).key.name); // => 'C major'
```

In the first voicing, C stays, E rises 1 semitone, and G rises 2: 3 semitones in total. Without a previous voicing, ranking prefers the root or a guide tone at the bottom, clear spacing in the low register, and no natural 11th against a major third. Suggestions do not model hand size or fingering.

Roman numerals describe chords relative to a key. Omit `key` to estimate it and inspect five candidates. Progression analysis covers major/minor functions, secondary dominants, and ii–V–I patterns; it does not analyze melody, rhythm, or modulation.

## Integration and reference

All methods are synchronous. Reuse an analyzer to benefit from its bounded matching cache (256 entries by default). TypeScript declarations ship with the package.

A browser bundler can import `chordlens`. For native modules, serve the runtime `.js` files together and import `chord-analyzer.js` from a module script or worker.

- [API](docs/API.md): options, return values, custom templates, and errors.
- [Chord catalogue](docs/CHORDS.md): all supported types and aliases.
- [Development](docs/DEVELOPMENT.md): file layout, checks, and design rules.
- [Changelog](CHANGELOG.md): behavior changes for existing callers.

```sh
npm ci
npm run check
npm run demo
```

`check` runs the linter, tests, types, documentation examples, and an installed-package check. Browser checks and benchmarks are documented in the development guide.

[MIT license](LICENSE)
