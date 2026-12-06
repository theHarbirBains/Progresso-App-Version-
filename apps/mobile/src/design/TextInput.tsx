import { useState, type ReactNode, type Ref } from 'react';
import {
  StyleSheet,
  TextInput as RNTextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputInstance,
  type TextInputProps as RNTextInputProps,
} from 'react-native';
import { Text } from './Text';
import { colors, radii, spacing, typeScale } from './theme';

interface Props {
  label?: string;
  placeholder?: string;
  value: string;
  onChangeText: (text: string) => void;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: RNTextInputProps['autoCapitalize'];
  autoComplete?: RNTextInputProps['autoComplete'];
  returnKeyType?: RNTextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  /** Called when the field loses focus, after its own focus styling has been cleared. */
  onBlur?: () => void;
  /** Presence shows this message in the destructive color and switches the border to the error state. */
  error?: string;
  /** Shown in the muted color when there is no `error`. */
  helperText?: string;
  disabled?: boolean;
  leftAccessory?: ReactNode;
  rightAccessory?: ReactNode;
  testID?: string;
  /** testID for the error text. Defaults to `${testID}-error`. */
  errorTestID?: string;
  accessibilityLabel?: string;
  /** Several lines of text (a description, a note): taller, and the text starts at the top. */
  multiline?: boolean;
  /** The most characters the field takes. */
  maxLength?: number;
  /** Ref to the native input, for moving focus to the next field on submit. */
  inputRef?: Ref<TextInputInstance>;
}

// Component Logic: one bordered row (label above, helper/error text below,
// optional accessory slots either side of the native TextInput) with a
// single `borderColor` computed from three booleans (error, focused,
// default) -- no per-state style variants to keep in sync, no nested
// wrapper beyond what the accessories require.
export function TextInput({
  label,
  placeholder,
  value,
  onChangeText,
  secureTextEntry,
  keyboardType,
  autoCapitalize,
  autoComplete,
  returnKeyType,
  onSubmitEditing,
  onBlur,
  error,
  helperText,
  disabled,
  leftAccessory,
  rightAccessory,
  testID,
  errorTestID,
  accessibilityLabel,
  multiline,
  maxLength,
  inputRef,
}: Props) {
  const [focused, setFocused] = useState(false);

  const borderColor = error ? colors.destructive : focused ? colors.textSecondary : colors.hairlineStrong;

  return (
    <View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.row,
          multiline && styles.rowMultiline,
          { borderColor },
          disabled && styles.rowDisabled,
        ]}
      >
        {leftAccessory}
        <RNTextInput
          ref={inputRef}
          testID={testID}
          style={[styles.input, multiline && styles.inputMultiline]}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={secureTextEntry}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          editable={!disabled}
          multiline={multiline}
          maxLength={maxLength}
          textAlignVertical={multiline ? 'top' : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          accessibilityLabel={accessibilityLabel ?? label}
        />
        {rightAccessory}
      </View>
      {error ? (
        <Text
          testID={errorTestID ?? (testID ? `${testID}-error` : undefined)}
          style={styles.errorText}
        >
          {error}
        </Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

/** The room above and below a field's text, and how far the text is lifted within it. */
export const INPUT_PADDING = 12;
export const TEXT_LIFT = 1.5;

const styles = StyleSheet.create({
  label: {
    ...typeScale.label,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    paddingHorizontal: spacing.md,
  },
  rowMultiline: {
    alignItems: 'flex-start',
  },
  rowDisabled: {
    opacity: 0.5,
  },
  inputMultiline: {
    minHeight: 120,
  },
  // Barlow sits low in a native text field: iPhone lays its line out from the font's ascender and
  // descender (1000 and 200 a 1,000-unit em), which puts the middle of lowercase letters 2.2pt,
  // and of capitals 0.75pt, under the field's middle at 15pt -- a placeholder ("Search
  // exercises...") reading below the search glyph beside it. Lifted 1.5pt (the field the same
  // height), both sit within 0.75pt of the middle.
  input: {
    flex: 1,
    paddingTop: INPUT_PADDING - TEXT_LIFT,
    paddingBottom: INPUT_PADDING + TEXT_LIFT,
    color: colors.textPrimary,
    ...typeScale.subhead,
  },
  errorText: {
    ...typeScale.caption,
    color: colors.destructive,
    marginTop: spacing.xs,
  },
  helperText: {
    ...typeScale.caption,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
});
