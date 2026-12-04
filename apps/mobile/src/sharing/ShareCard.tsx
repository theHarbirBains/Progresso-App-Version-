import { Image } from 'expo-image';
import type { ComponentProps, ReactNode, Ref } from 'react';
import { StyleSheet, View, type TextStyle, type ViewInstance } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { PROGRESSO_MARK } from '../design/brandMark';
import { Text } from '../design/Text';
import { colors, fonts } from '../design/theme';
import { formatWeightKg } from '../lib/units';
import { withAlpha } from '../theme/accentColor';
import { formatSetValues } from '../workouts/setValues';
import type { ShareDesignId } from './shareBackdrops';
import type { ShareCardData, ShareTopSet } from './shareCardData';
import { framedRect } from '../profile/montage/montageFrame';
import type { SharePhoto } from './sharePhoto';
import {
  spotlightHeadline,
  templateStats,
  type ShareStat,
  type ShareTemplateId,
} from './shareTemplates';
import { STORY_CANVAS, STORY_CLEAR } from './storyLayout';

export { STORY_CANVAS, STORY_CAPTURE, STORY_CLEAR } from './storyLayout';

/**
 * What the story sits on: one of its backgrounds -- a theme photo, or a plain design worked from
 * the accent -- the person's own photo, or nothing (see-through).
 */
export type StoryBackground =
  | { kind: 'theme'; key: string; source: number }
  | { kind: 'design'; key: string; design: ShareDesignId }
  | { kind: 'photo'; key: string; photo: SharePhoto }
  | { kind: 'clear'; key: 'clear' };

const INK = colors.textPrimary;
const INK_SOFT = withAlpha(INK, 0.78);
/** How far the words sit in from the image's sides. */
const SIDE = 22;
/** The words' foot: just above where a story app's reply bar sits. */
const FOOT = STORY_CLEAR.bottom + 16;

/** The card's words, at their own size whatever the phone's text size: the image never depends on the phone. */
function CardText({ style, ...props }: ComponentProps<typeof Text>) {
  return <Text allowFontScaling={false} style={[styles.shadow, style]} {...props} />;
}

/**
 * The darkening over a photo, so the words read: even for Spotlight's middle, deepest at the foot
 * where the figures sit, and most of all under Top Sets' list.
 */
const SCRIMS: Record<ShareTemplateId, [number, number, number]> = {
  spotlight: [0.3, 0.5, 0.35],
  band: [0.15, 0.1, 0.8],
  stack: [0.15, 0.15, 0.8],
  footer: [0.15, 0.1, 0.8],
  'top-sets': [0.55, 0.62, 0.85],
};

function Scrim({ template }: { template: ShareTemplateId }) {
  const [top, middle, bottom] = SCRIMS[template];
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width={STORY_CANVAS.width}
      height={STORY_CANVAS.height}
      pointerEvents="none"
    >
      <Defs>
        <LinearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000000" stopOpacity={top} />
          <Stop offset="0.5" stopColor="#000000" stopOpacity={middle} />
          <Stop offset="1" stopColor="#000000" stopOpacity={bottom} />
        </LinearGradient>
      </Defs>
      <Rect width={STORY_CANVAS.width} height={STORY_CANVAS.height} fill="url(#scrim)" />
    </Svg>
  );
}

/**
 * A plain background worked from the accent, filling its box (a story, or a tile choosing it):
 * Midnight -- the app's dark ground with a glow of the accent at the top, as the widgets wear it;
 * Accent Gradient -- the accent at the top deepening into the dark.
 */
