import { Fragment, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../design/Text';
import { spacing } from '../design/theme';
import { AnswerRow } from '../onboarding/AnswerRow';
import type { AccentTheme } from '../theme/accentColor';
import { materializeWorkoutSplitPreset } from './workoutSplitQueries';
import { WORKOUT_SPLIT_PRESETS, type WorkoutSplitPreset } from './workoutSplitPresets';
import { PRESET_DESCRIPTIONS, PRESET_ICONS } from './workoutSplitPresetDisplay';
import { workoutSplitPresetPickerStyles as styles } from './workoutSplitPresetPickerStyles';

interface Props {
  testID: string;
  /** Required when materializeImmediately is true (the default); unused otherwise. */
  userId?: string;
  theme: AccentTheme;
  /** materializeImmediately (default): called with the newly
   * materialized+activated split's id once selection succeeds. Select-only
   * mode: called with the preset's own (local) id instead -- nothing is
   * written yet. */
  onPresetActivated: (id: string) => void;
  /** Omit to hide "Build My Own Split" entirely -- see materializeImmediately. */
  onCreateOwn?: () => void;
  /** What building your own means, inside its card -- e.g. onboarding's own "it opens as soon as your account is made", since the card itself can't build a real split yet in select-only mode. Ignored when onCreateOwn is omitted. */
  createOwnHelperText?: string;
  /** Select-only mode: the preset already chosen, shown ticked when the step is come back to. */
  selectedPresetId?: string | null;
  /** Select-only mode: building their own was chosen, shown ticked when the step is come back to. */
  createOwnSelected?: boolean;
  /** A heading over the presets ("Start From a Preset") -- with onCreateOwn, the two choices are told apart by their headings, not by a caption. */
  presetsLabel?: string;
  /** Default true: pressing a preset immediately creates a real, user-owned
   * split (the existing behavior -- ChooseWorkoutSplitScreen). false: just
   * reports the preset's id locally, no network call and no userId needed
   * -- onboarding's own split step, which runs before an account (and
   * therefore a userId to own a split) exists yet. The caller is
   * responsible for actually materializing the choice once one does (see
   * onboardingDraft.ts's submitOnboardingDraft). onCreateOwn is expected to
   * be omitted in this mode: a custom split's own builder needs a real
   * account too. */
  materializeImmediately?: boolean;
  /** How far the screen's edge is beyond the content (AnswerRow's `edge`): onboarding's gutter. */
  edge?: number;
}

const CREATE_OWN_DESCRIPTION = 'Name your own days and choose every exercise.';

/**
 * The preset-list + "Build My Own Split" picker -- onboarding's split step, with the
 * materialize-and-activate logic a screen of its own can use too. Each preset is an answer row
 * (Meet Day, section 9): its plain glyph, its name, its line and its days in a quiet line under it,
 * ticked when chosen; "Build My Own Split" the same under a heading of its own.
 */
export function WorkoutSplitPresetPicker({
  testID,
  userId,
  theme,
  onPresetActivated,
  onCreateOwn,
  createOwnHelperText,
  selectedPresetId = null,
  createOwnSelected = false,
  presetsLabel,
  materializeImmediately = true,
  edge = spacing.lg,
}: Props) {
  const [busyPresetId, setBusyPresetId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSelectPreset(preset: WorkoutSplitPreset) {
    if (busyPresetId) return;
    if (!materializeImmediately) {
      onPresetActivated(preset.id);
      return;
    }
    if (!userId) return;
    setError(null);
    setBusyPresetId(preset.id);
    try {
      const split = await materializeWorkoutSplitPreset(userId, preset);
      onPresetActivated(split.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to select workout split');
      setBusyPresetId(null);
    }
  }

  return (
    <View testID={testID}>
      {error ? (
        <Text testID={`${testID}-error`} style={styles.errorText}>
          {error}
        </Text>
      ) : null}

      {presetsLabel ? (
        <Text
          testID={`${testID}-presets-heading`}
          accessibilityRole="header"
          style={styles.heading}
        >
          {presetsLabel}
        </Text>
      ) : null}
      <View style={styles.presetList}>
        {WORKOUT_SPLIT_PRESETS.map((preset, index) => {
          // Being applied now, or (select-only) the one chosen before.
          const busy = busyPresetId === preset.id || selectedPresetId === preset.id;
          const disabled = busyPresetId !== null && busyPresetId !== preset.id;
          return (
            <AnswerRow
              key={preset.id}
              testID={`${testID}-preset-${preset.id}`}
              checkTestID={`${testID}-preset-${preset.id}-selected`}
              first={index === 0}
              edge={edge}
              glyph={PRESET_ICONS[preset.id] ?? 'layers'}
              title={preset.name}
              description={PRESET_DESCRIPTIONS[preset.id]}
              extra={
                // Its days, in a quiet line: "Push · Pull · Legs".
                <View style={styles.days}>
                  {preset.days.map((day, i) => (
                    <Fragment key={day.name}>
                      {i > 0 ? <Text style={styles.dayDot}>·</Text> : null}
                      <Text style={styles.day}>{day.name}</Text>
                    </Fragment>
                  ))}
                </View>
              }
              selected={busy}
              disabled={disabled}
              onPress={() => void handleSelectPreset(preset)}
            />
          );
        })}
      </View>

      {/* A choice like the presets, not a button: its own heading and line say what it does, so
          it reads as "your own split" rather than as the way to the next step. */}
      {onCreateOwn ? (
        <>
          <Text
            testID={`${testID}-create-own-heading`}
            accessibilityRole="header"
            style={styles.heading}
          >
            Or Build Your Own
          </Text>
          <AnswerRow
            testID={`${testID}-create-own`}
            checkTestID={`${testID}-create-own-selected`}
            first
            edge={edge}
            glyph="edit-2"
            title="Build My Own Split"
            extra={
              <Text testID={`${testID}-create-own-description`} style={styles.createOwnDescription}>
                {createOwnHelperText ?? CREATE_OWN_DESCRIPTION}
              </Text>
            }
            selected={createOwnSelected}
            onPress={onCreateOwn}
            accessibilityLabel={`Build My Own Split. ${createOwnHelperText ?? CREATE_OWN_DESCRIPTION}${
              createOwnSelected ? '. Selected' : ''
            }`}
          />
        </>
      ) : null}
    </View>
  );
}
