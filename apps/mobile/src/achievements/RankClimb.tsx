import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Polyline, Stop } from 'react-native-svg';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import { withAlpha } from '../theme/accentColor';
import { RankEmblem } from './RankEmblem';
import { TIERS } from './ranks';

// The climb: nine emblems rising left to right, Legacy the largest at the top.
const CLIMB_HEIGHT = 112;
const EMBLEM = 28;
const TOP_EMBLEM = 40;
const RISE = 8;
const EDGE = TOP_EMBLEM / 2;

const EARN: { icon: keyof typeof Feather.glyphMap; title: string; line: string }[] = [
  { icon: 'zap', title: 'Train and log', line: 'Workouts, sets and cardio count' },
  { icon: 'award', title: 'Earn achievements', line: 'Every level gives you AP' },
  { icon: 'trending-up', title: 'Climb the ranks', line: 'No seasons, no decay' },
];

/**
 * Onboarding's How ranks work (Meet Day, section 9): where everyone starts -- Bronze V's emblem,
 * "0 AP" and how far Silver is -- then, under a quiet heading on a hairline, the nine ranks as a
 * climb (each tier's emblem rising left to right along a line that runs from Bronze's colour to
 * Legacy's, Legacy largest at the top, the two ends named with the AP they start at), then how
 * points are earned as rows on hairlines with plain glyphs. No cards. VoiceOver reads the climb as
 * one line, lowest first.
 */
export function RankClimb({ testID }: { testID?: string }) {
  const [width, setWidth] = useState(0);
  const bronze = TIERS[0]!;
  const silver = TIERS[1]!;
  const legacy = TIERS[TIERS.length - 1]!;
  const last = TIERS.length - 1;

  function onLayout(event: LayoutChangeEvent) {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  }
  // Each emblem's centre on the climb.
  const points = TIERS.map((_, i) => ({
    x: EDGE + ((width - EDGE * 2) * i) / last,
    y: CLIMB_HEIGHT - EDGE - i * RISE,
  }));

  return (
    <View testID={testID} style={styles.root}>
      <View testID={testID ? `${testID}-start` : undefined} style={styles.start}>
        <View style={styles.startEmblem}>
          <View
            style={[styles.glow, { backgroundColor: withAlpha(bronze.palette.primary, 0.16) }]}
          />
          <RankEmblem tierIndex={0} divisionIndex={0} size={64} />
        </View>
        <View style={styles.startText}>
          <Text style={styles.kicker}>Your starting rank</Text>
          <Text style={[styles.startName, { color: bronze.palette.primary }]}>Bronze V</Text>
          <Text style={styles.startLine}>
            <Text style={styles.figure}>0</Text> AP · Silver at{' '}
            <Text style={styles.figure}>{silver.floor.toLocaleString('en-US')}</Text> AP
          </Text>
        </View>
      </View>

      <View style={styles.part}>
        <View style={styles.climbHead}>
          <Text accessibilityRole="header" style={styles.partTitle}>
            Nine ranks to climb
          </Text>
          <Text style={styles.caption}>For life</Text>
        </View>
        <View
          testID={testID ? `${testID}-ladder` : undefined}
          style={styles.climb}
          onLayout={onLayout}
          accessible
          accessibilityLabel={`The nine ranks, from where you start: ${TIERS.map(
            (tier) => `${tier.name}, from ${tier.floor.toLocaleString('en-US')} AP`,
          ).join('; ')}.`}
        >
          {width > 0 ? (
            <Svg width={width} height={CLIMB_HEIGHT} style={StyleSheet.absoluteFill}>
              <Defs>
                <LinearGradient id="climb" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={bronze.palette.primary} />
                  <Stop offset="1" stopColor={legacy.palette.primary} />
                </LinearGradient>
              </Defs>
              <Polyline
                points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="url(#climb)"
                strokeWidth={2}
                strokeOpacity={0.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          ) : null}
          {width > 0
            ? TIERS.map((tier, i) => {
                const size = i === last ? TOP_EMBLEM : EMBLEM;
                return (
                  <View
                    key={tier.id}
                    testID={testID ? `${testID}-ladder-${tier.id}` : undefined}
                    style={[
                      styles.rung,
                      { left: points[i]!.x - size / 2, top: points[i]!.y - size / 2 },
                    ]}
                  >
                    <RankEmblem tierIndex={i} size={size} showDivision={false} />
                  </View>
                );
              })
            : null}
        </View>
        <View style={styles.ends}>
          <View>
            <Text style={[styles.endName, { color: bronze.palette.primary }]}>{bronze.name}</Text>
            <Text style={styles.caption}>You start here</Text>
          </View>
          <View style={styles.endRight}>
            <Text style={[styles.endName, { color: legacy.palette.primary }]}>{legacy.name}</Text>
            <Text style={styles.caption}>
              <Text style={styles.captionFigure}>{legacy.floor.toLocaleString('en-US')}</Text> AP
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.part}>
        {EARN.map((item, index) => (
          <View key={item.title} style={[styles.earn, index > 0 && styles.earnDivider]}>
            <View style={styles.earnGlyph}>
              <Feather name={item.icon} size={20} color={colors.textSecondary} />
            </View>
            <View style={styles.earnText}>
              <Text style={styles.earnTitle}>{item.title}</Text>
              <Text style={styles.earnLine}>{item.line}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.xl,
    marginBottom: spacing.lg,
  },
  start: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  startEmblem: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: 76,
    height: 76,
    borderRadius: radii.pill,
  },
  startText: {
    flex: 1,
    gap: 2,
  },
  kicker: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  startName: {
    ...typeScale.title2,
  },
  startLine: {
    ...typeScale.footnote,
    color: colors.textSecondaryBright,
  },
  figure: {
    ...typeScale.figureS,
    color: colors.textSecondaryBright,
  },
  // A part of the page: on a hairline, as Part is.
  part: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  climbHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  partTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  caption: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
  captionFigure: {
    ...typeScale.figureS,
    color: colors.textMuted,
  },
  climb: {
    height: CLIMB_HEIGHT,
    marginTop: spacing.sm,
  },
  rung: {
    position: 'absolute',
  },
  ends: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  endRight: {
    alignItems: 'flex-end',
  },
  endName: {
    ...typeScale.headline,
  },
  earn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  earnDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },
  earnGlyph: {
    width: 28,
    alignItems: 'center',
  },
  earnText: {
    flex: 1,
    gap: 2,
  },
  earnTitle: {
    ...typeScale.headline,
    color: colors.textPrimary,
  },
  earnLine: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
});
