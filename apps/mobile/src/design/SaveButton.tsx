import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated } from 'react-native';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { PrimaryButton } from './Button';
import { haptic } from './haptics';
import { springs } from './motion';

/** How long "Saved" stays before the button is itself again. */
export const SAVED_MS = 1600;

/**
 * The saved tick (Harbir's pick for section 8): call `flash` when a save lands -- the button says
 * Saved with a tick and a success tap, then goes back to itself.
 */
export function useSavedFlash(ms: number = SAVED_MS) {
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const flash = useCallback(() => {
    haptic('success');
    setSaved(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaved(false), ms);
  }, [ms]);
  return { saved, flash };
}

/**
 * A form's one primary save, which shows a save landing: with `saved`, a tick and "Saved" in
 * place of its label, springing in from a touch smaller (Reduce Motion: it just changes).
 */
export function SaveButton({
  saved,
  label,
  savedLabel = 'Saved',
  icon,
  ...button
}: ComponentProps<typeof PrimaryButton> & { saved: boolean; savedLabel?: string }) {
  const reduceMotion = useReduceMotionPreference();
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!saved || reduceMotion) return;
    pop.setValue(0.92);
    Animated.spring(pop, {
      toValue: 1,
      ...springs.pop,
      useNativeDriver: true,
    }).start();
  }, [saved, reduceMotion, pop]);
  return (
    <Animated.View style={{ transform: [{ scale: pop }] }}>
      <PrimaryButton
        {...button}
        label={saved ? savedLabel : label}
        icon={saved ? 'check' : icon}
        accessibilityLabel={saved ? savedLabel : button.accessibilityLabel}
      />
    </Animated.View>
  );
}
