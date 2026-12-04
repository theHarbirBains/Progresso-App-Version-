import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { ChoiceTile } from '../design/ChoiceTile';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { buildAccentTheme } from './accentColor';
import { APP_THEMES, themeUnlocked, type AppTheme, type AppThemeId } from './appThemes';

function ThemeTile({
  theme,
  selected,
  locked,
  onPress,
  testID,
}: {
  theme: AppTheme;
  selected: boolean;
  /** A rank theme not reached yet: shown faded with a lock, and not chosen. */
  locked: boolean;
  onPress: () => void;
  testID: string;
}) {
  // Each tile is a small screen of its theme: the app's own ground with a sample, a bar and a dot
  // in its accent -- and, chosen, its own accent's edge and check, so a choice previews itself. A
  // theme is its accent: the ground and the faces are the same in every one.
  const accent = buildAccentTheme(theme.accent);
  return (
    <ChoiceTile
      testID={testID}
      selected={selected}
      disabled={locked}
      onPress={onPress}
      accentColor={accent.accent}
      onAccentColor={accent.onAccent}
      accessibilityLabel={
        locked
          ? `${theme.name} theme, locked: reach ${theme.name} to unlock it`
          : `${theme.name} theme`
      }
      style={styles.tile}
    >
      <View style={[styles.preview, locked && styles.locked]}>
        <Text testID={`theme-sample-${theme.id}`} style={[styles.sample, { color: accent.accent }]}>
          Aa
        </Text>
        <View style={[styles.bar, { backgroundColor: accent.accent }]} />
        <View style={styles.caption}>
          {locked ? (
            <Feather
              testID={`${testID}-locked`}
              name="lock"
              size={12}
              color={colors.textSecondary}
            />
          ) : (
            <View style={[styles.dot, { backgroundColor: accent.accent }]} />
          )}
          <Text style={styles.name} numberOfLines={1}>
            {theme.name}
          </Text>
        </View>
      </View>
    </ChoiceTile>
  );
}

/**
 * The themes as a two-column grid of tiles -- each "Aa", a bar and a dot in its accent and its
 * name, on the app's ground -- for Settings > Appearance: everyone's, or the rank themes, each
 * locked until its rank is reached (`rankPeak`, the most AP had). A tile is
 * `${testIDPrefix}-${theme id}`.
 */
export function ThemeChoices({
  selectedId,
  onChoose,
  testIDPrefix,
  kind = 'standard',
  rankPeak,
}: {
  selectedId: AppThemeId;
  onChoose: (id: AppThemeId) => void;
  testIDPrefix: string;
  kind?: 'standard' | 'rank';
  rankPeak?: number;
}) {
  const shown = APP_THEMES.filter((theme) => (kind === 'rank') === Boolean(theme.unlocksAt));
  const rows: AppTheme[][] = [];
  for (let i = 0; i < shown.length; i += 2) rows.push(shown.slice(i, i + 2));
  return (
    <View style={styles.grid}>
      {rows.map((row) => (
        <View key={row[0].id} style={styles.row}>
          {row.map((item) => (
            <ThemeTile
              key={item.id}
              theme={item}
              selected={item.id === selectedId}
              // The one being worn is never shown locked.
              locked={item.id !== selectedId && !themeUnlocked(item, rankPeak)}
              onPress={() => onChoose(item.id)}
              testID={`${testIDPrefix}-${item.id}`}
            />
          ))}
          {/* A last row of one keeps its tile the size of the rest. */}
          {row.length === 1 ? <View style={styles.tile} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  tile: {
    flex: 1,
    padding: 0,
    overflow: 'hidden',
  },
  preview: {
    aspectRatio: 4 / 5,
    backgroundColor: colors.background,
    borderRadius: radii.lg,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: spacing.sm,
  },
  locked: {
    opacity: 0.45,
  },
  sample: {
    ...typeScale.title1,
    color: colors.textPrimary,
  },
  // A swatch of the accent, the way a button would wear it.
  bar: {
    height: 6,
    width: '45%',
    borderRadius: radii.pill,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: radii.pill,
  },
  name: {
    ...typeScale.subhead,
    color: colors.textPrimary,
    flexShrink: 1,
  },
});
