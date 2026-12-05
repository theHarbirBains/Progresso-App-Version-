import { Feather } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';
import { Press } from '../design/Press';
import { withAlpha } from '../theme/accentColor';
import { useBuiltinExtras } from './builtinExtras';
import { hasIllustration } from './illustrations/exerciseArt';
import { useGuideSheet } from './useGuideSheet';

/** The round button's size: small beside the card's name, its touch the full 44pt. */
const SIZE = 32;

/**
 * A built-in exercise's guide, one tap away on its live card (Harbir's ask, 2026-12-05: quieter
 * than the "How to Do It" pill it replaces, still plainly a button): a small round button in the
 * accent's tint with a play mark -- the guide opens on its demonstration -- beside the card's
 * menu. VoiceOver says what it opens. Nothing for a person's own exercise.
 */
export function HowToButton({
  exerciseId,
  name,
  accentColor,
  testID,
}: {
  exerciseId: string | null | undefined;
  name: string;
  accentColor: string;
  testID?: string;
}) {
  const extras = useBuiltinExtras(exerciseId);
  const guide = useGuideSheet({
    exerciseId,
    exerciseName: name,
    testID: testID ? `${testID}-sheet` : undefined,
  });
  if (!exerciseId || !hasIllustration(extras?.slug)) return null;
  return (
    <>
      <Press
        testID={testID}
        onPress={guide.open}
        hitSlop={(44 - SIZE) / 2}
        accessibilityRole="button"
        accessibilityLabel={`How to do ${name}`}
        style={[
          styles.button,
          {
            backgroundColor: withAlpha(accentColor, 0.14),
            borderColor: withAlpha(accentColor, 0.35),
          },
        ]}
      >
        {/* The triangle's weight sits left of its box: nudged to look centred. */}
        <Feather name="play" size={14} color={accentColor} style={styles.play} />
      </Press>
      {guide.sheet}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    marginLeft: 2,
  },
});
