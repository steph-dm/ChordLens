import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { ChordAnalyzer, CHORD_TEMPLATES } from '../chord-analyzer.js';
import * as analyzerModule from '../chord-analyzer.js';
import * as notesModule from '../notes.js';
import * as symbolsModule from '../symbols.js';
import * as templatesModule from '../templates.js';

// The type declarations are written by hand. These tests read them and compare
// them with what the library really exports and returns, so the two cannot drift.
const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const declarations = {
  'chord-analyzer': await read('chord-analyzer.d.ts'),
  notes: await read('notes.d.ts'),
  symbols: await read('symbols.d.ts'),
  templates: await read('templates.d.ts'),
};
const allDeclarations = Object.values(declarations).join('\n');

// name -> { required, optional, parents } for every declared interface.
const interfaces = new Map();
for (const [, name, parents, body] of allDeclarations.matchAll(
  /export interface (\w+)(?: extends ([\w, ]+))? \{\n([\s\S]*?)\n\}/g,
)) {
  const required = [];
  const optional = [];
  for (const [, property, mark] of body.matchAll(/^ {2}(?:readonly )?(\w+)(\??):/gm))
    (mark ? optional : required).push(property);
  interfaces.set(name, { required, optional, parents: parents ? parents.split(', ') : [] });
}

function shape(name) {
  const own = interfaces.get(name);
  assert.ok(own, `interface ${name} is declared`);
  const merged = { required: new Set(own.required), optional: new Set(own.optional) };
  for (const parent of own.parents) {
    const inherited = shape(parent);
    for (const property of inherited.required) if (!merged.optional.has(property)) merged.required.add(property);
    for (const property of inherited.optional) if (!merged.required.has(property)) merged.optional.add(property);
  }
  return merged;
}

/** Every key of `value` is declared, and every required property is present. */
function assertMatches(value, name, extra = []) {
  const { required, optional } = shape(name);
  const keys = Object.keys(value);
  for (const key of keys)
    assert.ok(required.has(key) || optional.has(key) || extra.includes(key), `${name}.${key} is not declared`);
  for (const property of [...required, ...extra])
    assert.ok(keys.includes(property), `${name}.${property} is declared but missing`);
}

const a = new ChordAnalyzer();

test('returned objects have exactly the declared properties', () => {
  const results = [
    ...a.detectMidi([60, 64, 67]),
    ...a.detectMidi([60]),
    ...a.detectMidi([48, 60]),
    ...a.detectNotes(['Db3', 'C4', 'E4', 'G4', 'A4'], {
      maxExtraNotes: 1,
      allowRootless: true,
      allowIncomplete: true,
      key: 'F major',
    }),
  ];
  assert.ok(results.length > 5);
  for (const result of results) {
    assertMatches(result, 'DetectionResult');
    for (const note of [...result.playedNotes, ...result.matchedNotes, ...result.extraNotes])
      assertMatches(note, 'PlayedNote');
    for (const note of [...result.chordNotes, ...result.omittedNotes]) assertMatches(note, 'ChordTone');
    assert.ok(result.notes.every((note) => typeof note === 'string'));
  }
  for (const analysis of [
    a.analyzeMidi([]),
    a.analyzeMidi([60, 64]),
    a.analyzeMidi([60, 64, 67]),
    a.analyzeMidi([60, 61, 62]),
  ]) {
    assertMatches(analysis, 'Analysis');
    if (analysis.interval) {
      assertMatches(analysis.interval, 'IntervalAnalysis');
      assertMatches(analysis.interval.lower, 'PlayedNote');
    }
  }
  for (const chord of [
    a.parseChord('Cmaj7/E'),
    a.getChordNotes('C', '7(no5)'),
    a.parseChord('C7add13'),
    a.parseChord('C/F#'),
  ]) {
    assertMatches(chord, 'ChordDefinition');
    assert.ok(chord.notes.every((note) => typeof note === 'string'));
    for (const note of [...chord.chordNotes, ...chord.omittedNotes]) assertMatches(note, 'ChordTone');
  }
  for (const voicing of [
    ...a.generateVoicings('Cmaj9'),
    ...a.generateVoicings('F', { previous: [60, 64, 67], noteCount: 3 }),
  ]) {
    assertMatches(voicing, 'Voicing');
    assert.ok(voicing.notes.every((note) => typeof note === 'string'));
    for (const note of voicing.playedNotes) assertMatches(note, 'PlayedNote');
  }
  for (const progression of [
    a.analyzeProgression(['Dm7', 'G7', 'Cmaj7']),
    a.analyzeProgression(['D7', 'G', 'C'], { key: 'C' }),
  ]) {
    assertMatches(progression, 'ProgressionAnalysis');
    assertMatches(progression.key, 'KeyContext', ['source']);
    for (const candidate of progression.keyCandidates) assertMatches(candidate, 'KeyContext', ['score']);
    for (const chord of progression.chords) assertMatches(chord, 'ProgressionChord');
    for (const pattern of progression.patterns) assertMatches(pattern, 'ProgressionPattern');
  }
  for (const type of a.getChordTypes()) assertMatches(type, 'ChordType');
  assertMatches(a.getCacheStats(), 'CacheStats');
  assertMatches(a.midiToNote(60), 'PlayedNote');
  assertMatches(a.keyToNote(40), 'PlayedNote');
  assertMatches(notesModule.parseNote('F#'), 'ParsedNote');
  assertMatches(notesModule.parsePitch('F#4'), 'PlayedNote');
  assertMatches(symbolsModule.parseChordSymbol('C7/E'), 'ParsedChordSymbol');
  assertMatches(symbolsModule.parseChordType('7add13'), 'ParsedChordType');
  assertMatches(symbolsModule.parseChordType('7add13').definition, 'TemplateDefinition');
});

