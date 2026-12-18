import { describe, expect, it } from 'vitest';
import {
  includesPhrase,
  matchYesNo,
  normalizeText,
  splitText,
} from './text';

describe('normalizeText', () => {
  it('lowercases, strips punctuation, and collapses whitespace', () => {
    expect(normalizeText("  What's the WEATHER, please?!  ")).toBe(
      'what s the weather please',
    );
  });

  it('preserves non-Latin scripts', () => {
    expect(normalizeText('வணக்கம், எப்படி இருக்கிறீர்கள்?')).toContain(
      'வணக்கம்',
    );
  });
});

describe('includesPhrase', () => {
  it('matches whole words, not substrings', () => {
    expect(includesPhrase("What's the weather in Paris?", 'weather')).toBe(true);
    expect(includesPhrase('yesterday was long', 'yes')).toBe(false);
    expect(includesPhrase('say yes, please', 'YES')).toBe(true);
  });

  it('matches multi-word phrases across punctuation', () => {
    expect(includesPhrase('Do it, now!', 'do it')).toBe(true);
    expect(includesPhrase('I do not agree', 'do it')).toBe(false);
  });

  it('rejects empty phrases', () => {
    expect(includesPhrase('anything', '   ')).toBe(false);
  });
});

describe('matchYesNo', () => {
  it('classifies common answers', () => {
    expect(matchYesNo('Yes')).toBe('yes');
    expect(matchYesNo('yep, go ahead')).toBe('yes');
    expect(matchYesNo('No, thank you')).toBe('no');
    expect(matchYesNo("don't")).toBe('no');
  });

  it('does not match substrings inside other words', () => {
    expect(matchYesNo('yesterday')).toBeNull();
    expect(matchYesNo('nothing much')).toBeNull();
  });

  it('uses the earliest phrase when both yes and no are present', () => {
    expect(matchYesNo('No, do it later')).toBe('no');
    expect(matchYesNo('Yes, not now')).toBe('yes');
  });

  it('supports custom word lists', () => {
    expect(
      matchYesNo('sure thing', { yesWords: ['of course'], noWords: ['never'] }),
    ).toBeNull();
    expect(
      matchYesNo('of course!', { yesWords: ['of course'], noWords: ['never'] }),
    ).toBe('yes');
  });
});

describe('splitText', () => {
  it('returns a single chunk for short text', () => {
    expect(splitText('Hello world.', 220)).toEqual(['Hello world.']);
  });

  it('returns no chunks for whitespace', () => {
    expect(splitText('   \n  ')).toEqual([]);
  });

  it('splits long text into bounded, non-empty chunks', () => {
    const sentence =
      'This is a reasonably long sentence that talks about voice interfaces, browsers, and accessibility. ';
    const input = sentence.repeat(12);
    const chunks = splitText(input, 120);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeGreaterThan(0);
      expect(chunk.length).toBeLessThanOrEqual(120);
    }
    expect(chunks.join(' ').replace(/\s+/g, ' ').trim()).toBe(
      input.replace(/\s+/g, ' ').trim(),
    );
  });

  it('handles very long words without splitting surrogate pairs', () => {
    const word = '😀'.repeat(120);
    const chunks = splitText(word, 40);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(40);
      expect(Array.from(chunk).every((char) => char === '😀')).toBe(true);
    }
    expect(chunks.join('')).toBe(word);
  });

  it('enforces a usable minimum chunk length', () => {
    // maxLength below 40 is clamped to 40.
    const chunks = splitText('a'.repeat(80), 10);
    expect(chunks.every((chunk) => chunk.length <= 40)).toBe(true);
  });
});
