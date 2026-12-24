import { normalizeAccidentals, parseNote } from './notes.js';
import { TEMPLATES } from './templates.js';
import { intervalMask } from './template-utils.js';

// A chord type is read as: quality, number, then any mix of suspensions,
// alterations, additions and omissions. The parts are turned into one canonical
// name; that name (or, failing that, its pitch content) selects a catalogue
// template, and a name the catalogue lacks still yields the chord's tones.

const BY_SYMBOL = new Map(TEMPLATES.map((template) => [template.symbol, template]));
const BY_MASK = new Map();
for (const template of TEMPLATES) {
  const mask = intervalMask(template.intervals);
  if (!BY_MASK.has(mask)) BY_MASK.set(mask, template);
}

const ALTERATIONS = { b5: 6, '#5': 8, b9: 1, '#9': 3, '#11': 6, b13: 8, b6: 8 };
const ADDITIONS = { 9: 2, 11: 5, 13: 9, b9: 1, '#9': 3, '#11': 6, b13: 8 };
const ALTERED_TONES = [
  [0, 'R'],
  [1, 'b9'],
  [3, '#9'],
  [4, '3'],
  [6, 'b5'],
  [8, 'b13'],
  [10, 'b7'],
];
const ORDINALS = { 3: '3rd', 5: '5th', 7: '7th', 9: '9th', 11: '11th', 13: '13th' };
const OMISSION = /(?:no|omit)(13|11|9|7|5|3)(?:rd|th)?/iy;

