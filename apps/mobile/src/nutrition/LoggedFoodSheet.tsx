import { useRef } from 'react';
import { InputAccessoryView, Keyboard, Platform, StyleSheet, TextInput, View } from 'react-native';
import { BottomSheet } from '../design/BottomSheet';
import { PrimaryButton, TextButton } from '../design/Button';
import { IconButton } from '../design/IconButton';
import { StatStrip } from '../design/StatStrip';
import { Text } from '../design/Text';
import { colors, fonts, radii, spacing, typeScale } from '../design/theme';
import { FoodImage } from './FoodImage';
import type { FoodLogRow } from './foodLogQueries';
import { servingMeasures, unitWord } from './logQuantity';
import { wholeFigure } from './wholeFigures';

// Links the amount field to the check above the number pad (iPhone).
export const AMOUNT_DONE_ID = 'food-log-amount-done';

interface Props {
  /** The food open, or null for none. */
  log: FoodLogRow | null;
  /** Whether the day shown is today, for Delete's wording. */
  isToday: boolean;
  /** The amount as it's being typed. */
  amount: string;
  onChangeAmount: (text: string) => void;
  /** The amount finished (the keyboard gone, or Done): it's saved. */
  onSaveAmount: () => void;
  /** Takes this food off the day -- only this entry; the food stays in the library. */
  onDelete: () => void;
  /** Done, a swipe down or a tap outside: the amount typed is saved, then it closes. */
  onClose: () => void;
  accentColor: string;
  onAccentColor: string;
}

/**
 * A food of the day's, opened from its card (Meet Day): its picture (tapped to see it full
 * screen), its name and when it was logged, its calories, protein, carbs and fat for the amount
 * logged as one strip of mono figures, the amount to change (as typed -- "2" cookies, "150" g; 0
 * takes it off the day), Done, and a quiet Delete.
 */
export function LoggedFoodSheet({
  log,
  isToday,
  amount,
  onChangeAmount,
  onSaveAmount,
  onDelete,
  onClose,
  accentColor,
  onAccentColor,
}: Props) {
  // The last food open stays drawn while the sheet slides away.
  const lastShown = useRef<FoodLogRow | null>(null);
  if (log) lastShown.current = log;
  const shown = log ?? lastShown.current;

  const figures = shown
    ? [
        {
          value: `${wholeFigure(shown.calories)}`,
          label: 'Calories',
          accessibilityLabel: `Calories, ${wholeFigure(shown.calories)}`,
        },
        {
          value: `${wholeFigure(shown.proteinG)} g`,
          label: 'Protein',
          accessibilityLabel: `Protein, ${wholeFigure(shown.proteinG)} grams`,
        },
        {
          value: `${wholeFigure(shown.carbsG)} g`,
          label: 'Carbs',
          accessibilityLabel: `Carbs, ${wholeFigure(shown.carbsG)} grams`,
        },
        {
          value: `${wholeFigure(shown.fatG)} g`,
          label: 'Fat',
          accessibilityLabel: `Fat, ${wholeFigure(shown.fatG)} grams`,
        },
      ]
    : [];

  return (
    <BottomSheet visible={log !== null} onClose={onClose} swipeToDismiss testID="food-log-sheet">
      {shown ? (
        <View style={styles.content}>
          <View style={styles.head}>
            <FoodImage
              testID={`food-log-sheet-image-${shown.id}`}
              uri={shown.imageUrl}
              name={shown.foodNameSnapshot}
              size={72}
              zoomable
            />
            <View style={styles.headText}>
              <Text style={styles.title} numberOfLines={2}>
                {shown.foodNameSnapshot}
              </Text>
              <Text style={styles.when}>
                Logged at{' '}
                {new Date(shown.loggedAt).toLocaleTimeString(undefined, {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </Text>
            </View>
          </View>

          <View style={styles.figures}>
            <StatStrip testID={`food-log-figures-${shown.id}`} figures={figures} />
          </View>

          <View style={styles.amountRow}>
            <Text style={styles.amountLabel}>Amount</Text>
            <TextInput
              testID={`food-log-quantity-${shown.id}`}
              style={styles.amountInput}
              accessibilityLabel={`Amount of ${shown.foodNameSnapshot}, in ${unitWord(
                2,
                shown.enteredUnit ?? 'servings',
                servingMeasures(shown).pieces,
              )}`}
              accessibilityHint="Enter 0 to take it off the day."
              keyboardType="decimal-pad"
              returnKeyType="done"
              inputAccessoryViewID={AMOUNT_DONE_ID}
              value={amount}
              onChangeText={onChangeAmount}
              onEndEditing={onSaveAmount}
            />
            <Text testID={`food-log-unit-${shown.id}`} style={styles.amountUnit} numberOfLines={1}>
              {unitWord(
                shown.enteredAmount ?? shown.quantity,
                shown.enteredUnit ?? 'servings',
                servingMeasures(shown).pieces,
              )}
            </Text>
          </View>

          <PrimaryButton
            testID="food-log-sheet-done"
            label="Done"
            onPress={onClose}
            accentColor={accentColor}
            onAccentColor={onAccentColor}
          />
          <View style={styles.delete}>
            <TextButton
              testID={`food-log-delete-${shown.id}`}
              label={isToday ? 'Delete from Today' : 'Delete from This Day'}
              accessibilityLabel={`Delete ${shown.foodNameSnapshot}`}
              destructive
              onPress={onDelete}
            />
          </View>

          {/* iPhone's number pad has no key to finish with: a check on the bar above it saves the
              amount typed (it ends the editing, which saves). Android's has its own. */}
          {Platform.OS === 'ios' ? (
            <InputAccessoryView nativeID={AMOUNT_DONE_ID}>
              <View style={styles.amountBar}>
                <IconButton
                  testID="food-log-amount-save"
                  icon="check"
                  accessibilityLabel="Save amount"
                  color={accentColor}
                  onPress={() => Keyboard.dismiss()}
                />
              </View>
            </InputAccessoryView>
          ) : null}
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  when: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  // Its calories, protein, carbs and fat: one strip of mono figures between hairlines.
  figures: {
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  amountLabel: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    flex: 1,
  },
  amountInput: {
    width: 80,
    height: 44,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
    backgroundColor: colors.surfaceRaised,
    color: colors.textPrimary,
    ...typeScale.figureM,
    textAlign: 'center',
  },
  amountUnit: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    maxWidth: 110,
  },
  delete: {
    alignItems: 'center',
  },
  // The bar above the number pad, with its one check at the right.
  amountBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
});
