import { Feather } from '@expo/vector-icons';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Press } from '../design/Press';
import { RollingNumber } from '../design/RollingNumber';
import { Text } from '../design/Text';
import { colors, fonts, typeScale } from '../design/theme';
import type { StepsToday } from '../health/useStepsToday';
import { useAppTheme } from '../theme/appThemeContext';
import { GREETING_LINE_GAP } from './FeedGreeting';

interface Props {
  steps: StepsToday;
  /**
   * The greeting's headline's height (one line, or two where it wraps): the kicker sits on its
   * first line, and the count on the line under it.
   */
  headlineHeight?: number;
  /**
   * What a tap does: opens Progress's Health tab while it's in the app, connects Apple Health while
   * it isn't and steps haven't been asked for -- otherwise nothing, and it isn't a button.
   */
  onOpen?: () => void;
  /** What the tap does, for VoiceOver ("Opens your steps."). */
  openLabel?: string;
}

/**
 * Where a line's baseline sits below the top of its line box. iOS centres the font's own height in
 * the box, so it's half the box and half the font's ascent less its descent (Barlow's 1.0 and 0.2
 * of its size, JetBrains Mono's 1.02 and 0.3 -- from the fonts' own tables).
 */
function baselineOf(
  style: { fontSize: number; lineHeight: number },
  face: 'barlow' | 'mono' = 'barlow',
): number {
  const [ascent, descent] = face === 'mono' ? [1.02, 0.3] : [1, 0.2];
  return style.lineHeight / 2 + ((ascent - descent) / 2) * style.fontSize;
}

const HEADLINE = typeScale.title3;
/** The kicker, on the baseline of the headline's first line. */
const KICKER_TOP = baselineOf(HEADLINE) - baselineOf(typeScale.caption);
/** The count, on the baseline of the line under the headline. */
const COUNT_TOP =
  GREETING_LINE_GAP + baselineOf(typeScale.subhead) - baselineOf(typeScale.figureM, 'mono');
/** Connect, in the line's own size, on its baseline. */
const CONNECT_TOP = GREETING_LINE_GAP;

/**
 * Today's steps, from Apple Health, in the top right of Feed's hero beside the greeting (iPhone
 * only) -- just **STEPS** and the count (Harbir's call, 2026-12-06: no 7-day average, no bar),
 * lined up with the greeting's two lines: the kicker on the headline's, the count on the line
 * under it. Until Progresso has asked it says Connect; when Apple Health can't be reached, a dash
 * (VoiceOver says why). A count read while it's on screen -- the first, or a new one on coming
 * back to the app -- rolls into place (RollingNumber: the change explained, calmly; it just shows
 * under Reduce Motion); the one it opened with stands still. A tap opens the Health tab where it's in the app (HEALTH_TAB_OPEN) --
 * while it's hidden, Connect connects and nothing else is a button. Nothing at all off iPhone.
 */
export function DailyStepsWidget({
  steps,
  headlineHeight = HEADLINE.lineHeight,
  onOpen,
  openLabel,
}: Props) {
  const accent = useAppTheme().accent.accent;
  const { access, failure } = steps;
  const broken = failure !== null && access !== 'asked';
  const count = access === 'asked' && steps.steps !== null ? steps.steps : null;
  const openedWith = useRef(count);
  if (!broken && (access === null || access === 'unavailable')) return null;

  const countStyle = [styles.count, { marginTop: COUNT_TOP }];
  const label = broken
    ? 'Daily steps. Apple Health couldn’t be reached.'
    : access === 'notAsked'
      ? 'Daily steps. Connect Apple Health.'
      : `Daily steps: ${count === null ? 'not read yet' : count.toLocaleString()} today.`;

  const shared = {
    testID: 'feed-daily-steps',
    accessibilityLabel: onOpen && openLabel ? `${label} ${openLabel}` : label,
    style: styles.widget,
  };
  const body = (
    <>
      {/* The headline's height, so a headline over two lines keeps the count on the line under it. */}
      <View style={{ height: headlineHeight }}>
        <View style={[styles.kickerRow, { marginTop: KICKER_TOP }]}>
          <Feather name="trending-up" size={13} color={accent} />
          <Text style={styles.kicker}>STEPS</Text>
        </View>
      </View>
      {access === 'notAsked' && !broken ? (
        <Text
          testID="feed-daily-steps-connect"
          style={[styles.connect, { color: accent, marginTop: CONNECT_TOP }]}
        >
          Connect
        </Text>
      ) : count !== null && count !== openedWith.current ? (
        <RollingNumber
          key={count}
          testID="feed-daily-steps-count"
          value={count.toLocaleString()}
          style={countStyle}
        />
      ) : (
        <Text testID="feed-daily-steps-count" style={countStyle} numberOfLines={1}>
          {count === null ? '—' : count.toLocaleString()}
        </Text>
      )}
    </>
  );
  return onOpen ? (
    <Press {...shared} onPress={onOpen} accessibilityRole="button">
      {body}
    </Press>
  ) : (
    <View {...shared} accessible>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  // Its lines to the right, as wide as they are.
  widget: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  // Exactly the kicker's line, so the glyph beside it never moves the words.
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: typeScale.caption.lineHeight,
  },
  kicker: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  count: {
    ...typeScale.figureM,
    fontFamily: fonts.monoBold,
    color: colors.textPrimary,
  },
  connect: {
    ...typeScale.subhead,
    fontFamily: fonts.semibold,
  },
});
