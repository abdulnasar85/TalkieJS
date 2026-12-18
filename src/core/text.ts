import { DEFAULT_CHUNK_LENGTH, DEFAULT_NO_WORDS, DEFAULT_YES_WORDS } from './constants';

/**
 * Normalizes text for matching: Unicode NFKC, lowercase, punctuation to
 * spaces, collapsed whitespace. Works for non-Latin scripts as well.
 */
export function normalizeText(value: string): string {
  if (!value) return '';
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** True when `phrase` appears in `haystack` as whole words (not a substring). */
export function includesPhrase(haystack: string, phrase: string): boolean {
  const normalizedPhrase = normalizeText(phrase);
  if (!normalizedPhrase) return false;
  return ` ${normalizeText(haystack)} `.includes(` ${normalizedPhrase} `);
}

export type YesNo = 'yes' | 'no' | null;

export interface YesNoMatchOptions {
  yesWords?: readonly string[];
  noWords?: readonly string[];
}

interface PhraseHit {
  index: number;
  length: number;
}

function findPhrase(padded: string, words: readonly string[]): PhraseHit | null {
  let best: PhraseHit | null = null;
  for (const word of words) {
    const phrase = normalizeText(word);
    if (!phrase) continue;
    const index = padded.indexOf(` ${phrase} `);
    if (index === -1) continue;
    if (!best || phrase.length > best.length) {
      best = { index, length: phrase.length };
    }
  }
  return best;
}

/**
 * Classifies a transcript as yes/no using whole-word matching. When both a yes
 * and a no phrase are present, the phrase that appears first wins; ties go to
 * the longer phrase.
 */
export function matchYesNo(
  input: string,
  options: YesNoMatchOptions = {},
): YesNo {
  const padded = ` ${normalizeText(input)} `;
  if (padded.trim() === '') return null;

  const yes = findPhrase(padded, options.yesWords ?? DEFAULT_YES_WORDS);
  const no = findPhrase(padded, options.noWords ?? DEFAULT_NO_WORDS);

  if (!yes) return no ? 'no' : null;
  if (!no) return 'yes';
  if (yes.index !== no.index) return yes.index < no.index ? 'yes' : 'no';
  return yes.length >= no.length ? 'yes' : 'no';
}

function hardSplit(word: string, maxLength: number): string[] {
  // Count UTF-16 code units (matching String#length) while keeping surrogate
  // pairs together.
  const chunks: string[] = [];
  let current = '';
  for (const character of Array.from(word)) {
    if (current && current.length + character.length > maxLength) {
      chunks.push(current);
      current = '';
    }
    current += character;
  }
  if (current) chunks.push(current);
  return chunks;
}

function packWords(text: string, maxLength: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxLength) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      chunks.push(...hardSplit(word, maxLength));
      continue;
    }

    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxLength) {
      current += ` ${word}`;
    } else {
      chunks.push(current);
      current = word;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function splitLongPiece(piece: string, maxLength: number): string[] {
  // Prefer clause boundaries, then words, then hard character splits.
  const clauses = piece.match(/[^,;:—–]+[,;:—–]*(?:\s+|$)/g) ?? [piece];
  const pieces: string[] = [];

  for (const rawClause of clauses) {
    const clause = rawClause.trim();
    if (!clause) continue;
    if (clause.length <= maxLength) {
      pieces.push(clause);
    } else {
      pieces.push(...packWords(clause, maxLength));
    }
  }

  return pieces;
}

/**
 * Splits long text into speech-friendly chunks. Browsers (notably Chrome) can
 * stall on very long utterances, so TalkieJS speaks text in sentence-sized
 * chunks and merges adjacent pieces up to `maxLength`.
 */
export function splitText(
  text: string,
  maxLength: number = DEFAULT_CHUNK_LENGTH,
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const max = Math.max(40, Math.floor(maxLength));
  if (clean.length <= max) return [clean];

  const sentences =
    clean.match(/[^.!?。！？]+[.!?。！？]*(?:\s+|$)/g) ?? [clean];
  const pieces: string[] = [];

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (trimmed.length <= max) {
      pieces.push(trimmed);
    } else {
      pieces.push(...splitLongPiece(trimmed, max));
    }
  }

  const chunks: string[] = [];
  let current = '';

  for (const piece of pieces) {
    if (!current) {
      current = piece;
    } else if (current.length + 1 + piece.length <= max) {
      current += ` ${piece}`;
    } else {
      chunks.push(current);
      current = piece;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
