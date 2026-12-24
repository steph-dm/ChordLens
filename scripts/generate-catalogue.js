import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATES } from '../templates.js';
import { degreeOrder } from '../template-utils.js';
import { spellChordNote } from '../notes.js';
import { normalizeSymbol } from '../grammar.js';

// Each row lists spellings that must all normalise to one canonical symbol.
// The canonical column is computed, so this table cannot drift from the parser.
const ALIAS_ROWS = [
  ['M', 'maj', 'major', 'Δ', '(major)'],
  ['min', 'minor', 'mi', '-', '−'],
  ['M7', 'Δ7', '^7', 'major7', 'ma7'],
  ['min7', 'MIN7', 'mi7', '-7'],
  ['dom7', 'dominant7'],
  ['mM7', 'minMaj7', 'minorMajor7', 'm(maj7)', '-Δ7'],
  ['mM9', 'minMaj9'],
  ['ø', 'ø7', 'half-diminished', 'm7(b5)', 'm7-5'],
  ['°', 'o', 'diminished'],
  ['°7', 'o7', 'diminished7'],
  ['+', 'augmented', '+5', '(#5)'],
  ['+7', 'aug7', '7+', '7+5', '7aug'],
  ['+M7', 'augMaj7', 'aug(maj7)', 'maj7+'],
  ['+9', 'aug9', 'augmented9'],
  ['maj6', 'M6', 'add6', 'add13'],
  ['69', '6add9', 'maj6/9'],
  ['m69', 'm6add9'],
  ['sus', '4'],
  ['7sus', 'sus7'],
  ['9sus', 'sus9'],
  ['13sus', 'sus13'],
  ['2', 'add2', '(add9)'],
  ['madd2'],
  ['add4'],
  ['madd4'],
  ['7(b9)', '7(♭9)', '7-9'],
  ['7(#9,b5)', '7(b5)(#9)'],
  ['7(9)'],
  ['7(13)'],
  ['m(b6)', 'maddb6'],
  ['alt', '7alt'],
];

const code = (text) => (text === '' ? '`""`' : '`' + text + '`');

function aliasRow(spellings) {
  const canonical = new Set(spellings.map((spelling) => normalizeSymbol(spelling)));
  if (canonical.size !== 1)
    throw new Error(`Alias row is inconsistent: ${spellings.join(', ')} -> ${[...canonical].join(', ')}`);
  const [symbol] = canonical;
  if (!TEMPLATES.some((template) => template.symbol === symbol))
    throw new Error(`Alias row names no catalogue chord: ${symbol}`);
  return `| ${spellings.map(code).join(', ')} | ${code(symbol)} |`;
}

export function renderCatalogue() {
  const lines = [
    '# Chord catalogue',
    '',
    `ChordLens includes ${TEMPLATES.length} immutable built-in templates. This file is generated from the actual definitions and the parser with \`npm run docs:chords\`.`,
    '',
    'Required roles must be played in strict mode; other roles may be omitted. Rootless and incomplete modes have explicit additional rules described in the [API](API.md). Example notes use C and musical degree order, not a prescribed voicing.',
    '',
    '| Symbol | Name | Category | Roles | Required | Example notes |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const template of TEMPLATES) {
    const roles = degreeOrder(template).map((iv) => template.labels[iv]);
    const required = template.required.map((iv) => template.labels[iv]);
    const example = roles.map((role) => spellChordNote('C', role));
    const symbol = template.symbol ? code(template.symbol) : '`""` (major)';
    lines.push(
      `| ${symbol} | ${template.fullName} | ${template.category} | ${roles.join(' ')} | ${required.join(' ')} | ${example.join(' ')} |`,
    );
  }
  lines.push(
    '',
    '## Common aliases',
    '',
    '| Input | Canonical symbol |',
    '| --- | --- |',
    ...ALIAS_ROWS.map(aliasRow),
    '',
    'Chord names are read as a quality, a number, and then any mix of suspensions (`sus2`, `sus4`), alterations (`b5`, `#5`, `b9`, `#9`, `#11`, `b13`), additions (`add9`, `add11`, `add13`) and omissions (`no3`, `no5`, `no7`, `no9`, `no11`, `no13`, or `omit…`). Parentheses, commas and inner slashes only separate the parts. The single letters `M` and `m` keep their case; words such as `maj`, `MIN` and `Dim` do not.',
    '',
    'A name that combines these parts without matching a row above still parses: `C7add13`, `Cm7add11` and `C13b9#11` yield their tones with `category: "computed"`. Detection only reports catalogue chords and any custom templates.',
    '',
    'A slash followed by a note names the bass: `Cmaj7/E`, `C6/9/E`. Roots are the letters A to G only; solfège names are not recognised, so `Do` is D with the `o` diminished sign.',
    '',
  );
  return lines.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await writeFile(new URL('../docs/CHORDS.md', import.meta.url), renderCatalogue());
  console.log(`Generated reference for ${TEMPLATES.length} chord types.`);
}
