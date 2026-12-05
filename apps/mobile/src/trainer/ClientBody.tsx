import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomSheet } from '../design/BottomSheet';
import { PrimaryButton, TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors, spacing, typeScale } from '../design/theme';
import type { TrainerClient } from '../lib/api';
import { toKg } from '../lib/units';
import {
  cmFromFeetAndInches,
  feetAndInchesFromCm,
  kgToLb,
  typedBodyWeightKg,
} from '../onboarding/weightHeightConversion';
import { settingsStyles } from '../settings/settingsStyles';
import { CenteredFigures } from './CenteredFigures';

/** A client's height and weight as their trainer types and reads them: feet and inches, pounds. */
const UNIT = 'lb';

/** What a save sends: their height in cm, and their weight in their own unit (never changing it). */
export interface BodyChange {
  heightValue?: number;
  weightValue?: number;
}

/** "5 ft 11 in" for a height in cm. */
export function feetAndInchesText(heightCm: number): string {
  const { feet, inches } = feetAndInchesFromCm(heightCm);
  return `${feet} ft ${inches} in`;
}

/** Their weight in pounds, to a tenth ("176.4"), from what's kept in their own unit. */
function poundsOf(client: Pick<TrainerClient, 'weightValue' | 'weightUnit'>): number | null {
  if (client.weightValue === null) return null;
  return Math.round(kgToLb(toKg(client.weightValue, client.weightUnit)) * 10) / 10;
}

/**
 * A client's body, on their page (Harbir's ask, 2026-12-05): their height, weight and age as three
 * figures across the page, and -- where you may change them -- Edit Height & Weight, a sheet in feet
 * and inches and pounds. A save keeps their weight in their own unit, so their app's units never
 * change under them.
 */
export function ClientBody({
  client,
  age,
  editable,
  onSave,
}: {
  client: TrainerClient;
  age: number | null;
  editable: boolean;
  onSave: (change: BodyChange) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const pounds = poundsOf(client);
  return (
    <View testID="trainer-client-body">
      <CenteredFigures
        figures={[
          {
            testID: 'trainer-client-height-value',
            value: client.heightValue === null ? '—' : feetAndInchesText(client.heightValue),
            label: 'Height',
          },
          {
            testID: 'trainer-client-weight-value',
            value: pounds === null ? '—' : `${pounds} ${UNIT}`,
            label: 'Weight',
          },
          {
            testID: 'trainer-client-age-value',
            value: age === null ? '—' : String(age),
            label: 'Age',
          },
        ]}
      />
      {editable ? (
        <View style={styles.edit}>
          <TextButton
            testID="trainer-client-body-edit"
            label="Edit Height & Weight"
            onPress={() => setOpen(true)}
          />
        </View>
      ) : null}
      <BodySheet
        visible={open}
        client={client}
        pounds={pounds}
        onClose={() => setOpen(false)}
        onSave={async (change) => {
          await onSave(change);
          setOpen(false);
        }}
      />
    </View>
  );
}

function BodySheet({
  visible,
  client,
  pounds,
  onClose,
  onSave,
}: {
  visible: boolean;
  client: TrainerClient;
  pounds: number | null;
  onClose: () => void;
  onSave: (change: BodyChange) => Promise<void>;
}) {
  const [weight, setWeight] = useState('');
  const [feet, setFeet] = useState('');
  const [inches, setInches] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Opened: what's kept, to change.
  useEffect(() => {
    if (!visible) return;
    setWeight(pounds === null ? '' : String(pounds));
    const height = client.heightValue === null ? null : feetAndInchesFromCm(client.heightValue);
    setFeet(height ? String(height.feet) : '');
    setInches(height ? String(height.inches) : '');
    setError(null);
  }, [visible, pounds, client.heightValue]);

  const weightKg = weight.trim() === '' ? null : typedBodyWeightKg(weight, UNIT);
  const feetNumber = Number(feet);
  const inchesNumber = inches.trim() === '' ? 0 : Number(inches);
  const heightBlank = feet.trim() === '' && inches.trim() === '';
  const heightOk =
    heightBlank ||
    (Number.isInteger(feetNumber) &&
      feetNumber >= 3 &&
      feetNumber <= 8 &&
      Number.isInteger(inchesNumber) &&
      inchesNumber >= 0 &&
      inchesNumber <= 11);
  const weightOk = weight.trim() === '' || weightKg !== null;
  const nothing = weight.trim() === '' && heightBlank;

  async function save() {
    if (!weightOk || !heightOk || nothing || saving) return;
    setSaving(true);
    setError(null);
    try {
      const change: BodyChange = {};
      if (!heightBlank)
        change.heightValue = Math.round(cmFromFeetAndInches(feetNumber, inchesNumber));
      if (weightKg !== null) {
        // In their own unit, to a tenth.
        const own = client.weightUnit === 'kg' ? weightKg : kgToLb(weightKg);
        change.weightValue = Math.round(own * 10) / 10;
      }
      await onSave(change);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} testID="trainer-client-body-sheet">
      <Text accessibilityRole="header" style={settingsStyles.sheetTitle}>
        Height & Weight
      </Text>
      <View style={styles.form}>
        <TextInput
          testID="trainer-client-body-weight"
          label="Weight (lb)"
          value={weight}
          onChangeText={setWeight}
          keyboardType="decimal-pad"
          error={weightOk ? undefined : 'Enter a weight in pounds'}
        />
        <View style={styles.heightRow}>
          <View style={styles.heightPart}>
            <TextInput
              testID="trainer-client-body-feet"
              label="Height (ft)"
              value={feet}
              onChangeText={setFeet}
              keyboardType="number-pad"
              maxLength={1}
            />
          </View>
          <View style={styles.heightPart}>
            <TextInput
              testID="trainer-client-body-inches"
              label="(in)"
              value={inches}
              onChangeText={setInches}
              keyboardType="number-pad"
              maxLength={2}
            />
          </View>
        </View>
        {!heightOk ? <Text style={styles.error}>Enter feet (3–8) and inches (0–11)</Text> : null}
        {error ? (
          <Text testID="trainer-client-body-error" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <PrimaryButton
          testID="trainer-client-body-save"
          label={saving ? 'Saving…' : 'Save'}
          disabled={!weightOk || !heightOk || nothing || saving}
          onPress={() => void save()}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  edit: {
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  form: {
    gap: spacing.md,
  },
  heightRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  heightPart: {
    flex: 1,
  },
  error: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
});
