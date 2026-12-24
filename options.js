export function objectOptions(value, allowed, label = 'Options') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${label} must be an object`);
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) throw new TypeError(`Unknown option: ${key}`);
  }
  return value;
}

export function integer(value, name, min, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be an integer from ${min} to ${max}`);
  }
  return value;
}

export function boolean(value, name) {
  if (typeof value !== 'boolean') throw new TypeError(`${name} must be a boolean`);
  return value;
}

export function choice(value, name, allowed) {
  if (!allowed.includes(value)) throw new RangeError(`${name} must be one of: ${allowed.join(', ')}`);
  return value;
}

/** Copy only the defined entries, so `{ key: undefined }` never overrides a default. */
export function defined(options) {
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
}

/**
 * Resolve the accidental preference from the `accidentals` option and its legacy
 * boolean alias `useFlats`. An explicit `accidentals` wins over `useFlats`.
 */
export function accidentalPreference(options, fallback) {
  if (options.accidentals !== undefined) return choice(options.accidentals, 'accidentals', ['auto', 'sharps', 'flats']);
  if (options.useFlats !== undefined) return boolean(options.useFlats, 'useFlats') ? 'flats' : 'sharps';
  return fallback;
}
