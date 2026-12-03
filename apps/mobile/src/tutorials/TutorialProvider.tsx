import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  View,
  useWindowDimensions,
  type HostInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useScreenFocused } from '../navigation/useScreenFocused';
import { isShowable, type Rect } from './spotlight';
import {
  forgetTutorials,
  readTutorialsSeen,
  rememberTutorial,
  type TutorialOutcome,
  type TutorialsSeen,
} from './tutorialMemory';
import { TutorialOverlay, type TutorialShown } from './TutorialOverlay';
import { TUTORIALS, type TutorialKey } from './tutorials';

/** Where a target is on the screen, or null when it can't be told. */
export type MeasureTarget = (target: string) => Promise<Rect | null>;

interface TutorialContextValue {
  register: (target: string, ref: RefObject<HostInstance | null>) => () => void;
  offer: (key: TutorialKey) => void;
  /** Settings > Support & About > Show Tutorials Again: every tutorial is offered again. */
  forgetAll: () => Promise<void>;
}

const TutorialContext = createContext<TutorialContextValue | null>(null);

/** How long a target is given to say where it is before its step is left out. */
const MEASURE_WAIT_MS = 300;

/**
 * The first-time tutorials (tutorials.ts), mounted once over the whole signed-in app (App.tsx):
 * pages mark what a step points at (`TutorialTarget`) and ask for their tutorial once they're in
 * view and showing (`useOfferTutorial`). The first time, the page dims and a card asks whether to
 * take it -- Show Me or Skip (Harbir's pick); either is remembered for the person on this phone
 * (tutorialMemory.ts), and one is never offered over another. Show Me lights each step's target in
 * turn (TutorialOverlay). Everything under it waits until it's done.
 */
export function TutorialProvider({
  userId,
  nutrition,
  measureTarget,
  children,
}: {
  userId: string | null;
  /** Nutrition in the membership: a step's words never mention food without it. */
  nutrition: boolean;
  /** Where a target is (tests); otherwise its view is measured on the screen. */
  measureTarget?: MeasureTarget;
  children: ReactNode;
}) {
  const window = useWindowDimensions();
  const targets = useRef(new Map<string, RefObject<HostInstance | null>[]>());
  const seen = useRef<{ userId: string; seen: TutorialsSeen } | null>(null);
  const [shown, setShown] = useState<TutorialShown | null>(null);
  const shownRef = useRef<TutorialShown | null>(null);
  shownRef.current = shown;
  // A page asks again on every focus; one being worked out isn't asked about twice.
  const pending = useRef(false);

  const seenFor = useCallback(async (id: string): Promise<TutorialsSeen> => {
    if (seen.current?.userId !== id)
      seen.current = { userId: id, seen: await readTutorialsSeen(id) };
    return seen.current.seen;
  }, []);

  const register = useCallback((target: string, ref: RefObject<HostInstance | null>) => {
    const list = targets.current.get(target) ?? [];
    targets.current.set(target, [...list, ref]);
    return () => {
      const now = targets.current.get(target) ?? [];
      targets.current.set(
        target,
        now.filter((entry) => entry !== ref),
      );
    };
  }, []);

  const measure = useCallback<MeasureTarget>(
    (target) => {
      if (measureTarget) return measureTarget(target);
      // The latest mounted is the page in view.
      const node = targets.current.get(target)?.at(-1)?.current;
      if (!node || typeof node.measureInWindow !== 'function') return Promise.resolve(null);
      return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), MEASURE_WAIT_MS);
        node.measureInWindow((x, y, width, height) => {
          clearTimeout(timer);
          resolve({ x, y, width, height });
        });
      });
    },
    [measureTarget],
  );

  const offer = useCallback(
    (key: TutorialKey) => {
      if (!userId || shownRef.current || pending.current) return;
      pending.current = true;
      void seenFor(userId)
        .then((already) => {
          if (!already[key] && !shownRef.current) setShown({ key, stage: 'offer' });
        })
        .finally(() => {
          pending.current = false;
        });
    },
    [userId, seenFor],
  );

  const remember = useCallback(
    (key: TutorialKey, outcome: TutorialOutcome) => {
      if (!userId) return;
      if (seen.current?.userId === userId) seen.current.seen[key] = outcome;
      void rememberTutorial(userId, key, outcome);
    },
    [userId],
  );

  const showMe = useCallback(async () => {
    const current = shownRef.current;
    if (!current) return;
    // Each step's target, where it is now: one not on the screen is left out.
    const measured = await Promise.all(
      TUTORIALS[current.key].steps.map(async (step) => ({
        step,
        rect: await measure(step.target),
      })),
    );
    const steps = measured.filter((entry): entry is { step: (typeof entry)['step']; rect: Rect } =>
      isShowable(entry.rect, window),
    );
    if (steps.length === 0) {
      remember(current.key, 'done');
      setShown(null);
      return;
    }
    setShown({ key: current.key, stage: 'tour', steps, index: 0 });
  }, [measure, remember, window]);

  const finish = useCallback(
    (outcome: TutorialOutcome) => {
      const current = shownRef.current;
      if (current) remember(current.key, outcome);
      setShown(null);
    },
    [remember],
  );

  const forgetAll = useCallback(async () => {
    if (!userId) return;
    seen.current = { userId, seen: {} };
    await forgetTutorials(userId);
  }, [userId]);

  // Signed out (or someone else signed in): nothing of the last person's stays on the screen.
  useEffect(() => {
    setShown(null);
  }, [userId]);

  const value = useMemo(() => ({ register, offer, forgetAll }), [register, offer, forgetAll]);

  return (
    <TutorialContext.Provider value={value}>
      {children}
      {shown ? (
        <TutorialOverlay
          shown={shown}
          context={{ nutrition }}
          onShowMe={() => void showMe()}
          onSkip={() => finish('skipped')}
          onStep={(index) =>
            setShown((current) => (current?.stage === 'tour' ? { ...current, index } : current))
          }
          onDone={() => finish('done')}
        />
      ) : null}
    </TutorialContext.Provider>
  );
}

/** Settings' Show Tutorials Again, and anything else that needs the tutorials. */
export function useTutorials(): TutorialContextValue | null {
  return useContext(TutorialContext);
}

/**
 * What a tutorial's step points at: wraps it in a view that says where it is. Without an `id` (or
 * outside the provider, as in a test) it's just its children's box.
 */
export function TutorialTarget({
  id,
  children,
  style,
}: {
  id: string | undefined;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const context = useContext(TutorialContext);
  const ref = useRef<HostInstance>(null);
  useEffect(() => {
    if (!context || !id) return undefined;
    return context.register(id, ref);
  }, [context, id]);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}

/**
 * A page's own tutorial, offered the first time it's in view with what its steps point at shown
 * (`ready`) -- a moment after it settles (`delayMs`), so it never lands mid-transition.
 */
export function useOfferTutorial(key: TutorialKey, ready: boolean, delayMs = 700): void {
  const context = useContext(TutorialContext);
  const focused = useScreenFocused();
  useEffect(() => {
    if (!context || !ready || !focused) return undefined;
    const timer = setTimeout(() => context.offer(key), delayMs);
    return () => clearTimeout(timer);
  }, [context, key, ready, focused, delayMs]);
}
