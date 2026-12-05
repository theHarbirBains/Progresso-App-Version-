import { Feather } from '@expo/vector-icons';
import { ScrollView, StyleSheet } from 'react-native';
import { BottomSheet } from '../design/BottomSheet';
import { haptic } from '../design/haptics';
import { ListRow } from '../design/ListRow';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import { ExerciseThumb } from './ProgramParts';
import { exerciseInfo } from './programs';

/**
 * Swapping a program's exercise (Harbir's Men's Push / Pull / Legs, 2026-12-04): its choices in a
 * sheet -- the program's first choice, then its alternatives in order, each its picture, name and
 * what it is -- under what the exercise is there for ("Mid chest · 3 sets of 8–12"), so whichever
 * is picked keeps that aim. The one in use is ticked; one already elsewhere in the day can't be
 * picked twice. Picking closes the sheet.
 */
export function ProgramSwapSheet({
  visible,
  onClose,
  options,
  current,
  aim,
  unavailable = [],
  onPick,
  testID = 'program-swap',
}: {
  visible: boolean;
  onClose: () => void;
  /** The program's first choice, then its alternatives. */
  options: readonly string[];
  /** The one in use now. */
  current: string;
  /** What it's for, and what's planned ("Mid chest · 3 sets of 8–12"). */
  aim?: string;
  /** Choices already elsewhere in the day. */
  unavailable?: readonly string[];
  onPick: (slug: string) => void;
  testID?: string;
}) {
  const { accent } = useAppTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} testID={testID}>
      <Text style={styles.title} accessibilityRole="header">
        Swap Exercise
      </Text>
      {aim ? (
        <Text testID={`${testID}-aim`} style={styles.aim}>
          {aim}
        </Text>
      ) : null}
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {options.map((slug, i) => {
          const info = exerciseInfo(slug);
          const name = info?.name ?? slug;
          const inUse = slug === current;
          const taken = !inUse && unavailable.includes(slug);
          const notes = [
            i === 0 ? "The program's first choice" : null,
            taken ? 'Already in this day' : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <ListRow
              key={slug}
              testID={`${testID}-option-${slug}`}
              leading={<ExerciseThumb slug={slug} size={44} />}
              title={name}
              subtitle={info ? `${info.muscle} · ${info.equipment}` : undefined}
              detail={notes || undefined}
              divider={i > 0}
              chevron={false}
              disabled={taken}
              onPress={() => {
                if (!inUse) haptic('selection');
                onPick(slug);
              }}
              accessibilityLabel={`${name}${inUse ? ', in use' : ''}${taken ? ', already in this day' : ''}`}
              trailing={
                inUse ? (
                  <Feather
                    testID={`${testID}-in-use`}
                    name="check"
                    size={20}
                    color={accent.accent}
                  />
                ) : undefined
              }
            />
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  aim: {
    ...typeScale.callout,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
});