const QUALITY = {
  halfDiminished: /half-?diminished|hdim|ø/iy,
  diminished: /diminished|dim/iy,
  diminishedCircle: /o(?!mit)/y,
  augmented: /augmented|aug/iy,
  plus: /\+/y,
  dominant: /dominant|dom/iy,
  majorWord: /major|maj|ma(?=\d|\||$)/iy,
  minorWord: /minor|min|mi(?=\d|\||$)/iy,
  majorLetter: /M/y,
  minorLetter: /m/y,
  minorDash: /-(?!5)/y,
};
const MODIFIER = {
  number: /69|13|11|9|7|6|5|4|2/y,
  majorSeventhWord: /major|maj|ma(?=\d)/iy,
  altered: /alt(?:ered)?/iy,
  suspended: /sus(24|2\|4|2|4)?/iy,
  suspendedNumber: /13|11|9|7/y,
  addition: /add([#b]?)(13|11|9|6|4|2)/iy,
  majorSeventhNumber: /(?:major|maj|ma)(13|11|9|7)/iy,
  majorSeventhLetter: /M(13|11|9|7)/y,
  alteration: /([#b+-])(13|11|9|6|5|4)/y,
  sharpFive: /\+|aug/iy,
  laterNumber: /13|11|9|6/y,
};

function prepare(raw) {
  return normalizeAccidentals(raw, false)
    .replace(/[Δ△^]/g, 'maj')
    .replace(/Ø/g, 'ø')
    .replace(/°/g, 'dim')
    .replace(/−/g, '-');
}

// Parentheses, commas and inner slashes only separate parts: 7(b9,#11), 6/9.
function separate(text) {
  if (text.includes('|')) return null;
  let open = false;
  let length = 0;
  for (const char of text) {
    if (char === '(') {
      if (open) return null;
      open = true;
      length = 0;
    } else if (char === ')') {
      if (!open || !length) return null;
      open = false;
    } else if (open) {
      length++;
    }
  }
  if (open) return null;
  if (/(?:^|[(,/])[,/]|[,/](?:$|[),/])/.test(text)) return null;
  return text.replace(/[(),/]/g, '|');
}

function parseDescriptor(text) {
  const d = {
    third: 'major',
    triad: 'plain',
    seventh: null,
    ext: 0,
    six: false,
    power: false,
    altered: false,
    sus: new Set(),
    alts: new Set(),
    adds: new Set(),
    omit: new Set(),
  };
  let at = 0;
  const eat = (pattern) => {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (found) at = pattern.lastIndex;
    return found;
  };
  const skip = () => {
    while (text[at] === '|') at++;
  };

  // 1. Quality. Words are case-insensitive; the single letters M and m are not.
  let quality = null;
  let majorSeventh = false;
  skip();
  if (eat(QUALITY.halfDiminished)) quality = 'hdim';
  else if (eat(QUALITY.diminished) || eat(QUALITY.diminishedCircle)) quality = 'dim';
  else if (eat(QUALITY.augmented) || eat(QUALITY.plus)) quality = 'aug';
  else if (eat(QUALITY.dominant)) quality = 'dom';
  else if (eat(QUALITY.majorWord)) quality = 'major';
  else if (eat(QUALITY.minorWord)) quality = 'minor';
  else if (eat(QUALITY.majorLetter)) quality = 'major';
  else if (eat(QUALITY.minorLetter) || eat(QUALITY.minorDash)) quality = 'minor';
  if (quality === 'major') majorSeventh = true;
  if (quality === 'minor' || quality === 'dim' || quality === 'aug') {
    const before = at;
    skip();
    if (eat(MODIFIER.majorSeventhWord) || eat(QUALITY.majorLetter)) majorSeventh = true;
    else at = before;
  }

  // 2. Number.
  skip();
  const token = eat(MODIFIER.number)?.[0] ?? null;
  const number = token === null ? null : Number(token);
  const stacked = number === 7 || number === 9 || number === 11 || number === 13;
  const seventhOf = (plain) => (majorSeventh ? 'major' : plain);
  if (quality === 'minor' || quality === 'dim' || quality === 'hdim') d.third = 'minor';
  if (quality === 'dim') d.triad = 'dim';
  if (quality === 'aug') d.triad = 'aug';

  if (quality === 'hdim') {
    if (number !== null && (!stacked || number === 13)) return null;
    d.alts.add('b5');
    d.seventh = 'minor';
    d.ext = number ?? 7;
  } else if (quality === 'dim') {
    if (stacked || (number === null && majorSeventh)) {
      d.seventh = seventhOf('dim');
      d.ext = number ?? 7;
    } else if (number !== null) return null;
  } else if (quality === 'aug') {
    if (stacked || (number === null && majorSeventh)) {
      d.seventh = seventhOf('minor');
      d.ext = number ?? 7;
    } else if (number !== null && number !== 5) return null;
  } else if (quality === 'dom') {
    if (number !== null && !stacked) return null;
    d.seventh = 'minor';
    d.ext = number ?? 7;
  } else if (stacked) {
    d.seventh = seventhOf('minor');
    d.ext = number;
  } else if (number === null) {
    if (quality === 'minor' && majorSeventh) {
      d.seventh = 'major';
      d.ext = 7;
    }
  } else if (number === 6 || number === 69) {
    d.six = true;
    if (number === 69) d.adds.add('9');
  } else if (number === 2 && quality !== 'major') {
    d.adds.add('9');
  } else if (number === 4 && quality === null) {
    d.sus.add(4);
  } else if (number === 5 && quality === null) {
    d.power = true;
  } else return null;

  // 3. Modifiers, in any order. Saying the same thing twice is an error.
  const said = new Set();
  const repeated = (part) => said.size === said.add(part).size;
  for (skip(); at < text.length; skip()) {
    let found;
    if ((found = eat(OMISSION))) {
      if (repeated('no' + found[1])) return null;
      d.omit.add(Number(found[1]));
    } else if (eat(MODIFIER.altered)) {
      if (repeated('alt')) return null;
      d.altered = true;
    } else if ((found = eat(MODIFIER.suspended))) {
      const which = found[1];
      if (repeated(!which || which.includes('4') ? 'sus4' : 'sus2')) return null;
      if (!which || which.includes('4')) d.sus.add(4);
      if (which?.includes('2')) d.sus.add(2);
      const later = which ? null : eat(MODIFIER.suspendedNumber);
      if (later) {
        if (d.ext || d.six) return null;
        d.ext = Number(later[0]);
        d.seventh = seventhOf('minor');
      }
    } else if ((found = eat(MODIFIER.addition))) {
      const degree = { 2: '9', 4: '11' }[found[2]] ?? found[2];
      const label = found[1] + degree;
      // An altered addition is the same word as the alteration: b9 and addb9.
      if (repeated(found[1] ? label : 'add' + label)) return null;
      if (label === '6') d.adds.add('6');
      else if (label === 'b6') d.alts.add('b6');
      else if (label in ADDITIONS) d.adds.add(label);
      else return null;
    } else if ((found = eat(MODIFIER.majorSeventhNumber) ?? eat(MODIFIER.majorSeventhLetter))) {
      if (repeated('maj') || d.seventh === 'major') return null;
      d.seventh = 'major';
      d.ext = Math.max(d.ext, Number(found[1]));
    } else if ((found = eat(MODIFIER.alteration))) {
      const sign = found[1] === '+' ? '#' : found[1] === '-' ? 'b' : found[1];
      const label = sign + found[2] === '#4' ? '#11' : sign + found[2];
      if (!(label in ALTERATIONS) || repeated(label)) return null;
      d.alts.add(label);
    } else if (eat(MODIFIER.sharpFive)) {
      if (repeated('#5')) return null;
      d.alts.add('#5');
    } else if (text[at - 1] === '|' && (found = eat(MODIFIER.laterNumber))) {
      // A separated number extends the chord: 6/9, 7(13), 7/6.
      const later = Number(found[0]);
      if (repeated('number' + later)) return null;
      if (later === 9 && d.six) d.adds.add('9');
      else if (later === 6 && d.ext >= 7) d.adds.add('13');
      else if (later > 7 && d.ext >= 7 && later > d.ext) d.ext = later;
      else return null;
    } else return null;
  }
  return settle(d);
}

// Resolve the parts into one consistent description, or null for a contradiction.
function settle(d) {
  const modified = d.sus.size || d.alts.size || d.adds.size;
  if (d.power) return modified || d.altered ? null : d;
  if (d.altered) {
    const dominant = d.third === 'major' && d.triad === 'plain' && !d.six && d.seventh !== 'major';
    if (!dominant || modified || (d.ext && d.ext !== 7)) return null;
    d.ext = 7;
    d.seventh = 'minor';
    return d;
  }
  if (d.sus.size) {
    if (d.third === 'minor' || d.triad !== 'plain') return null;
    d.third = null;
  }
  if (d.adds.has('6')) {
    d.adds.delete('6');
    d.six = true;
  }
  const seventh = d.ext >= 7;
  if (d.six && d.triad !== 'plain') return null;
  if (d.six && seventh) {
    d.six = false;
    d.adds.add('13');
  }
  if (d.triad === 'aug') {
    if (d.alts.has('b5')) return null;
    d.alts.delete('#5');
    if (seventh) {
      d.triad = 'plain';
      d.alts.add('#5');
    }
  }
  if (d.triad === 'dim') {
    if (d.alts.has('#5')) return null;
    d.alts.delete('b5');
  }
  if (d.alts.has('b6') && seventh) {
    d.alts.delete('b6');
    d.alts.add('b13');
  }
  for (const label of [...d.adds]) {
    const degree = Number(label.replace(/[#b]/g, ''));
    if (seventh && label !== String(degree)) {
      d.adds.delete(label);
      d.alts.add(label);
    } else if (seventh && degree <= d.ext) {
      d.adds.delete(label);
    }
  }
  return d;
}

function descriptorTones(d) {
  if (d.altered) return new Map(ALTERED_TONES);
  const tones = new Map([[0, 'R']]);
  let valid = true;
  const put = (pitchClass, label) => {
    if (tones.has(pitchClass) && tones.get(pitchClass) !== label) valid = false;
    tones.set(pitchClass, label);
  };
  if (d.power) return tones.set(7, '5');
  if (d.third === 'major') put(4, '3');
  if (d.third === 'minor') put(3, 'b3');
  if (d.sus.has(2)) put(2, '2');
  if (d.sus.has(4)) put(5, '4');
  const flatFive = d.triad === 'dim' || d.alts.has('b5');
  const sharpFive = d.triad === 'aug' || d.alts.has('#5');
  if (flatFive) put(6, 'b5');
  if (sharpFive) put(8, '#5');
  if (!flatFive && !sharpFive) put(7, '5');
  if (d.six) put(9, '6');
  if (d.seventh === 'minor') put(10, 'b7');
  if (d.seventh === 'major') put(11, '7');
  if (d.seventh === 'dim') put(9, 'bb7');
  if (d.ext >= 9 && !d.alts.has('b9') && !d.alts.has('#9')) tones.set(2, '9');
  if (d.ext >= 11 && !d.alts.has('#11') && tones.get(5) !== '4') {
    // A natural 11th is left out of 13th chords with a major third.
    if (!(d.ext === 13 && d.third === 'major')) put(5, '11');
  }
  if (d.ext >= 13 && !d.alts.has('b13')) put(9, '13');
  for (const label of d.alts) {
    if (label !== 'b5' && label !== '#5') put(ALTERATIONS[label], label);
  }
  for (const label of d.adds) put(ADDITIONS[label], label);
  return valid ? tones : null;
}

function byDegree(labels) {
  const degree = (label) => Number(label.replace(/[#b]/g, ''));
  return [...labels].sort((a, b) => degree(a) - degree(b) || (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Canonical name of a description. With `roman`, the triad quality is left to
 * the numeral (ii, vii°, I+) and `drop` removes the fifth the numeral already shows.
 */
function descriptorName(d, { roman = false, drop = null } = {}) {
  if (d.power) return '5';
  if (d.altered) return '7alt';
  const seventh = d.ext >= 7;
  const minor = d.third === 'minor';
  let base;
  if (!seventh) {
    const quality = d.triad === 'dim' ? 'dim' : d.triad === 'aug' ? 'aug' : minor ? 'm' : '';
    base = (roman ? '' : quality) + (d.six ? (d.adds.has('9') ? '6/9' : '6') : '');
  } else {
    const quality = d.triad === 'dim' ? 'dim' : minor ? 'm' : '';
    const major = d.seventh === 'major' ? (quality && !roman ? 'Maj' : 'maj') : '';
    base = (roman ? '' : quality) + major + d.ext;
  }
  const sus = d.sus.has(2) && d.sus.has(4) ? 'sus2sus4' : d.sus.has(4) ? 'sus4' : d.sus.has(2) ? 'sus2' : '';
  const alterations = byDegree([...d.alts].filter((label) => label !== drop)).join('');
  const additions = byDegree([...d.adds].filter((label) => !(label === '9' && d.six && !seventh)))
    .map((label) => 'add' + label)
    .join('');
  const head = base + sus;
  // A leading accidental would read as part of the root: C(b5), not Cb5.
  return (head === '' && alterations ? `(${alterations})` : head + alterations) + additions;
}

function descriptorFullName(d) {
  const ordinal = ORDINALS[d.ext];
  const word = (label) => label.replace('#', 'Sharp ').replace('b', 'Flat ');
  let name;
  if (d.ext < 7) {
    const triad = { dim: 'Diminished', aug: 'Augmented' }[d.triad];
    name = triad ?? (d.third === 'minor' ? 'Minor' : d.third === 'major' ? 'Major' : '');
    if (d.six) name += d.adds.has('9') ? ' 6/9' : ' 6th';
  } else if (d.triad === 'dim') {
    name = (d.seventh === 'major' ? 'Diminished Major ' : 'Diminished ') + ordinal;
  } else if (d.third === 'minor') {
    name = (d.seventh === 'major' ? 'Minor-Major ' : 'Minor ') + ordinal;
  } else {
    name = (d.seventh === 'major' ? 'Major ' : 'Dominant ') + ordinal;
  }
  if (d.sus.has(2)) name += ' Suspended 2nd';
  if (d.sus.has(4)) name += ' Suspended 4th';
  for (const label of byDegree(d.alts)) name += ' ' + word(label);
  for (const label of byDegree(d.adds)) {
    if (!(label === '9' && d.six && d.ext < 7)) name += ' Add ' + word(label);
  }
  return name.trim();
}

const omissionSuffix = (degrees) => degrees.map((degree) => `(no${degree})`).join('');

/** "(no 3rd, no 5th)" for a list of omitted degrees, or an empty string. */
export function omissionWords(degrees) {
  return degrees.length ? ` (${degrees.map((degree) => 'no ' + ORDINALS[degree]).join(', ')})` : '';
}

/**
 * Read a chord type such as `m7b5`, `maj7(#11)`, `7sus4(b9)` or `-Δ9(no5)`.
 * Returns null when the text is not a chord type the grammar understands.
 * `definition` is set only when the catalogue has no template for the chord.
 */
export function parseChordType(raw) {
  if (typeof raw !== 'string') throw new TypeError('Chord symbol must be a string');
  const separated = separate(prepare(raw));
  const d = separated === null ? null : parseDescriptor(separated);
  if (!d) return null;
  const name = descriptorName(d);
  const omissions = [...d.omit].sort((a, b) => a - b);
  let template = BY_SYMBOL.get(name) ?? null;
  let definition = null;
  if (!template) {
    const tones = descriptorTones(d);
    if (!tones) return null;
    const intervals = [...tones.keys()].sort((a, b) => a - b);
    template = BY_MASK.get(intervalMask(intervals)) ?? null;
    if (!template) {
      // Only a natural fifth may be left out of a chord of four or more tones.
      const required = intervals.filter((iv) => !(tones.get(iv) === '5' && intervals.length > 3));
      definition = {
        symbol: name,
        fullName: descriptorFullName(d),
        intervals,
        required,
        labels: Object.fromEntries(tones),
        weight: 0,
      };
    }
  }
  return { symbol: template ? template.symbol : name, omissions, definition };
}

/** Canonical form of a chord type; text the grammar cannot read is returned unchanged. */
export function normalizeSymbol(raw = '') {
  if (typeof raw !== 'string') throw new TypeError('Chord symbol must be a string');
  const parsed = parseChordType(raw);
  return parsed ? parsed.symbol + omissionSuffix(parsed.omissions) : prepare(raw);
}

/**
 * Split trailing omissions from text the grammar cannot read, so that a custom
 * symbol such as `quartal(no5)` still resolves.
 */
export function splitOmissions(raw) {
  const text = prepare(raw);
  const omissions = [];
  let end = text.length;
  let repeated = false;
  // A repeated degree is already an error. Stopping there also bounds the number of
  // searches, each of which scans the whole text in WebKit.
  while (!repeated) {
    const found = text.slice(0, end).match(/\(?(?:no|omit)(13|11|9|7|5|3)(?:rd|th)?\)?$/i);
    if (!found) break;
    const degree = Number(found[1]);
    repeated = omissions.includes(degree);
    omissions.push(degree);
    end = found.index;
  }
  return { symbol: text.slice(0, end), omissions: omissions.sort((a, b) => a - b), repeated };
}

/** The part of a chord name that follows a Roman numeral: ii`7`, vii°`7`, V`7b9`. */
export function romanSuffix(symbol, drop = null) {
  const separated = separate(prepare(symbol));
  const d = separated === null ? null : parseDescriptor(separated);
  if (!d) return symbol;
  return descriptorName(d, { roman: true, drop }) + omissionSuffix([...d.omit].sort((a, b) => a - b));
}

export { omissionSuffix };

// The final slash is a bass only when followed by a note: C6/9 remains intact.
export function parseChordSymbol(value) {
  if (typeof value !== 'string') return null;
  const clean = normalizeAccidentals(value, false);
  const m = clean.match(/^([A-Ga-g](?:#+|b+|x)?)(.*)$/);
  if (!m) return null;
  const root = parseNote(m[1]);
  let suffix = m[2];
  let bass = null;
  const slash = suffix.match(/\/([A-Ga-g](?:#+|b+|x)?)$/);
  if (slash) {
    bass = parseNote(slash[1]);
    suffix = suffix.slice(0, slash.index);
  }
  const symbol = normalizeSymbol(suffix);
  return {
    root: root.name,
    rootPitchClass: root.pitch,
    symbol,
    bass: bass?.name ?? null,
    bassPitchClass: bass?.pitch ?? null,
    name: root.name + symbol + (bass ? '/' + bass.name : ''),
  };
}
