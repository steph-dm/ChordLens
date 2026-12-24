# Changelog

## 2.0.0 – 2026-12-24

Version 1.0.0 on npm was a four-file chord detector. This release rewrites it and changes names, defaults and result shapes.

### Changed (breaking)

- `detect()` and `analyze()` take piano keys 1–88 and are deprecated in favour of `detectKeys()` and `analyzeKeys()`. Use `detectMidi()` for MIDI 0–127.
- Note spelling defaults to `accidentals: 'auto'`, which spells each chord with as few accidentals as possible (B♭ D F, not A♯ C𝄪 E♯), keeps coherent names passed to `detectNotes()`, and follows a `key` for chromatic chords too. Pass `accidentals: 'sharps'` or `useFlats: false` for the previous sharps-only names.
- Chord tones are listed by degree (R 3 5 7 9 …) by default. Pass `order: 'pitch'` for the previous order.
- `notes` is an array of names on every result. Chord definitions from `parseChord()`/`getChordNotes()` and voicings from `generateVoicings()` previously held objects there; use `chordNotes` and `playedNotes` for those.
- Sharp-five chords are named by their alteration: `7#5` and `maj7#5` replace `aug7` and `augMaj7`, which remain as input aliases.
- `fullName` includes an omitted fifth and a bass other than the root: `C Major (no 5th) over E`.
- Progression chords with a major third and minor seventh have `quality: 'dominant'` instead of `'major'`. Roman numerals mark quality once: `V7#5` (was `V+7`), `I+maj7`, `imaj7`.
- Template objects no longer carry `_ivBits`, `_sorted` and the other matching fields.
- `category` is one of `power`, `triad`, `suspended`, `sixth`, `seventh`, `added`, `extended`, `altered` instead of `triad`/`extended`.
- A template's weight contributes a tenth of its value to the score instead of being rounded to the nearest ten, so scores may have one decimal. Weights below 20 mark chords that are only credited in root position.
- Compound intervals are named (`Major 9th`), not `Major 2nd + 1 octave`.
- A name that repeats a modifier (`C7b9b9`, `Csussus`, `C7(no5)(no5)`) is rejected.
- `rootLetterIndex()` and `spellNote()` are removed from `chordlens/notes`. `midiToNote()` there takes an options object; the positional form still works.
- Invalid inputs/options throw; valid unmatched sets still return `[]`. Single notes and octave-only inputs return note/octave candidates: check `kind` when accepting only chords.

### Added

- Named-pitch and full MIDI-range input, interval analysis, `key` and `rootHint` context, rootless, incomplete and extra-note interpretations, and ranking explanations.
- A chord-name grammar: quality, number, suspensions, alterations, additions and omissions in any order. `C(add9)`, `Cmaj6`, `Cmi7`, `CMA7`, `C7+`, `C7-9`, `C+9`, `Cdom7`, `C2`, `Csus9`, `C7(9)` and `C7(no3)(no5)` now parse, and combinations outside the catalogue such as `C7add13` are built from their parts.
- Nine chord types, for 69 in total: `7b9#11`, `7#9#11`, `13#9`, `m7#5`, `m9b5`, `dimMaj7`, `maj7sus4`, `mb6`, `7alt`.
- `weak` on results and summaries, and a `minScore` option.
- `allowIncomplete` covers any chord missing only its perfect fifth, e.g. `Cadd9(no5)`.
- Voicings: `allowDoubling`, `rootInBass`, an explicit `slashBass` on parsed chords, a musical cost model, and an exact search.
- Progression analysis with key estimates, secondary dominants and ii–V–I patterns; `signature` on keys; `key: null` to estimate.
- `require('chordlens')` works on Node versions that can load ES modules that way, `chordlens/package.json` is exported, and the library runs on Node 18.
- `parseChordType()` in `chordlens/symbols`; custom templates; bounded caching; TypeScript declarations.

### Fixed

- Roman numerals no longer depend on enharmonic spelling: D♭–G♭–A♭ in C♯ major is I–IV–V, and estimated keys are named conventionally (C♯ minor, not D♭ minor).
- Diatonic major triads are no longer labelled secondary dominants (C–F in C major was `V/IV`), and a dominant resolving to a suspended chord is recognised.
- Key estimation for common progressions: C–Am–F–G is C major, not G major; ties are no longer settled alphabetically.
- Altered dominants are no longer classed as augmented, keep their dominant function, and take part in ii–V–I patterns.
- `C6/9(no5)` no longer forces the root into the bass of its voicings.
- Two pitch classes with an octave doubling are reported as an interval instead of `unknown`.
- A triad over a foreign bass ranks as a slash or suspended chord (`G9sus4`, `F/G`) above an added-note chord with its tension in the bass (`Fadd9/G`).
- A `key` now changes ranking materially, not by two points per foreign tone.
- `scoreBreakdown` no longer contains `-0`.
- `parseKey('BB')` and similar report `Invalid key` instead of failing inside note spelling.
- Voicing search could return a worse voicing than the best available, or none, when the beam held only dead ends.
- Error messages name the offending value and, for wrong input kinds, the method to use; template registration says which rule a symbol breaks.

## 1.0.0 – 2026-03-24

Initial release: `detect()` for piano keys, 60 chord types, inversions and slash chords.
