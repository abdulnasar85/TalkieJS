import { describe, expect, it } from 'vitest';
import {
  getVoiceKey,
  getVoiceLabel,
  groupVoicesByLanguage,
  languageMatches,
  resolveVoice,
} from './voices';

function makeVoice(
  name: string,
  overrides: Partial<SpeechSynthesisVoice> = {},
): SpeechSynthesisVoice {
  return {
    name,
    lang: 'en-US',
    voiceURI: name,
    localService: true,
    default: false,
    ...overrides,
  } as SpeechSynthesisVoice;
}

const VOICES = [
  makeVoice('Samantha', { lang: 'en-US', default: true, localService: true }),
  makeVoice('Google US English', {
    lang: 'en-US',
    voiceURI: 'Google US English',
    localService: false,
  }),
  makeVoice('Thomas', { lang: 'fr-FR', voiceURI: 'com.apple.voice.thomas' }),
  makeVoice('Amelie', { lang: 'fr-CA' }),
];

describe('languageMatches', () => {
  it('matches exact and base languages, ignoring case and separators', () => {
    expect(languageMatches('en-US', 'en-us')).toBe(true);
    expect(languageMatches('en-US', 'en-GB')).toBe(true);
    expect(languageMatches('en_US', 'en-US')).toBe(true);
    expect(languageMatches('fr-FR', 'en-US')).toBe(false);
  });
});

describe('resolveVoice', () => {
  it('falls back to a matching-language default voice for auto', () => {
    expect(resolveVoice(undefined, VOICES)?.name).toBe('Samantha');
    expect(resolveVoice(null, VOICES, 'fr-FR')?.name).toBe('Thomas');
  });

  it('resolves by URI, then exact name (case-insensitive), then unique partial name', () => {
    expect(resolveVoice('com.apple.voice.thomas', VOICES)?.name).toBe('Thomas');
    expect(resolveVoice('samantha', VOICES)?.name).toBe('Samantha');
    expect(resolveVoice('Google US', VOICES)?.name).toBe('Google US English');
  });

  it('accepts a voice object and prefers the live instance', () => {
    const live = VOICES[1]!;
    expect(resolveVoice(live, VOICES)).toBe(live);

    const stale = makeVoice('Google US English', {
      lang: 'en-US',
      default: true,
    });
    expect(resolveVoice(stale, VOICES)?.voiceURI).toBe('Google US English');
  });

  it('resolves preference objects by uri, name, lang, or default', () => {
    expect(resolveVoice({ uri: 'com.apple.voice.thomas' }, VOICES)?.name).toBe(
      'Thomas',
    );
    expect(resolveVoice({ name: 'AMELIE' }, VOICES)?.name).toBe('Amelie');
    expect(resolveVoice({ lang: 'fr-CA' }, VOICES)?.name).toBe('Amelie');
    expect(resolveVoice({ default: true }, VOICES)?.name).toBe('Samantha');
  });

  it('falls back to the language/default voice when a preference is unknown', () => {
    expect(resolveVoice('Missing Voice', VOICES)?.name).toBe('Samantha');
    expect(resolveVoice('Missing Voice', VOICES, 'fr-CA')?.name).toBe(
      'Amelie',
    );
  });

  it('returns null when no voices exist', () => {
    expect(resolveVoice(undefined, [])).toBeNull();
    expect(resolveVoice('Samantha', [])).toBeNull();
  });
});

describe('voice helpers', () => {
  it('builds stable keys', () => {
    expect(getVoiceKey(null)).toBe('');
    expect(getVoiceKey('Samantha')).toBe('Samantha');
    expect(getVoiceKey({ name: 'Samantha', lang: 'en-US' })).toBe('Samantha');
    expect(getVoiceKey(VOICES[0]!)).toBe('Samantha');
  });

  it('labels service type and default status', () => {
    expect(getVoiceLabel(VOICES[0]!)).toBe(
      'Samantha (en-US · on-device · default)',
    );
    expect(getVoiceLabel(VOICES[1]!)).toBe(
      'Google US English (en-US · network)',
    );
  });

  it('groups voices by language, sorted', () => {
    const groups = groupVoicesByLanguage(VOICES);
    expect(groups.map((group) => group.lang)).toEqual([
      'en-US',
      'fr-CA',
      'fr-FR',
    ]);
    expect(groups[0]?.voices.map((voice) => voice.name)).toEqual([
      'Google US English',
      'Samantha',
    ]);
  });
});
