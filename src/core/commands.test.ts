import { describe, expect, it, vi } from 'vitest';
import { Talkie } from './Talkie';
import { compileCommand, defineCommand } from './commands';
import type { TalkieCommand } from './types';

describe('compileCommand', () => {
  it('matches string phrases case-insensitively as whole words', () => {
    const compiled = compileCommand({
      name: 'weather',
      patterns: ['weather', 'forecast'],
      handler: () => undefined,
    });
    expect(compiled.matcher("What's the weather?").matched).toBe(true);
    expect(compiled.matcher('give me a FORECAST').matched).toBe(true);
    expect(compiled.matcher('weatherproof jacket').matched).toBe(false);
  });

  it('uses regex matches and ignores global state', () => {
    const compiled = compileCommand({
      name: 'city',
      patterns: [/weather in (?<city>[\p{L}\s]+?)(?:\?|$)/giu],
      handler: () => undefined,
    });
    const first = compiled.matcher('Weather in Paris?');
    const second = compiled.matcher('Weather in Paris?');
    expect(first.matched).toBe(true);
    expect(first.match?.groups?.city).toBe('Paris');
    expect(second.matched).toBe(true);
  });

  it('treats missing patterns as a catch-all', () => {
    const compiled = compileCommand({ name: 'fallback', handler: () => 1 });
    expect(compiled.matcher('anything').matched).toBe(true);
  });

  it('supports predicate functions and isolates errors', () => {
    const compiled = compileCommand({
      name: 'predicate',
      patterns: (input) => input.startsWith('hey'),
      handler: () => undefined,
    });
    expect(compiled.matcher('hey there').matched).toBe(true);
    expect(compiled.matcher('hello').matched).toBe(false);

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = compileCommand({
      name: 'broken',
      patterns: () => {
        throw new Error('boom');
      },
      handler: () => undefined,
    });
    expect(broken.matcher('x').matched).toBe(false);
    errorSpy.mockRestore();
  });

  it('defineCommand returns the same object', () => {
    const command = defineCommand({ name: 'x', handler: () => undefined });
    expect(command.name).toBe('x');
  });
});

describe('Talkie command dispatch without a browser', () => {
  it('constructs safely and reports idle state', () => {
    const talkie = new Talkie();
    expect(talkie.state).toBe('idle');
    expect(talkie.getVoices()).toEqual([]);
    expect(talkie.getCommands()).toEqual([]);
    talkie.destroy();
  });

  it('dispatches the first matching command and returns its result', async () => {
    const talkie = new Talkie();
    const received: string[] = [];

    talkie.registerCommand({
      name: 'weather',
      patterns: [/weather in (?<city>.+)/i],
      handler: (input, match) => {
        received.push(input, match?.groups?.city ?? '');
        return `It is sunny in ${match?.groups?.city ?? 'your city'}.`;
      },
    });

    const result = await talkie.dispatch('weather in Paris');
    expect(result?.command.name).toBe('weather');
    expect(result?.result).toBe('It is sunny in Paris.');
    expect(received).toEqual(['weather in Paris', 'Paris']);
    expect(await talkie.dispatch('play music')).toBeNull();
    talkie.destroy();
  });

  it('replaces commands with the same name and supports unregistering', async () => {
    const talkie = new Talkie();
    const first = talkie.registerCommand({
      name: 'hello',
      patterns: ['hello'],
      handler: () => 'first',
    });
    expect(talkie.getCommands()).toHaveLength(1);

    const replacement: TalkieCommand = {
      name: 'hello',
      patterns: ['hello'],
      handler: () => 'second',
    };
    talkie.registerCommand(replacement);
    expect(talkie.getCommands()).toHaveLength(1);
    expect((await talkie.dispatch('hello'))?.result).toBe('second');

    // The stale unregister function does not remove the replacement.
    first();
    expect(talkie.getCommands()).toHaveLength(1);

    const unregister = talkie.registerCommand({
      name: 'bye',
      patterns: ['bye'],
      handler: () => 'bye',
    });
    expect(talkie.getCommands()).toHaveLength(2);
    unregister();
    expect(talkie.getCommands().map((command) => command.name)).toEqual([
      'hello',
    ]);
    talkie.destroy();
  });

  it('handle() stays silent with speak:false and reports no match', async () => {
    const talkie = new Talkie();
    talkie.registerCommand({
      name: 'ping',
      patterns: ['ping'],
      handler: () => 'pong',
    });

    const matched = await talkie.handle('ping', { speak: false });
    expect(matched?.result).toBe('pong');
    const missing = await talkie.handle('unknown phrase', { speak: false });
    expect(missing).toBeNull();
    talkie.destroy();
  });

  it('configure() emits optionschange only for real changes', () => {
    const talkie = new Talkie();
    const listener = vi.fn();
    const off = talkie.on('optionschange', listener);

    talkie.configure({ rate: 1 });
    expect(listener).not.toHaveBeenCalled();

    talkie.configure({ rate: 1.5 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(talkie.getOptions().rate).toBe(1.5);

    const snapshot = talkie.getOptions();
    expect(talkie.getOptions()).toBe(snapshot);
    off();
    talkie.destroy();
  });

  it('speak() rejects with an unsupported error outside the browser', async () => {
    const talkie = new Talkie();
    await expect(talkie.speak('hello')).rejects.toMatchObject({
      name: 'TalkieError',
      code: 'unsupported',
    });
    await expect(talkie.listen()).rejects.toMatchObject({ code: 'unsupported' });
    talkie.destroy();
  });
});
