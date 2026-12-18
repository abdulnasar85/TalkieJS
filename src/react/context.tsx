import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Talkie } from '../core/Talkie';
import type { TalkieOptions } from '../core/types';
import { valuesEqual } from '../core/utils';

export const TalkieContext = createContext<Talkie | null>(null);

export interface TalkieProviderProps extends TalkieOptions {
  children: ReactNode;
  /**
   * Use an existing Talkie instance instead of creating one. When provided,
   * the provider will not configure or destroy it.
   */
  talkie?: Talkie;
  /** Called once the browser's asynchronous voice list has loaded. */
  onReady?: (talkie: Talkie) => void;
}

/**
 * Provides a Talkie instance to React hooks and components. Safe with SSR:
 * the instance is created during render but does not touch browser APIs until
 * effects run. In development StrictMode the unmount cleanup is deferred by a
 * macrotask so the reused instance is not destroyed between the double invoke.
 */
export function TalkieProvider({
  children,
  talkie: external,
  onReady,
  ...options
}: TalkieProviderProps) {
  const [instance] = useState<Talkie>(
    () => external ?? new Talkie(options),
  );
  const previousOptions = useRef<TalkieOptions>(options);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const disposeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the instance in sync with prop changes without emitting on every render.
  useEffect(() => {
    if (external) return;

    const previous = previousOptions.current;
    const changed: Record<string, unknown> = {};
    let hasChanges = false;

    for (const key of Object.keys(options) as Array<keyof TalkieOptions>) {
      if (!valuesEqual(options[key], previous[key])) {
        changed[key] = options[key];
        hasChanges = true;
      }
    }
    for (const key of Object.keys(previous) as Array<keyof TalkieOptions>) {
      if (!(key in options) && previous[key] !== undefined) {
        changed[key] = undefined;
        hasChanges = true;
      }
    }

    previousOptions.current = options;
    if (hasChanges) instance.configure(changed as Partial<TalkieOptions>);
  }, [options, instance, external]);

  useEffect(() => {
    let cancelled = false;
    instance
      .ready()
      .then(() => {
        if (!cancelled) onReadyRef.current?.(instance);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [instance]);

  useEffect(() => {
    if (external) return undefined;
    if (disposeTimer.current) {
      clearTimeout(disposeTimer.current);
      disposeTimer.current = null;
    }
    return () => {
      disposeTimer.current = setTimeout(() => {
        disposeTimer.current = null;
        instance.destroy();
      }, 0);
    };
  }, [instance, external]);

  return (
    <TalkieContext.Provider value={instance}>
      {children}
    </TalkieContext.Provider>
  );
}

/** Returns the Talkie instance from the nearest `<TalkieProvider>`. */
export function useTalkie(): Talkie {
  const context = useContext(TalkieContext);
  if (!context) {
    throw new Error(
      'useTalkie must be used within a <TalkieProvider>. Wrap your app or component in <TalkieProvider>.',
    );
  }
  return context;
}
