import { describe, expect, it, vi } from 'vitest';
import { Emitter } from './emitter';
import { getSupport, isBrowser, isSecureContext } from './env';
import { isSpeechSynthesisVoice } from './voices';
import {
  TALKIE_ERROR_MESSAGES,
  TalkieError,
  toTalkieError,
  type TalkieErrorCode,
} from './errors';
import { clamp, isPlainObject, valuesEqual } from './utils';

describe('SSR-safe environment helpers (node)', () => {
  it('reports no browser and an unsupported environment', () => {
    expect(isBrowser()).toBe(false);
    expect(isSecureContext()).toBe(false);

    const support = getSupport();
    expect(support.speechSynthesis).toBe(false);
    expect(support.speechRecognition).toBe(false);
    expect(support.microphone).toBe(false);
    expect(support.voices).toBe(0);
    expect(support.level).toBe('none');
    expect(support.notes.length).toBeGreaterThan(0);
  });

  it('validates voice-like objects', () => {
    expect(isSpeechSynthesisVoice(null)).toBe(false);
    expect(isSpeechSynthesisVoice('Samantha')).toBe(false);
    expect(isSpeechSynthesisVoice({ name: 'A' })).toBe(false);
    expect(
      isSpeechSynthesisVoice({
        voiceURI: 'Samantha',
        name: 'Samantha',
        lang: 'en-US',
      }),
    ).toBe(true);
  });
});

describe('TalkieError', () => {
  it('has stable codes, default messages, and an abort flag', () => {
    const codes = Object.keys(TALKIE_ERROR_MESSAGES) as TalkieErrorCode[];
    for (const code of codes) {
      const error = new TalkieError(code);
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('TalkieError');
      expect(error.code).toBe(code);
      expect(error.message).toBe(TALKIE_ERROR_MESSAGES[code]);
    }

    expect(new TalkieError('aborted').isAbort).toBe(true);
    expect(new TalkieError('interrupted').isAbort).toBe(true);
    expect(new TalkieError('timeout').isAbort).toBe(false);
  });

  it('normalizes unknown thrown values', () => {
    const existing = new TalkieError('no-speech');
    expect(toTalkieError(existing)).toBe(existing);

    const fromError = toTalkieError(new Error('boom'));
    expect(fromError.code).toBe('unknown');
    expect(fromError.message).toBe('boom');
    expect(fromError.cause).toBeInstanceOf(Error);

    const fromString = toTalkieError('plain failure');
    expect(fromString.code).toBe('unknown');
    expect(fromString.message).toBe('plain failure');
  });
});

describe('Emitter', () => {
  interface Events extends Record<string, unknown> {
    ping: number;
  }

  it('subscribes, unsubscribes, and supports once()', () => {
    const emitter = new Emitter<Events>();
    const first = vi.fn();
    const second = vi.fn();

    const off = emitter.on('ping', first);
    emitter.once('ping', second);
    expect(emitter.listenerCount('ping')).toBe(2);

    emitter.emit('ping', 1);
    expect(first).toHaveBeenCalledWith(1);
    expect(second).toHaveBeenCalledTimes(1);
    expect(emitter.listenerCount('ping')).toBe(1);

    emitter.emit('ping', 2);
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);

    off();
    expect(emitter.listenerCount('ping')).toBe(0);
    emitter.emit('ping', 3);
    expect(first).toHaveBeenCalledTimes(2);
  });

  it('isolates listener errors and clears listeners', () => {
    const emitter = new Emitter<Events>();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const healthy = vi.fn();

    emitter.on('ping', () => {
      throw new Error('broken listener');
    });
    emitter.on('ping', healthy);

    expect(() => emitter.emit('ping', 7)).not.toThrow();
    expect(healthy).toHaveBeenCalledWith(7);
    expect(errorSpy).toHaveBeenCalledTimes(1);

    emitter.clear();
    expect(emitter.listenerCount('ping')).toBe(0);
    errorSpy.mockRestore();
  });
});

describe('utils', () => {
  it('clamps values and handles NaN', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(clamp(Number.NaN, 2, 10)).toBe(2);
  });

  it('detects plain objects', () => {
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject(Object.create(null))).toBe(true);
    expect(isPlainObject([])).toBe(false);
    expect(isPlainObject(new Date())).toBe(false);
    expect(isPlainObject(null)).toBe(false);
  });

  it('compares values shallowly with array support', () => {
    expect(valuesEqual(1, 1)).toBe(true);
    expect(valuesEqual({}, {})).toBe(false);
    expect(valuesEqual(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(valuesEqual(['a', 'b'], ['a', 'c'])).toBe(false);
    expect(valuesEqual(['a'], ['a', 'b'])).toBe(false);
  });
});