test('templates expose their definition and nothing else', () => {
  const declared = [...shape('ChordTemplate').required].sort();
  assert.deepEqual(declared, ['category', 'fullName', 'intervals', 'labels', 'required', 'symbol', 'weight']);
  const custom = {
    symbol: 'quartal',
    fullName: 'Quartal',
    intervals: [0, 5, 10],
    required: [0, 5, 10],
    labels: { 0: 'R', 5: '4', 10: 'b7' },
    weight: 50,
  };
  const templates = [
    ...CHORD_TEMPLATES,
    ...new ChordAnalyzer({ templates: [custom] }).templates,
    templatesModule.compileTemplate(custom),
  ];
  for (const template of templates) {
    assert.deepEqual(Object.keys(template).sort(), declared, template.symbol);
    assert.ok(Object.isFrozen(template) && Object.isFrozen(template.intervals) && Object.isFrozen(template.labels));
  }
  assert.ok(!allDeclarations.includes('_ivBits') && !/readonly _\w+/.test(allDeclarations));
  // The public compiler does not accept the internal option that allows any symbol.
  assert.throws(
    () => templatesModule.compileTemplate({ ...custom, symbol: '(x)' }, { allowAnySymbol: true }),
    TypeError,
  );
});

test('each public module exports exactly what its declaration file lists', () => {
  const modules = {
    'chord-analyzer': analyzerModule,
    notes: notesModule,
    symbols: symbolsModule,
    templates: templatesModule,
  };
  for (const [name, module] of Object.entries(modules)) {
    const declared = new Set(
      [...declarations[name].matchAll(/^export (?:declare )?(?:function|const|class) (\w+)/gm)].map(
        (match) => match[1],
      ),
    );
    if (/^export default /m.test(declarations[name])) declared.add('default');
    assert.deepEqual(Object.keys(module).sort(), [...declared].sort(), `${name}.js against ${name}.d.ts`);
  }
});

