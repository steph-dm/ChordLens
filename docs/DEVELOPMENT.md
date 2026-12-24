# Development

## Layout

Runtime modules stay at the package root so direct browser imports and existing file imports continue to work. Only the runtime, declarations, user documentation, and license are packaged.

| Location | Responsibility |
| --- | --- |
| `chord-analyzer.js` | Public `ChordAnalyzer` class: options, input conversion, template registry, and delegation |
| `match.js` | Testing templates against pitch classes and collecting candidates |
| `score.js` | Ranking: the `RANKING` profiles, shared `SCORING` constants, and inversion naming |
| `format.js` | Turning candidates into public results, explanations, intervals, and the analysis summary |
| `spelling.js` | Choosing note names: caller's spelling, key, fewest accidentals |
| `cache.js` | The bounded least-recently-used cache |
| `notes.js` | Pitch conversion and theoretical spelling |
| `grammar.js`, `symbols.js` | The chord-name grammar, and the public parsing functions re-exported from it |
| `templates.js`, `template-utils.js` | Chord definitions, validation, categories, and the matching data derived from them |
| `options.js` | Shared input-option validation |
| `harmony.js` | Keys, key estimation, Roman numerals, and progression patterns |
| `voicings.js` | Voicing cost model (`VOICING_COST`) and search |
| `*.d.ts` | Public TypeScript contracts |
| `examples/` | Runnable usage demonstration |
| `tests/` | Musical regressions, systematic tests, contract tests, and a TypeScript consumer |
| `scripts/` | Documentation, package/browser checks, and benchmarks |
| `docs/` | API reference, generated chord catalogue, and this guide |
| `.github/workflows/` | Lint, tests on Windows/Linux, old-runtime tests, and three browser engines |

ChordLens has no runtime dependencies or MIDI event, device, audio, or UI layer. The runtime modules use nothing specific to Node, and ESLint only grants Node's globals to `scripts/`, `tests/` and `examples/`.

## Checks

The library runs on Node 18 and later. Development needs Node 22.13 or later, for the linter and for test-file globs.

```sh
npm ci
npm run check
npm run demo
npm run test:coverage
npm run benchmark
```

`check` runs ESLint and Prettier, the tests, TypeScript checks, documentation examples, and an npm tarball installed in a temporary project. `npm run format` applies Prettier.

| Test file | Covers |
| --- | --- |
| `regression.test.js` | Table of pitch sets and the chord each must be read as |
| `analysis.test.js` | Input formats, options, cache, every template in every transposition, all 24,576 pitch-set/bass combinations and their transpositions |
| `detection.test.js` | Ranking, intervals, weak matches, incomplete chords, result text |
| `spelling.test.js` | Automatic, forced, caller-given and key-driven note names |
| `parser.test.js` | The chord-name grammar, catalogue additions, computed chords, custom templates |
| `progression.test.js` | Keys, key estimation, Roman numerals, secondary dominants, patterns |
| `voicings.test.js` | Options and musical preferences; the search is compared with an exhaustive enumeration scored by an independent statement of the cost rules |
| `harmony-voicings.test.js`, `notes-symbols.test.js` | Earlier systematic tests for the same areas |
| `contract.test.js` | Declarations against real exports, members, options and returned objects; package manifest; packaged files |

The declarations are written by hand. `contract.test.js` reads them and fails when an interface property, export, class member or option differs from what the code does, so change both together.

Documentation examples are executed by `npm run test:docs`. Every `console.log(...)` in a `js` block must end with a `// => value` comment holding a JavaScript literal; the checker compares it with what the line prints.

For browser compatibility:

```sh
npx playwright install chromium
npm run test:browser
BROWSER=firefox npm run test:browser
```

This small check serves only packaged runtime files and exercises native modules and a module worker. `BROWSER` may be `chromium` (default), `firefox`, or `webkit`. Browser tooling is development-only. CI runs these checks; `prepublishOnly` also runs `check`.

## Design rules

- Convert input to sorted MIDI pitches; match distinct pitch classes with the lowest pitch as bass.
- Keep required tones, optional omissions, and interval labels explicit in templates. Matching data derived from a template (`templateInternals`) is never attached to the public object.
- Rank numeric matches before formatting results. Scores and key estimates are heuristics, not probabilities. Every scoring number has a name in `RANKING`, `SCORING`, `KEY_ESTIMATE` or `VOICING_COST`.
- Cache matching descriptors, not mutable output objects. Changes to spelling, octaves, `minScore`, or result count must produce fresh output.
- Preserve theoretical spelling, including accidental octave boundaries: B#3 = C4, Cb4 = B3. Choose the root's name once (`spelling.js`); every chord tone follows from it.
- Read chord names with the grammar, not with a list of aliases. A new spelling is a new token; a new chord that should be detected is a new template whose symbol the grammar already produces.
- Find scale degrees by pitch, and use a note's letter only to choose between two chromatic names.
- Voicing penalties are never negative, so the cost of a partial voicing is a lower bound on any completion. Keep it that way: the exact search depends on it.

Musical references: [pitch notation](https://open-musictheory.github.io/docs/fundamentals/pitches/), [Roman numerals](https://viva.pressbooks.pub/openmusictheory/chapter/roman-numerals/), [tonicization](https://viva.pressbooks.pub/openmusictheory/chapter/tonicization/).

The benchmark compares cached/uncached detection over seven batches of 5,000 calls after warm-up, and times three voicing searches. It reports local throughput, not a real-time latency guarantee.

## Changing the library

Keep public declarations and the API reference aligned with behavior. For a chord definition change, run `npm run docs:chords` to regenerate the catalogue and add a row to `regression.test.js` when ranking changes. The alias table in the catalogue is computed by the parser from the spellings listed in `scripts/generate-catalogue.js`. Run `npm run check`; run the browser check for runtime changes.

## Releasing

1. Move the changelog entries under a heading for the new version; `contract.test.js` requires a section matching `package.json`.
2. `npm version <major|minor|patch>` and push the tag. When `package.json` already holds the new version, as it does for 2.0.0, this would skip a version: commit and `git tag v2.0.0` instead.
3. `npm publish` (it runs `check` first).
