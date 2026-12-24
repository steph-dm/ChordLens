import { mod12, parseInterval } from './notes.js';

const SEVENTHS = ['7', 'b7', 'bb7'];
const ALTERED = ['b9', '#9', '#11', 'b13'];
const ADDED = ['9', '11', '13', '#11', 'b6'];

/** Classify a chord by the roles it contains, for catalogue grouping. */
export function inferCategory(intervals, labels) {
  const roles = intervals.map((iv) => labels[iv]);
  const has = (...names) => names.some((name) => roles.includes(name));
  const hasSeventh = has(...SEVENTHS);
  if (roles.length === 2) return has('5') ? 'power' : 'dyad';
  if (!has('3', 'b3') && has('2', '4')) return 'suspended';
  if (has(...ALTERED) || (hasSeventh && has('b5', '#5') && !(has('b3') && has('b5')))) {
    return hasSeventh ? 'altered' : 'added';
  }
  if (hasSeventh) return has('9', '11', '13') ? 'extended' : 'seventh';
  if (has('6')) return 'sixth';
  if (has(...ADDED)) return 'added';
  return roles.length === 3 ? 'triad' : 'other';
}

/**
 * Validate a template definition and return its frozen public form.
 * `allowAnySymbol` is for chords built from a parsed name rather than registered.
 */
export function compileTemplate(definition, { allowAnySymbol = false } = {}) {
  if (!definition || typeof definition !== 'object') throw new TypeError('Template must be an object');
  const { symbol, fullName, intervals, required, labels, weight } = definition;
  if (typeof symbol !== 'string' || (!allowAnySymbol && /[\s()]/.test(symbol))) {
    throw new TypeError('Template symbol must be a string without spaces or parentheses');
  }
  if (typeof fullName !== 'string' || !fullName.trim())
    throw new TypeError('Template fullName must be a nonempty string');
  for (const [name, values] of [
    ['intervals', intervals],
    ['required', required],
  ]) {
    const invalid =
      !Array.isArray(values) ||
      values.length === 0 ||
      new Set(values).size !== values.length ||
      Array.from(values).some((iv) => !Number.isInteger(iv) || iv < 0 || iv > 11);
    if (invalid) throw new RangeError(`Invalid template ${name}`);
  }
  if (
    intervals.length < 2 ||
    !intervals.includes(0) ||
    !required.includes(0) ||
    required.some((iv) => !intervals.includes(iv))
  ) {
    throw new RangeError('Required tones must include the root and be a subset of at least two chord tones');
  }
  const consistent =
    labels &&
    typeof labels === 'object' &&
    labels[0] === 'R' &&
    Object.keys(labels).length === intervals.length &&
    intervals.every(
      (iv) =>
        Object.hasOwn(labels, iv) && parseInterval(labels[iv]) && mod12(parseInterval(labels[iv]).semitones) === iv,
    );
  if (!consistent) throw new RangeError('Every interval needs a theoretically consistent label; root label must be R');
  if (!Number.isFinite(weight) || weight < 0 || weight > 100)
    throw new RangeError('Template weight must be from 0 to 100');
  const category = definition.category === undefined ? inferCategory(intervals, labels) : definition.category;
  if (typeof category !== 'string' || !category) throw new TypeError('Category must be a nonempty string');
  return Object.freeze({
    symbol,
    fullName,
    category,
    weight,
    intervals: Object.freeze([...intervals]),
    required: Object.freeze([...required]),
    labels: Object.freeze({ ...labels }),
  });
}

export function compileTemplates(definitions) {
  if (!Array.isArray(definitions)) throw new TypeError('Templates must be an array');
  const seen = new Set();
  return Object.freeze(
    Array.from(definitions, (t) => {
      if (seen.has(t?.symbol)) throw new RangeError(`Duplicate template symbol: ${t.symbol}`);
      const compiled = compileTemplate(t);
      seen.add(compiled.symbol);
      return compiled;
    }),
  );
}

export const intervalMask = (intervals) => intervals.reduce((bits, iv) => bits | (1 << iv), 0);

/** Chord tones in musical degree order: R 3 5 7 9 11 13. */
export function degreeOrder(template) {
  const degree = (iv) => parseInterval(template.labels[iv]).degree;
  return [...template.intervals].sort((a, b) => degree(a) - degree(b) || a - b);
}

/**
 * Matching data derived from a public template. Kept apart from the template so
 * that bit masks and penalties never appear on the objects callers receive.
 */
export function templateInternals(template) {
  const size = template.intervals.length;
  const labelled = (...names) => intervalMask(template.intervals.filter((iv) => names.includes(template.labels[iv])));
  const thirdBits = labelled('3', 'b3');
  const degreeOf = (iv) => parseInterval(template.labels[iv]).degree;
  // Root, third and fifth; a suspended chord's 2nd or 4th stands in for its third.
  const triadBits =
    intervalMask(template.intervals.filter((iv) => [1, 3, 5].includes(degreeOf(iv)))) |
    (thirdBits ? 0 : labelled('2', '4'));
  return Object.freeze({
    template,
    symbol: template.symbol,
    labels: template.labels,
    weight: template.weight,
    size,
    ivBits: intervalMask(template.intervals),
    reqBits: intervalMask(template.required),
    sorted: Object.freeze([...template.intervals].sort((a, b) => a - b)),
    degreeSorted: Object.freeze(degreeOrder(template)),
    thirdBits,
    seventhBits: labelled('7', 'b7', 'bb7'),
    triadBits,
    omitPenalty: size >= 6 ? 1 : size >= 5 ? 2 : 3,
    hasPerfectFifth: template.labels[7] === '5',
    plainTriad: template.symbol === '' || template.symbol === 'm',
  });
}
