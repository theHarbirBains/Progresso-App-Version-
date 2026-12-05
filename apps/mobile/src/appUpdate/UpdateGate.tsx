import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Image, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PROGRESSO_MARK, markHeight } from '../design/brandMark';
import { PrimaryButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useAppTheme } from '../theme/appThemeContext';
import {
  fetchMinimumBuild,
  installedBuild,
  mustUpdate,
  webFallback,
  type MinimumBuild,
} from './minimumBuild';

const MARK_WIDTH = 132;

/**
 * Holds the app back on a build older than the oldest allowed (Harbir's call, 2026-12-05: users
 * must update to the latest build to use the app): the app opens as usual while the oldest
 * allowed is read -- as it opens and whenever it comes back to the front -- and an older build
 * then shows only Update Progresso. Anything unknown (no build to go by, a read that fails, a
 * phone offline) never blocks, and a read that fails later never lifts a block already shown.
 */
export function UpdateGate({
  children,
  installed = installedBuild(),
  readMinimum = fetchMinimumBuild,
}: {
  children: ReactNode;
  /** For tests: this install's build, in place of iOS's. */
  installed?: number | null;
  /** For tests: the oldest allowed, in place of the server's. */
  readMinimum?: () => Promise<MinimumBuild | null>;
}) {
  const [minimum, setMinimum] = useState<MinimumBuild | null>(null);

  useEffect(() => {
    if (installed === null) return undefined;
    let alive = true;
    const check = () => {
      readMinimum()
        .then((read) => {
          if (alive && read) setMinimum(read);
        })
        .catch(() => undefined);
    };
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, [installed, readMinimum]);

  if (!mustUpdate(installed, minimum)) return <>{children}</>;
  return <UpdateRequired updateUrl={minimum!.updateUrl} />;
}

/** The one page an outdated build shows: the mark, what's needed, and Update. */
function UpdateRequired({ updateUrl }: { updateUrl: string }) {
  const { accent, onAccent } = useAppTheme().accent;
  const insets = useSafeAreaInsets();
  const update = () => {
    Linking.openURL(updateUrl).catch(() =>
      Linking.openURL(webFallback(updateUrl)).catch(() => undefined),
    );
  };
  return (
    <View
      testID="update-required"
      style={[styles.page, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl }]}
    >
      <View style={styles.middle}>
        <Image
          source={PROGRESSO_MARK}
          resizeMode="contain"
          style={styles.mark}
          accessibilityIgnoresInvertColors
          accessible={false}
        />
        <Text style={styles.title} accessibilityRole="header">
          Update Progresso
        </Text>
        <Text style={styles.body}>
          This version of Progresso is out of date. Update to the latest to keep using it.
        </Text>
      </View>
      <PrimaryButton
        testID="update-required-open"
        label="Update"
        accentColor={accent}
        onAccentColor={onAccent}
        onPress={update}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
  },
  middle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  mark: {
    width: MARK_WIDTH,
    height: markHeight(MARK_WIDTH),
    marginBottom: spacing.lg,
  },
  title: {
    ...typeScale.title1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  body: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 320,
  },
});
