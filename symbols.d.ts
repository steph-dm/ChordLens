import type { TemplateDefinition } from './chord-analyzer.js';
/** Canonical form of a chord type; text the grammar cannot read is returned unchanged. */
export function normalizeSymbol(raw?: string): string;
export interface ParsedChordType {
  /** Canonical symbol, without omissions. */
  symbol: string;
  /** Omitted degrees in ascending order, from `(no5)` and similar. */
  omissions: number[];
  /** Tones of a chord the built-in catalogue does not list; null when it does. */
  definition: TemplateDefinition | null;
}
/** Reads a chord type such as `m7b5` or `7(b9,#11)`; null when it is not one. */
export function parseChordType(raw: string): ParsedChordType | null;
export interface ParsedChordSymbol {
  root: string;
  rootPitchClass: number;
  symbol: string;
  bass: string | null;
  bassPitchClass: number | null;
  name: string;
}
/** Parses syntax; use ChordAnalyzer.parseChord to validate supported chord types. */
export function parseChordSymbol(value: unknown): ParsedChordSymbol | null;
