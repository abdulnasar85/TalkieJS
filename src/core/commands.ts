import { includesPhrase } from './text';
import type { TalkieCommand } from './types';

export interface CommandMatch {
  matched: boolean;
  match: RegExpExecArray | null;
}

export interface CompiledCommand {
  command: TalkieCommand;
  matcher: (input: string) => CommandMatch;
}

function safePredicate(
  predicate: (input: string) => boolean,
  input: string,
): boolean {
  try {
    return Boolean(predicate(input));
  } catch (error) {
    console.error('[TalkieJS] command pattern function failed', error);
    return false;
  }
}

/**
 * Compiles a command's patterns once. String patterns match as case-insensitive
 * whole words/phrases, regexes keep their flags (except `g`/`y`, which are
 * removed to make matching stateless), and predicate functions receive the raw
 * input.
 */
export function compileCommand(command: TalkieCommand): CompiledCommand {
  const patterns = command.patterns;

  if (patterns === undefined) {
    return { command, matcher: () => ({ matched: true, match: null }) };
  }

  if (typeof patterns === 'function') {
    return {
      command,
      matcher: (input) => ({
        matched: safePredicate(patterns, input),
        match: null,
      }),
    };
  }

  const compiled = patterns.map((pattern) => {
    if (typeof pattern === 'string') {
      return { type: 'phrase' as const, value: pattern };
    }
    const flags = pattern.flags.replace(/[gy]/g, '');
    return {
      type: 'regexp' as const,
      value: new RegExp(pattern.source, flags),
    };
  });

  return {
    command,
    matcher(input) {
      for (const entry of compiled) {
        if (entry.type === 'phrase') {
          if (includesPhrase(input, entry.value)) {
            return { matched: true, match: null };
          }
          continue;
        }
        entry.value.lastIndex = 0;
        const match = entry.value.exec(input);
        if (match) return { matched: true, match };
      }
      return { matched: false, match: null };
    },
  };
}

/** Identity helper that gives JavaScript users type checking for commands. */
export function defineCommand(command: TalkieCommand): TalkieCommand {
  return command;
}