test('the ChordAnalyzer class has exactly the declared members', () => {
  const body = declarations['chord-analyzer'].match(/export class ChordAnalyzer \{\n([\s\S]*?)\n\}/)[1];
  const declared = [...body.matchAll(/^ {2}(?:readonly )?(\w+)[(?:]/gm)]
    .map((match) => match[1])
    .filter((name) => name !== 'constructor');
  const actual = Object.getOwnPropertyNames(ChordAnalyzer.prototype).filter((name) => name !== 'constructor');
  assert.deepEqual([...new Set(declared)].sort(), actual.sort());
  assert.deepEqual(Object.keys(new ChordAnalyzer()), [], 'instances keep their state private');
});

test('every option the declarations list is accepted, and nothing else is', () => {
  const optionsOf = (name) => [...shape(name).optional];
  const sample = {
    accidentals: 'flats',
    useFlats: true,
    maxResults: 3,
    order: 'pitch',
    ranking: 'bass',
    allowRootless: true,
    allowIncomplete: true,
    maxExtraNotes: 1,
    rootHint: 'C',
    key: 'C major',
    ambiguityThreshold: 4,
    minScore: 10,
    cacheSize: 8,
    templates: [],
    spelling: 'simplify',
    low: 'C2',
    high: 'C6',
    noteCount: 3,
    maxSpan: 20,
    maxAdjacentSpan: 10,
    rootless: false,
    rootInBass: true,
    allowDoubling: true,
    bass: 'C3',
    previous: [48, 52, 55],
  };
  const calls = {
    DetectionOptions: (options) => a.detectMidi([60, 64, 67], options),
    AnalyzerOptions: (options) => new ChordAnalyzer(options),
    BuilderOptions: (options) => a.parseChord('C', options),
    SpellingOptions: (options) => a.midiToNote(60, options),
    VoicingOptions: (options) => a.generateVoicings('C', options),
    ProgressionOptions: (options) => a.analyzeProgression(['C'], options),
  };
  for (const [name, call] of Object.entries(calls)) {
    for (const option of optionsOf(name)) {
      assert.ok(option in sample, `sample value for ${name}.${option}`);
      assert.doesNotThrow(() => call({ [option]: sample[option] }), `${name}.${option}`);
    }
    assert.throws(
      () => call({ undeclaredOption: 1 }),
      { name: 'TypeError', message: 'Unknown option: undeclaredOption' },
      name,
    );
  }
});

test('the package manifest is consistent with the files and the changelog', async () => {
  const manifest = JSON.parse(await read('package.json'));
  for (const [subpath, target] of Object.entries(manifest.exports)) {
    if (subpath === './package.json') continue;
    assert.deepEqual(
      Object.keys(target),
      ['types', 'default'],
      `${subpath} has types first, then a default any loader can use`,
    );
    for (const file of Object.values(target)) assert.ok(manifest.files.includes(file.slice(2)), `${file} is packaged`);
  }
  assert.equal(manifest.exports['./package.json'], './package.json');
  const present = new Set([
    ...(await readdir(root)),
    ...(await readdir(new URL('docs/', root))).map((file) => 'docs/' + file),
  ]);
  for (const file of manifest.files) assert.ok(present.has(file), `${file} exists`);
  // Every module a packaged file imports is packaged too, and runtime code has no dependencies.
  for (const file of manifest.files.filter((entry) => entry.endsWith('.js'))) {
    const source = await read(file);
    for (const [, specifier] of source.matchAll(/from '([^']+)'/g)) {
      assert.ok(specifier.startsWith('./'), `${file} imports only local modules, not ${specifier}`);
      assert.ok(manifest.files.includes(specifier.slice(2)), `${file} imports unpackaged ${specifier}`);
    }
    assert.ok(!/\bprocess\.|\brequire\(|node:/.test(source), `${file} uses nothing specific to Node`);
  }
  assert.equal(manifest.dependencies, undefined);
  assert.ok(
    !manifest.files.some((file) => /DEVELOPMENT|CHECKLIST|docs\/$/.test(file)),
    'development notes are not shipped',
  );
  const changelog = await read('CHANGELOG.md');
  assert.match(
    changelog,
    new RegExp(`^## ${manifest.version.replaceAll('.', '\\.')} `, 'm'),
    'the changelog has a section for this version',
  );
  assert.doesNotMatch(changelog, /^## Unreleased/m);
});

test('nothing refers to the unrelated ChordFlow project any more', async () => {
  const skip = new Set(['node_modules', '.git', 'coverage', 'REVIEW-CHECKLIST.md', 'package-lock.json']);
  const files = [];
  const walk = async (directory) => {
    for (const entry of await readdir(new URL(directory, root), { withFileTypes: true })) {
      if (skip.has(entry.name)) continue;
      if (entry.isDirectory()) await walk(directory + entry.name + '/');
      else files.push(directory + entry.name);
    }
  };
  await walk('');
  assert.ok(files.includes('.github/workflows/ci.yml') && files.includes('.gitignore'));
  for (const file of files) {
    if (file === 'tests/contract.test.js') continue;
    assert.doesNotMatch(await read(file), /chordflow/i, file);
  }
});
