import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { haptic } from '../design/haptics';
import { ErrorState } from '../design/ErrorState';
import { Part } from '../design/Part';
import { SaveButton, useSavedFlash } from '../design/SaveButton';
import { Screen } from '../design/Screen';
import { SegmentedControl } from '../design/SegmentedControl';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors, spacing, typeScale } from '../design/theme';
import { formatWeightKg } from '../lib/units';
import type { RootStackScreenProps } from '../navigation/types';
import { useProgressTheme } from '../progress/useProgressTheme';
import { settingsListStyles } from '../settings/SettingsList';
import { TrophyCase } from '../social/TrophyCase';
import {
  moveTrophy,
  parseTrophyWeight,
  podiumPlaces,
  TROPHY_LIFTS,
  TROPHY_SPOTS,
  type TrophyLift,
  type TrophyLiftKey,
  type TrophyPlace,
} from '../social/trophyLifts';
import { fetchMyTrophyLifts, saveMyTrophyLifts } from '../social/trophyQueries';

type Props = RootStackScreenProps<'ProfileTrophyCase'>;

type Typed = Record<TrophyLiftKey, string>;

const EMPTY: Typed = { squat: '', bench: '', deadlift: '' };

type Places = Record<TrophyLiftKey, TrophyPlace | null>;

const UNPLACED: Places = { squat: null, bench: null, deadlift: null };

/**
 * Edit Profile > Trophy Case (Harbir's call, 2026-12-03): the one-rep max they want shown on each
 * of squat, bench and deadlift, typed in their unit -- never filled in from what's logged. Each is
 * optional: one left empty comes off the case. **Where each stands is theirs** (his call,
 * 2026-12-06 -- never ordered by weight): every lift typed has Left / Middle / Right under it, the
 * lift already there swapping to where this one was. The case above shows them as the profile
 * will, as they're typed; Save Changes keeps them (own-row RLS, 20261230100000, 20270119100000).
 */
