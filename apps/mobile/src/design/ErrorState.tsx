import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { balancedLines, Text } from './Text';
import { colors, fonts, minTouchTarget, spacing, typeScale } from './theme';
import { useAppTheme } from '../theme/appThemeContext';
import { Press } from './Press';

interface Props {
  title?: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  icon?: ReactNode;
  testID?: string;
}

// Component Logic: mirrors EmptyState's minimal icon/title/message layout
// (same spacing, same centered treatment) and reuses a plain text "Retry"
// action rather than pulling in a filled destructive button -- retrying
// isn't itself a destructive action, so it stays visually calm.
export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retrying,
  icon,
  testID,
}: Props) {
  const accent = useAppTheme().accent.accent;
  return (
    <View style={styles.container}>
      {icon}
      <Text style={styles.title} {...balancedLines}>
        {title}
      </Text>
      <Text testID={testID} style={styles.message} {...balancedLines}>
        {message}
      </Text>
      {onRetry ? (
        <Press
          testID={testID ? `${testID}-retry` : undefined}
          onPress={onRetry}
          disabled={retrying}
          style={styles.retry}
          accessibilityRole="button"
          accessibilityLabel="Retry"
          accessibilityState={{ disabled: Boolean(retrying) }}
        >
          {retrying ? (
            <ActivityIndicator size="small" color={accent} />
          ) : (
            <Text style={[styles.retryText, { color: accent }]}>Retry</Text>
          )}
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  title: {
    ...typeScale.headline,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  message: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  retry: {
    marginTop: spacing.sm,
    minHeight: minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  retryText: {
    ...typeScale.subhead,
    fontFamily: fonts.display,
  },
});
