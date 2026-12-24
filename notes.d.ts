import type { ParsedNote, PlayedNote } from './chord-analyzer.js';
export const NOTES_SHARP: readonly string[];
export const NOTES_FLAT: readonly string[];
export const LETTERS: readonly string[];
export const LETTER_TO_PITCH: Readonly<Record<string, number>>;
export function mod12(n: number): number;
export function normalizeAccidentals(text: unknown, expandX?: boolean): string;
export function parseNote(name: unknown): ParsedNote | null;
/** Number of sharps or flats in a note name. */
export function accidentalCount(name: string): number;
export function noteToMidi(name: string, octave: number): number | null;
export function parsePitch(value: unknown): PlayedNote | null;
export interface MidiNoteOptions {
  useFlats?: boolean;
  /** A note name that must match the MIDI pitch, e.g. "B#" for MIDI 60. */
  spelling?: string;
}
export function midiToNote(midi: number, options?: MidiNoteOptions): PlayedNote;
/** @deprecated Pass an options object instead of positional arguments. */
export function midiToNote(midi: number, useFlats: boolean, spelling?: string): PlayedNote;
export function noteNames(flat?: boolean): readonly string[];
export function rootName(pitch: number, flat?: boolean): string | undefined;
export function parseInterval(label: unknown): { degree: number; alteration: number; semitones: number } | null;
export function spellChordNote(root: string | ParsedNote, label: string): string;
export function popcount(n: number): number;
