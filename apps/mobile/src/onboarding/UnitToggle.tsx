import { StyleSheet, View } from 'react-native';
import { SegmentedControl } from '../design/SegmentedControl';
import { colors, spacing, typeScale } from '../design/theme';

interface Props<T extends string> {
  /** The picker's testID; each option is `${testID}-unit-${value}`. */
  testID: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * The unit switch above a wheel picker or a weight (kg/lb, cm/ft-in): the app's sliding switch
 * (Meet Day), centred. Each option is `${testID}-unit-${value}`.
 */
export function UnitToggle<T extends string>({ testID, options, value, onChange }: Props<T>) {
  return (
    <View style={styles.unitToggle}>
      <SegmentedControl
        sliding
        stretch
        testID={`${testID}-unit`}
        options={options.map((option) => ({ value: option.value, label: option.label }))}
        value={value}
        onChange={onChange}
      />
    </View>
  );
}

/** What the wheel pickers share around their wheels: centred, with the value read out beneath. */
export const wheelPickerStyles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  preview: {
    ...typeScale.footnote,
    marginTop: spacing.md,
    color: colors.textSecondary,
  },
});

const styles = StyleSheet.create({
  unitToggle: {
    width: 200,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
});
