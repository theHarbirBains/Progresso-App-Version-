import { Feather } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { spacing } from '../design/theme';
import { AnswerBoxes } from './AnswerBoxes';
import { AnswerRow } from './AnswerRow';

export interface AnswerOption<T> {
  value: T;
  /** What it is, in words -- and what VoiceOver reads. */
  label: string;
  /** A plain glyph at the row's left. */
  icon?: keyof typeof Feather.glyphMap;
  /** Any other mark in the glyph's place (a sex's own symbol, an area on the figure). */
  art?: ReactNode;
  /** A figure ("3", "45-60"), with `unit` under it: every option with one makes a row of boxes. */
  figure?: string;
  unit?: string;
}

interface Props<T> {
  testID: string;
  /** Each answer's testID is `${answerPrefix}-${value}`. */
  answerPrefix: string;
  options: AnswerOption<T>[];
  isSelected: (value: T) => boolean;
  onPress: (value: T) => void;
  /** Dimmed and not pickable (a pick-several set that already has its most). */
  isDisabled?: (value: T) => boolean;
  /** How far the screen's edge is beyond the content (AnswerRow's `edge`): onboarding's gutter. */
  edge?: number;
}

/**
 * An onboarding question's answers (Meet Day, section 9 -- Harbir's pick): words as rows on
 * hairlines (`AnswerRow` -- a plain glyph or mark, the name, a check lit when chosen); figures (days
 * a week, minutes) as one row of mono attempt boxes (`AnswerBoxes`). Also Settings' priority,
 * exclusion and home-equipment sheets (programs/PriorityChoices).
 */
export function OnboardingAnswers<T extends string | number>({
  testID,
  answerPrefix,
  options,
  isSelected,
  onPress,
  isDisabled,
  edge = spacing.lg,
}: Props<T>) {
  if (options.length > 0 && options.every((option) => option.figure !== undefined)) {
    return (
      <AnswerBoxes
        testID={testID}
        boxPrefix={answerPrefix}
        options={options.map((option) => ({
          value: option.value,
          label: option.label,
          figure: option.figure!,
          unit: option.unit,
        }))}
        isSelected={isSelected}
        onPress={onPress}
      />
    );
  }
  return (
    <View testID={testID}>
      {options.map((option, index) => (
        <AnswerRow
          key={String(option.value)}
          testID={`${answerPrefix}-${option.value}`}
          first={index === 0}
          edge={edge}
          title={option.label}
          glyph={option.icon}
          leading={option.art}
          selected={isSelected(option.value)}
          disabled={isDisabled?.(option.value) ?? false}
          onPress={() => onPress(option.value)}
        />
      ))}
    </View>
  );
}