export function ProfileTrophyCaseScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id;
  const { theme, weightUnit } = useProgressTheme();
  const [saved, setSavedLifts] = useState<TrophyLift[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [typed, setTyped] = useState<Typed>(EMPTY);
  const [places, setPlaces] = useState<Places>(UNPLACED);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { saved: savedFlash, flash } = useSavedFlash();

  const typedFrom = useCallback(
    (lifts: TrophyLift[]): Typed => ({
      ...EMPTY,
      ...Object.fromEntries(
        lifts.map((lift) => [lift.lift, formatWeightKg(lift.weightKg, weightUnit)]),
      ),
    }),
    [weightUnit],
  );

  // Read as the page opens (and on Try Again) -- never on focus, so nothing typed is wiped.
  const load = useCallback(async () => {
    if (!userId) return;
    setLoadError(null);
    try {
      const lifts = await fetchMyTrophyLifts(userId);
      setSavedLifts(lifts);
      setTyped(typedFrom(lifts));
      setPlaces({
        ...UNPLACED,
        ...Object.fromEntries(lifts.map((l) => [l.lift, l.place ?? null])),
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load your trophy case');
    }
  }, [userId, typedFrom]);

  useEffect(() => {
    void load();
  }, [load]);

  const parsed = useMemo(
    () =>
      Object.fromEntries(
        TROPHY_LIFTS.map(({ key }) => [key, parseTrophyWeight(typed[key], weightUnit)]),
      ) as Record<TrophyLiftKey, ReturnType<typeof parseTrophyWeight>>,
    [typed, weightUnit],
  );
  const valid = TROPHY_LIFTS.every(({ key }) => parsed[key].error === undefined);
  // The case as it will show: every lift typed right, where it's been put.
  const preview: TrophyLift[] = TROPHY_LIFTS.flatMap(({ key }) => {
    const kg = parsed[key].kg;
    return kg ? [{ lift: key, weightKg: kg, place: places[key] }] : [];
  });
  // Where each stands now: its own place, or where it falls until one's chosen.
  const placeOf = Object.fromEntries(
    podiumPlaces(preview).map(({ lift, place }) => [lift.lift, place]),
  ) as Partial<Record<TrophyLiftKey, TrophyPlace>>;

  async function save() {
    if (!userId || !valid || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const values = Object.fromEntries(
        TROPHY_LIFTS.map(({ key }) => [key, parsed[key].kg ?? null]),
      ) as Record<TrophyLiftKey, number | null>;
      // Every lift kept where it shows, so the profile is exactly the preview.
      const shownPlaces: Places = { ...UNPLACED, ...placeOf };
      await saveMyTrophyLifts(userId, values, shownPlaces);
      setPlaces(shownPlaces);
      setSavedLifts(preview);
      setTyped(typedFrom(preview));
      flash();
    } catch (err) {
      haptic('error');
      setSaveError(err instanceof Error ? err.message : 'Your trophy case could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      testID="profile-trophy-case-screen"
      scrollTestID="profile-trophy-case-scroll"
      contentContainerStyle={settingsListStyles.form}
      header={
        <AppHeader
          testID="profile-trophy-case-header"
          title="Trophy Case"
          onBack={() => navigation.goBack()}
        />
      }
    >
      {saved === null && !loadError ? (
        <SkeletonRows testID="profile-trophy-case-loading" count={3} />
      ) : saved === null ? (
        <ErrorState
          testID="profile-trophy-case-error"
          message={loadError!}
          onRetry={() => void load()}
        />
      ) : (
        <>
          <Text style={styles.intro}>
            Your one rep max on each lift, on your profile for the people who can see your workouts.
            Leave one empty to keep it off.
          </Text>
          {preview.length > 0 ? (
            <TrophyCase
              testID="profile-trophy-case-preview"
              lifts={preview}
              weightUnit={weightUnit}
              accent={theme.accent}
            />
          ) : null}
          <Part title="Your 1RMs" first={preview.length === 0}>
            <View style={styles.fields}>
              {TROPHY_LIFTS.map(({ key, title }) => (
                <View key={key} style={styles.lift}>
                  <TextInput
                    testID={`profile-trophy-case-${key}`}
                    label={title}
                    placeholder="Not shown"
                    keyboardType="decimal-pad"
                    value={typed[key]}
                    onChangeText={(text) => setTyped((prev) => ({ ...prev, [key]: text }))}
                    error={parsed[key].error}
                    rightAccessory={<Text style={styles.unit}>{weightUnit}</Text>}
                    accessibilityLabel={`${title} one rep max, in ${weightUnit}`}
                    maxLength={7}
                  />
                  {/* Where it stands, once it's on the case. */}
                  {placeOf[key] ? (
                    <SegmentedControl<`${TrophyPlace}`>
                      testID={`profile-trophy-case-${key}-place`}
                      stretch
                      options={TROPHY_SPOTS.map((spot) => ({
                        value: `${spot.place}`,
                        label: spot.label,
                        accessibilityLabel: `${title} on the ${spot.label.toLowerCase()} step`,
                      }))}
                      value={`${placeOf[key]!}`}
                      onChange={(place) =>
                        setPlaces(moveTrophy(preview, key, Number(place) as TrophyPlace))
                      }
                      accentColor={theme.accent}
                      onAccentColor={theme.onAccent}
                    />
                  ) : null}
                </View>
              ))}
            </View>
          </Part>
          {saveError ? (
            <Text testID="profile-trophy-case-save-error" style={styles.errorText}>
              {saveError}
            </Text>
          ) : null}
          <SaveButton
            testID="profile-trophy-case-save"
            label="Save Changes"
            saved={savedFlash}
            onPress={() => void save()}
            loading={saving}
            disabled={!valid}
            accentColor={theme.accent}
            onAccentColor={theme.onAccent}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  fields: {
    gap: spacing.lg,
  },
  lift: {
    gap: spacing.sm,
  },
  unit: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
});