export function ShareDesign({ design, accent }: { design: ShareDesignId; accent: string }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        {design === 'midnight' ? (
          <RadialGradient id="design" cx="50%" cy="0%" rx="90%" ry="60%" fx="50%" fy="0%">
            <Stop offset="0" stopColor={accent} stopOpacity={0.42} />
            <Stop offset="1" stopColor={accent} stopOpacity={0} />
          </RadialGradient>
        ) : (
          <LinearGradient id="design" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={accent} stopOpacity={0.95} />
            <Stop offset="0.55" stopColor={accent} stopOpacity={0.35} />
            <Stop offset="1" stopColor={accent} stopOpacity={0} />
          </LinearGradient>
        )}
      </Defs>
      <Rect width="100%" height="100%" fill={colors.background} />
      <Rect width="100%" height="100%" fill="url(#design)" />
    </Svg>
  );
}

/**
 * What's under the card, covering it: a background -- a theme photo or a plain design -- or the
 * person's photo, a montage photo framed as they framed it, any other from its middle (or as they
 * adjusted it). Nothing for a see-through card.
 */
function Backdrop({
  background,
  template,
  accent,
  onLoad,
  onError,
}: {
  background: StoryBackground;
  template: ShareTemplateId;
  accent: string;
  onLoad?: (key: string) => void;
  onError?: (key: string) => void;
}) {
  if (background.kind === 'clear') return null;
  if (background.kind === 'design') {
    return (
      <>
        <View testID="share-story-design" style={StyleSheet.absoluteFill}>
          <ShareDesign design={background.design} accent={accent} />
        </View>
        <Scrim template={template} />
      </>
    );
  }
  const source = background.kind === 'theme' ? background.source : background.photo.source;
  const photo = background.kind === 'photo' ? background.photo : null;
  const rect =
    photo?.size && photo.size.width > 0 && photo.size.height > 0
      ? framedRect(STORY_CANVAS, photo.size, photo.frame)
      : null;
  return (
    <>
      <Image
        testID="share-story-backdrop"
        source={source}
        style={rect ? { position: 'absolute', ...rect } : StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        onLoad={() => onLoad?.(background.key)}
        onError={() => onError?.(background.key)}
        accessibilityIgnoresInvertColors
      />
      <Scrim template={template} />
    </>
  );
}

/**
 * Progresso's mark and name, `height` tall -- side by side, or stacked (the mark over a small name)
 * where a row of figures needs the room beside it.
 */
export function ShareWordmark({
  height,
  stacked = false,
  testID,
}: {
  height: number;
  stacked?: boolean;
  testID?: string;
}) {
  const name = stacked ? height * 0.36 : height * 0.95;
  return (
    <View testID={testID} style={stacked ? styles.wordmarkStacked : styles.wordmark}>
      <Image
        source={PROGRESSO_MARK}
        style={{ width: (height * 720) / 598, height }}
        contentFit="contain"
        accessibilityIgnoresInvertColors
      />
      <CardText
        style={[
          styles.wordmarkText,
          { fontSize: name, lineHeight: name * 1.15, letterSpacing: name * 0.1 },
        ]}
      >
        PROGRESSO
      </CardText>
    </View>
  );
}

/** One figure: its label over it. */
function Stat({
  stat,
  size,
  align = 'left',
}: {
  stat: ShareStat;
  size: 'small' | 'large';
  align?: 'left' | 'center';
}) {
  const alignment: TextStyle = { textAlign: align };
  return (
    <View testID={`share-stat-${stat.key}`} style={align === 'center' && styles.centred}>
      <CardText
        style={[size === 'large' ? styles.labelLarge : styles.labelSmall, alignment]}
        numberOfLines={1}
      >
        {stat.label}
      </CardText>
      <CardText
        style={[size === 'large' ? styles.valueLarge : styles.valueSmall, alignment]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {stat.value}
      </CardText>
    </View>
  );
}

/** A top set's figure: "225 lb × 8", "15 reps", "1:30". */
function topSetFigure(set: ShareTopSet, unit: 'kg' | 'lb'): string {
  if (set.measurementType === 'weight_reps') {
    return `${formatWeightKg(set.weightKg ?? 0, unit)} ${unit} × ${set.reps ?? 0}`;
  }
  return formatSetValues(set, unit);
}

// The date with no year ("Thu, Nov 12"): theirs, without pinning the post to a day of the year.
function formatCardDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/** How many of Top Sets' rows fit roomy, and at most at all. */
const ROOMY_ROWS = 7;
const MOST_ROWS = 10;

/** Top Sets: the brand and date, the workout, each exercise's top set (a PR marked), its figures. */
function TopSetsLayout({
  data,
  unit,
  accent,
  onAccent,
}: {
  data: ShareCardData;
  unit: 'kg' | 'lb';
  accent: string;
  onAccent: string;
}) {
  const rows = [
    ...data.topSets.map((set, index) => ({ kind: 'lift' as const, set, index })),
    ...data.cardio.map((cardio, index) => ({ kind: 'cardio' as const, cardio, index })),
  ];
  const compact = rows.length > ROOMY_ROWS;
  const shown = rows.length > MOST_ROWS ? rows.slice(0, MOST_ROWS - 1) : rows;
  const more = rows.length - shown.length;
  const nameStyle = compact ? styles.rowNameCompact : styles.rowName;
  const figureStyle = compact ? styles.rowFigureCompact : styles.rowFigure;
  return (
    <View testID="share-layout-top-sets" style={styles.topSets}>
      <View style={styles.topSetsHead}>
        <ShareWordmark height={15} />
        <CardText style={styles.date}>{formatCardDate(data.performedAt)}</CardText>
      </View>
      <CardText testID="share-story-title" style={styles.title} numberOfLines={2}>
        {data.title}
      </CardText>
      <View style={styles.rows}>
        {shown.map((row) =>
          row.kind === 'lift' ? (
            <View
              key={`lift-${row.index}`}
              testID={`share-top-set-${row.index}`}
              style={[styles.row, compact && styles.rowCompact]}
            >
              <View style={styles.rowNameWrap}>
                <CardText style={nameStyle} numberOfLines={1}>
                  {row.set.displayName}
                </CardText>
                {row.set.pr ? (
                  <View
                    testID={`share-top-set-${row.index}-pr`}
                    style={[styles.pr, { backgroundColor: accent }]}
                  >
                    <Text allowFontScaling={false} style={[styles.prText, { color: onAccent }]}>
                      PR
                    </Text>
                  </View>
                ) : null}
              </View>
              <CardText style={figureStyle} numberOfLines={1}>
                {topSetFigure(row.set, unit)}
              </CardText>
            </View>
          ) : (
            <View
              key={`cardio-${row.index}`}
              testID={`share-cardio-${row.index}`}
              style={[styles.row, compact && styles.rowCompact]}
            >
              <View style={styles.rowNameWrap}>
                <CardText style={nameStyle} numberOfLines={1}>
                  {row.cardio.name}
                </CardText>
              </View>
              <CardText style={figureStyle} numberOfLines={1}>
                {Math.max(1, Math.round(row.cardio.durationSeconds / 60))} min
              </CardText>
            </View>
          ),
        )}
        {more > 0 ? (
          <CardText testID="share-top-sets-more" style={styles.more}>
            +{more} more
          </CardText>
        ) : null}
      </View>
      <View style={styles.statRow}>
        {templateStats('top-sets', data, unit).map((stat) => (
          <View key={stat.key} style={styles.statCell}>
            <Stat stat={stat} size="small" />
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * A story drawn at its own size, scaled to fit a smaller box (`width` wide, its height in
 * proportion) -- a preview: the story itself never changes size, so the image captured from it is
 * the same on every phone.
 */
export function ScaledStory({
  width,
  height,
  children,
  testID,
}: {
  width: number;
  height: number;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={{
        position: 'absolute',
        left: (width - STORY_CANVAS.width) / 2,
        top: (height - STORY_CANVAS.height) / 2,
        transform: [{ scale: width / STORY_CANVAS.width }],
      }}
    >
      {children}
    </View>
  );
}

/** What VoiceOver reads for a story: the template and what's on it. */
function storyLabel(template: ShareTemplateId, data: ShareCardData, unit: 'kg' | 'lb'): string {
  if (template === 'spotlight') {
    const { figure, words } = spotlightHeadline(data, unit);
    return `${figure} ${words}`;
  }
  if (template === 'top-sets') {
    const lifts = data.topSets
      .map(
        (set) =>
          `${set.displayName}, ${topSetFigure(set, unit)}${set.pr ? ', personal record' : ''}`,
      )
      .join('. ');
    return `${data.title}. ${lifts}`;
  }
  return templateStats(template, data, unit)
    .map((stat) => `${stat.label}: ${stat.value}`)
    .join('. ');
}

interface Props {
  template: ShareTemplateId;
  data: ShareCardData;
  /** The person's own weight unit -- every weight on the card is shown in it. */
  weightUnit: 'kg' | 'lb';
  background: StoryBackground;
  /** The theme's accent, and the ink that reads on it: a PR's mark. */
  accent: string;
  onAccent: string;
  /** The photo under it is drawn (or couldn't be): the story can be captured with it. */
  onBackgroundLoad?: (key: string) => void;
  onBackgroundError?: (key: string) => void;
  storyRef?: Ref<ViewInstance>;
  testID?: string;
}

/**
 * The shareable workout image (Harbir's redesign, 2026-12-03): a 9:16 story laid out at its one
 * size (360x640pt, captured at 1080x1920) in one of five templates (shareTemplates.ts) over its
 * background -- the theme's own photo, darkened so the words read; the person's own photo; or
 * nothing, a see-through image to lay over their own story. Every figure is real logged data in
 * their unit; every exercise is its everyday name and its top set alone, PR where it beats
 * every earlier one; nothing is estimated, and no name, email or id is drawn. The whole canvas is
 * what gets captured; the words stay between a story app's own controls (STORY_CLEAR).
 */
export function ShareStory({
  template,
  data,
  weightUnit,
  background,
  accent,
  onAccent,
  onBackgroundLoad,
  onBackgroundError,
  storyRef,
  testID = `share-story-${template}`,
}: Props) {
  const clear = background.kind === 'clear';
  const headline = spotlightHeadline(data, weightUnit);
  return (
    <View
      ref={storyRef}
      testID={testID}
      collapsable={false}
      accessible
      accessibilityRole="image"
      accessibilityLabel={storyLabel(template, data, weightUnit)}
      style={[styles.canvas, !clear && styles.canvasFilled]}
    >
      <Backdrop
        background={background}
        template={template}
        accent={accent}
        onLoad={onBackgroundLoad}
        onError={onBackgroundError}
      />
      {template === 'spotlight' ? (
        <View testID="share-layout-spotlight" style={styles.spotlight}>
          <CardText
            testID="share-story-headline"
            style={styles.headlineFigure}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {headline.figure}
          </CardText>
          <CardText style={styles.headlineWords}>{headline.words}</CardText>
          <View style={styles.spotlightMark}>
            <ShareWordmark height={17} />
          </View>
        </View>
      ) : template === 'band' ? (
        <View testID="share-layout-band" style={styles.band}>
          <ShareWordmark height={26} stacked />
          <View style={styles.bandStats}>
            {templateStats('band', data, weightUnit).map((stat) => (
              <View key={stat.key} style={styles.statCell}>
                <Stat stat={stat} size="small" />
              </View>
            ))}
          </View>
        </View>
      ) : template === 'stack' ? (
        <View testID="share-layout-stack" style={styles.stack}>
          {templateStats('stack', data, weightUnit).map((stat) => (
            <Stat key={stat.key} stat={stat} size="large" />
          ))}
          <View style={styles.stackMark}>
            <ShareWordmark height={20} />
          </View>
        </View>
      ) : template === 'footer' ? (
        <View testID="share-layout-footer" style={styles.footer}>
          <ShareWordmark height={20} />
          <View style={styles.footerStats}>
            {templateStats('footer', data, weightUnit).map((stat) => (
              <View key={stat.key} style={styles.statCell}>
                <Stat stat={stat} size="small" align="center" />
              </View>
            ))}
          </View>
        </View>
      ) : (
        <TopSetsLayout data={data} unit={weightUnit} accent={accent} onAccent={onAccent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    width: STORY_CANVAS.width,
    height: STORY_CANVAS.height,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  // Under a photo, while it's drawn: the app's own ground.
  canvasFilled: {
    backgroundColor: colors.background,
  },
  // A soft shadow under every word, so it reads over any photo -- a see-through card's too.
  shadow: {
    color: INK,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  centred: {
    alignItems: 'center',
  },
  wordmark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  wordmarkStacked: {
    alignItems: 'center',
    gap: 2,
  },
  wordmarkText: {
    fontFamily: fonts.display,
    color: INK,
  },
  // ---- Spotlight -----------------------------------------------------------
  spotlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SIDE,
  },
  headlineFigure: {
    fontFamily: fonts.display,
    fontSize: 76,
    lineHeight: 80,
    letterSpacing: -0.5,
  },
  headlineWords: {
    fontFamily: fonts.displayMedium,
    fontSize: 18,
    lineHeight: 22,
    color: INK_SOFT,
  },
  spotlightMark: {
    marginTop: 18,
  },
  // ---- Band, Stack, Footer -------------------------------------------------
  band: {
    position: 'absolute',
    left: SIDE,
    right: SIDE,
    bottom: FOOT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  bandStats: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
  },
  stack: {
    position: 'absolute',
    left: SIDE + 4,
    right: SIDE,
    bottom: FOOT,
    gap: 12,
  },
  stackMark: {
    marginTop: 8,
  },
  footer: {
    position: 'absolute',
    left: SIDE - 6,
    right: SIDE - 6,
    bottom: FOOT,
    alignItems: 'center',
    gap: 16,
  },
  footerStats: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: 6,
  },
  statCell: {
    flex: 1,
    minWidth: 0,
  },
  labelSmall: {
    fontFamily: fonts.displayMedium,
    fontSize: 10.5,
    lineHeight: 13,
    color: INK_SOFT,
  },
  valueSmall: {
    fontFamily: fonts.display,
    fontSize: 17,
    lineHeight: 20,
  },
  labelLarge: {
    fontFamily: fonts.displayMedium,
    fontSize: 12,
    lineHeight: 15,
    color: INK_SOFT,
  },
  valueLarge: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 29,
  },
  // ---- Top Sets ------------------------------------------------------------
  topSets: {
    position: 'absolute',
    left: SIDE,
    right: SIDE,
    top: STORY_CLEAR.top + 10,
    bottom: FOOT,
  },
  topSetsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  date: {
    fontFamily: fonts.displayMedium,
    fontSize: 12,
    lineHeight: 15,
    color: INK_SOFT,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 34,
    marginTop: 18,
  },
  rows: {
    flex: 1,
    marginTop: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: withAlpha(INK, 0.2),
  },
  rowCompact: {
    paddingVertical: 5,
  },
  rowNameWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowName: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 19,
    flexShrink: 1,
  },
  rowNameCompact: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 17,
    flexShrink: 1,
  },
  rowFigure: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 22,
  },
  rowFigureCompact: {
    fontFamily: fonts.display,
    fontSize: 15,
    lineHeight: 19,
  },
  pr: {
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  prText: {
    fontFamily: fonts.bold,
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: 0.6,
  },
  more: {
    fontFamily: fonts.displayMedium,
    fontSize: 12,
    lineHeight: 15,
    color: INK_SOFT,
    marginTop: 8,
  },
  statRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
  },
});
