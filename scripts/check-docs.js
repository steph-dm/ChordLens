import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { renderCatalogue } from './generate-catalogue.js';

// Every JavaScript example in the documentation is run, and every
// `console.log(...); // => value` comment is compared with what was printed.
const root = new URL('../', import.meta.url);
const docs = [
  'README.md',
  ...(await readdir(new URL('docs/', root))).filter((path) => path.endsWith('.md')).map((path) => 'docs/' + path),
];
const CAPTURE =
  'const __printed = []; console.log = (...values) => { __printed.push(values.length === 1 ? values[0] : values); };\n';
const REPORT = '\nprocess.stdout.write(JSON.stringify(__printed));\n';
const plain = (value) => JSON.parse(JSON.stringify(value));

let examples = 0;
let outputs = 0;
for (const path of docs) {
  const content = await readFile(new URL(path, root), 'utf8');
  for (const [index, match] of [...content.matchAll(/```js\r?\n([\s\S]*?)\r?\n```/g)].entries()) {
    const where = `JavaScript example ${index + 1} in ${path}`;
    const source = match[1];
    let printed;
    try {
      const stdout = execFileSync(process.execPath, ['--input-type=module'], {
        input: CAPTURE + source + REPORT,
        cwd: fileURLToPath(root),
        encoding: 'utf8',
        timeout: 10000,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      printed = JSON.parse(stdout);
    } catch (error) {
      console.error(`Failed ${where}`);
      if (error.stderr) console.error(String(error.stderr));
      throw error;
    }
    // The comments are JavaScript literals, in the order the lines print.
    const expected = [...source.matchAll(/\/\/ => (.*)$/gm)].map((comment) =>
      new Function(`return (${comment[1]});`)(),
    );
    assert.equal(printed.length, expected.length, `${where}: every console.log needs a "// => value" comment`);
    printed.forEach((value, line) => assert.deepEqual(value, plain(expected[line]), `${where}: output ${line + 1}`));
    examples++;
    outputs += expected.length;
  }
}
assert.equal(
  await readFile(new URL('docs/CHORDS.md', root), 'utf8'),
  renderCatalogue(),
  'Run npm run docs:chords after editing templates',
);
console.log(
  `Documentation checks passed: ${examples} examples with ${outputs} verified outputs, and an up-to-date chord catalogue.`,
);
