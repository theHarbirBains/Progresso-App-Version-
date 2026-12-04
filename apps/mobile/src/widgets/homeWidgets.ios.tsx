import {
  Circle,
  HStack,
  Image,
  ProgressView,
  Spacer,
  Text,
  VStack,
  ZStack,
} from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  aspectRatio,
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  layoutPriority,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  multilineTextAlignment,
  padding,
  rotationEffect,
  shapes,
  strokeBorder,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { ReactNode } from 'react';
import type { HomeWidgets } from './homeWidgetsTypes';
import type {
  NextWorkoutWidgetProps,
  NutritionWidgetProps,
  StepsWidgetProps,
  WorkoutActivityProps,
} from './widgetProps';

// The home-screen widgets and the Lock Screen workout card. Each layout below is marked
// 'widget': it is turned into a string when the app is built and run by the widget itself,
// outside the app, with only its props -- so it can't use anything from this file or the app,
// only the SwiftUI views and modifiers imported above, under exactly those names (they are what
// the widget's own runtime provides). That's why the colours are written out in each one: the
// app's fill, text, quiet text and hairline (design/theme.ts -- widgetLayouts.test.ts checks they
// still match), and the theme's accent from its props, with the original amber where it has none.
// The app's fonts aren't in the widget, so it uses the system face, its figures in the monospaced
// design like the app's mono readouts. Props may be empty before the app has run once, so each
// one copes with that.
//
// They wear the app's own look (Meet Day -- Harbir's call, 2026-12-03, "fit the new theme"): the
// app's plain dark fill with a faint glow of the theme's accent at the top, never a photo; a quiet
// heading along the top -- what it is on the left, the date on the right -- over a hairline; then
// its body, flat on the fill, no glass panels, pills or glyph chips; and one touch of the accent
// each: Nutrition's ring and bars, Next Workout's Start, the steps' word. Each fills its whole face
// (contentMarginsDisabled in app.json), inset by its own padding, whatever size iPhone it's on.
// Where iOS draws widgets tinted or clear, the system draws their background.
//
// Loading this file does nothing but define the layouts: it's loaded after the app starts
// (loadWidgets.ts), and Metro treats any failure while a file loads then as fatal, whatever
// catches it. Creating the widgets -- the part that hands iOS each layout -- happens in
// homeWidgets(), a plain call loadWidgets can catch a failure from.

const NutritionToday = (props: NutritionWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const FILL = '#12110F';
  const INK = '#F5F0E8';
  const QUIET = '#B6ADA1';
  const HAIRLINE = '#F5E6D229';
  const HEX = /^#[0-9A-Fa-f]{6}$/;
  const ACCENT =
    typeof props.accent === 'string' && HEX.test(props.accent) ? props.accent : '#D99A50';
  const GLOW = typeof props.glow === 'string' && HEX.test(props.glow) ? props.glow : FILL;
  const CLEAR = '#00000000';
  const FULL = { minWidth: 0, maxWidth: 4000, minHeight: 0, maxHeight: 4000 };
  const wide = environment.widgetFamily === 'systemMedium';
  const rule = (
    <HStack
      spacing={0}
      modifiers={[
        frame({ height: 1 }),
        frame({ minWidth: 0, maxWidth: 4000 }),
        background(HAIRLINE),
      ]}
    >
      <Spacer />
    </HStack>
  );
  // What it is on the left, the date on the right, over a hairline.
  const heading = (
    <VStack alignment="leading" spacing={7}>
      <HStack spacing={6}>
        <Text
          modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(QUIET), lineLimit(1)]}
        >
          Nutrition
        </Text>
        <Spacer />
        {props.day ? (
          <Text modifiers={[font({ size: 12 }), foregroundStyle(QUIET), lineLimit(1)]}>
            {props.day}
          </Text>
        ) : null}
      </HStack>
      {rule}
    </VStack>
  );
  const face = (...content: ReactNode[]) => (
    <VStack
      alignment="leading"
      spacing={10}
      modifiers={[
        padding({ all: 14 }),
        frame({ ...FULL, alignment: 'topLeading' }),
        containerBackground(
          {
            type: 'linearGradient',
            colors: [GLOW, FILL],
            startPoint: { x: 0.5, y: 0 },
            endPoint: { x: 0.5, y: 0.7 },
          },
          'widget',
        ),
        widgetURL('progresso://nutrition'),
      ]}
    >
      {content}
    </VStack>
  );
  if (props.locked) {
    return face(
      heading,
      <Spacer />,
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(INK)]}>
        Nutrition isn&apos;t in your membership.
      </Text>,
      <Text modifiers={[font({ size: 12 }), foregroundStyle(QUIET)]}>
        Change it in Progresso: Settings, then Membership.
      </Text>,
    );
  }
  if (!props.signedIn) {
    return face(
      heading,
      <Spacer />,
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(INK)]}>
        {props.signedIn === false
          ? 'Sign in to Progresso to see today.'
          : 'Open Progresso to see today.'}
      </Text>,
    );
  }
  // Calories as a ring as tall as the space below the heading: the day's target all the way
  // round as a hairline track, the share eaten filled in the accent from the top, clockwise. The
  // share is drawn as a sweep of the accent (one colour per 5 degrees, then clear), so it's right
  // at any size.
  const LINE = 6;
  const SWEEP = 72;
  const eaten =
    typeof props.progress === 'number' ? Math.min(1, Math.max(0, props.progress)) : null;
  const lit = eaten === null ? 0 : Math.round(eaten * SWEEP);
  const sweep: string[] = [];
  for (let i = 0; i < SWEEP; i += 1) sweep.push(i < lit ? ACCENT : CLEAR);
  const ring = (
    <ZStack modifiers={[aspectRatio({ ratio: 1, contentMode: 'fit' }), layoutPriority(1)]}>
      <Circle
        modifiers={[
          foregroundStyle(CLEAR),
          strokeBorder({ content: HAIRLINE, style: { lineWidth: LINE }, shape: 'circle' }),
        ]}
      />
      {lit === 0 ? null : (
        <Circle
          modifiers={[
            foregroundStyle(CLEAR),
            strokeBorder({
              content:
                lit >= SWEEP
                  ? ACCENT
                  : { type: 'angularGradient', colors: sweep, center: { x: 0.5, y: 0.5 } },
              style: { lineWidth: LINE },
              shape: 'circle',
            }),
            rotationEffect(-90),
          ]}
        />
      )}
      <VStack spacing={1} modifiers={[padding({ all: LINE + 8 })]}>
        <Text
          modifiers={[
            font({ size: 28, weight: 'bold', design: 'monospaced' }),
            foregroundStyle(INK),
            minimumScaleFactor(0.4),
            lineLimit(1),
          ]}
        >
          {props.calories}
        </Text>
        <Text
          modifiers={[
            font({ size: 10 }),
            foregroundStyle(QUIET),
            minimumScaleFactor(0.6),
            lineLimit(1),
          ]}
        >
          {props.caption}
        </Text>
      </VStack>
    </ZStack>
  );
  if (!wide) {
    return face(
      heading,
      <HStack spacing={0} modifiers={[frame(FULL)]}>
        <Spacer />
        {ring}
        <Spacer />
      </HStack>,
    );
  }
  // Protein, carbs and fat beside the ring, a row each on hairlines: its name, the grams against
  // its target in the mono face, and a thin bar of the accent.
  const macros = props.macros ?? [];
  return face(
    heading,
    <HStack spacing={16} modifiers={[frame(FULL)]}>
      {ring}
      <VStack spacing={0} modifiers={[frame(FULL)]}>
        {macros.map((item, index) => (
          <VStack
            key={item.label}
            alignment="leading"
            spacing={5}
            modifiers={[frame({ ...FULL, alignment: 'leading' })]}
          >
            {index > 0 ? rule : null}
            <Spacer />
            <HStack spacing={0}>
              <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(QUIET)]}>
                {item.label}
              </Text>
              <Spacer />
              <Text
                modifiers={[
                  font({ size: 12, weight: 'semibold', design: 'monospaced' }),
                  foregroundStyle(INK),
                  minimumScaleFactor(0.7),
                  lineLimit(1),
                ]}
              >
                {item.amount}
              </Text>
            </HStack>
            {typeof item.progress !== 'number' ? null : (
              <ProgressView value={item.progress} modifiers={[tint(ACCENT)]} />
            )}
            <Spacer />
          </VStack>
        ))}
      </VStack>
    </HStack>,
  );
};

const NextWorkout = (props: NextWorkoutWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const FILL = '#12110F';
  const INK = '#F5F0E8';
  const QUIET = '#B6ADA1';
  const HAIRLINE = '#F5E6D229';
  const ON_ACCENT = '#12110F';
  const HEX = /^#[0-9A-Fa-f]{6}$/;
  const ACCENT =
    typeof props.accent === 'string' && HEX.test(props.accent) ? props.accent : '#D99A50';
  const GLOW = typeof props.glow === 'string' && HEX.test(props.glow) ? props.glow : FILL;
  const FULL = { minWidth: 0, maxWidth: 4000, minHeight: 0, maxHeight: 4000 };
  const wide = environment.widgetFamily === 'systemMedium';
  // What it is (Next Workout, Workout in Progress) on the left, the date on the right, over a
  // hairline.
  const heading = (title: string) => (
    <VStack alignment="leading" spacing={7}>
      <HStack spacing={6}>
        <Text
          modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(QUIET), lineLimit(1)]}
        >
          {title}
        </Text>
        <Spacer />
        {props.day ? (
          <Text modifiers={[font({ size: 12 }), foregroundStyle(QUIET), lineLimit(1)]}>
            {props.day}
          </Text>
        ) : null}
      </HStack>
      <HStack
        spacing={0}
        modifiers={[
          frame({ height: 1 }),
          frame({ minWidth: 0, maxWidth: 4000 }),
          background(HAIRLINE),
        ]}
      >
        <Spacer />
      </HStack>
    </VStack>
  );
  const face = (url: string, ...content: ReactNode[]) => (
    <VStack
      alignment="leading"
      spacing={wide ? 10 : 4}
      modifiers={[
        padding({ all: 14 }),
        frame({ ...FULL, alignment: 'topLeading' }),
        containerBackground(
          {
            type: 'linearGradient',
            colors: [GLOW, FILL],
            startPoint: { x: 0.5, y: 0 },
            endPoint: { x: 0.5, y: 0.7 },
          },
          'widget',
        ),
        widgetURL(url),
      ]}
    >
      {content}
    </VStack>
  );
  if (!props.signedIn) {
    return face(
      'progresso://feed',
      heading('Next Workout'),
      <Spacer />,
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(INK)]}>
        {props.signedIn === false
          ? 'Sign in to Progresso to see your next workout.'
          : 'Open Progresso to see your next workout.'}
      </Text>,
    );
  }
  const title = (
    <Text
      modifiers={[
        font({ size: wide ? 24 : 20, weight: 'heavy' }),
        foregroundStyle(INK),
        minimumScaleFactor(0.6),
        lineLimit(wide ? 1 : 2),
      ]}
    >
      {props.title}
    </Text>
  );
  const detail = (
    <Text modifiers={[font({ size: 12 }), foregroundStyle(QUIET), lineLimit(wide ? 2 : 1)]}>
      {props.detail}
    </Text>
  );
  // Start (or Resume) as the app's own: filled in the accent, the ink that reads on it.
  const action = (
    <Text
      modifiers={[
        font({ size: 13, weight: 'bold' }),
        foregroundStyle(ON_ACCENT),
        padding({ horizontal: 16, vertical: 7 }),
        background(ACCENT, shapes.capsule()),
      ]}
    >
      {props.action}
    </Text>
  );
  if (!wide) {
    // The heading, the day under it, its button at the foot.
    return face(props.url, heading(props.eyebrow), <Spacer />, title, detail, <Spacer />, action);
  }
  // The day flat on the fill under the heading, its button beside it.
  return face(
    props.url,
    heading(props.eyebrow),
    <HStack spacing={12} modifiers={[frame({ ...FULL, alignment: 'leading' })]}>
      <VStack alignment="leading" spacing={4}>
        {title}
        {detail}
      </VStack>
      <Spacer />
      {action}
    </HStack>,
  );
};

const StepsToday = (props: StepsWidgetProps) => {
  'widget';
  const FILL = '#12110F';
  const INK = '#F5F0E8';
  const QUIET = '#B6ADA1';
  const HAIRLINE = '#F5E6D229';
  const HEX = /^#[0-9A-Fa-f]{6}$/;
  const ACCENT =
    typeof props.accent === 'string' && HEX.test(props.accent) ? props.accent : '#D99A50';
  const GLOW = typeof props.glow === 'string' && HEX.test(props.glow) ? props.glow : FILL;
  const FULL = { minWidth: 0, maxWidth: 4000, minHeight: 0, maxHeight: 4000 };
  // The heading over a hairline; the count, large in the mono face, at the foot.
  return (
    <VStack
      alignment="leading"
      spacing={2}
      modifiers={[
        padding({ all: 14 }),
        frame({ ...FULL, alignment: 'topLeading' }),
        containerBackground(
          {
            type: 'linearGradient',
            colors: [GLOW, FILL],
            startPoint: { x: 0.5, y: 0 },
            endPoint: { x: 0.5, y: 0.7 },
          },
          'widget',
        ),
        widgetURL('progresso://feed'),
      ]}
    >
      <VStack alignment="leading" spacing={7}>
        <HStack spacing={6}>
          <Text
            modifiers={[
              font({ size: 12, weight: 'semibold' }),
              foregroundStyle(QUIET),
              lineLimit(1),
            ]}
          >
            Today
          </Text>
          <Spacer />
          {props.day ? (
            <Text modifiers={[font({ size: 12 }), foregroundStyle(QUIET), lineLimit(1)]}>
              {props.day}
            </Text>
          ) : null}
        </HStack>
        <HStack
          spacing={0}
          modifiers={[
            frame({ height: 1 }),
            frame({ minWidth: 0, maxWidth: 4000 }),
            background(HAIRLINE),
          ]}
        >
          <Spacer />
        </HStack>
      </VStack>
      <Spacer />
      <Text
        modifiers={[
          font({ size: 34, weight: 'bold', design: 'monospaced' }),
          foregroundStyle(INK),
          minimumScaleFactor(0.5),
          lineLimit(1),
        ]}
      >
        {props.signedIn && props.steps ? props.steps : '—'}
      </Text>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(ACCENT)]}>
        Steps
      </Text>
      <Text
        modifiers={[
          font({ size: 11 }),
          foregroundStyle(QUIET),
          minimumScaleFactor(0.8),
          lineLimit(1),
        ]}
      >
        {props.signedIn === false
          ? 'Sign in to Progresso'
          : props.caption
            ? props.caption
            : 'Open Progresso to see your steps'}
      </Text>
    </VStack>
  );
};

const WorkoutInProgress = (props: WorkoutActivityProps) => {
  'widget';
  const FILL = '#12110F';
  const INK = '#F5F0E8';
  const QUIET = '#B6ADA1';
  const ACCENT =
    typeof props.accent === 'string' && /^#[0-9A-Fa-f]{6}$/.test(props.accent)
      ? props.accent
      : '#D99A50';
  const started = new Date(props.startedAt);
  const timer = (size: number, width: number) => (
    <Text
      date={started}
      dateStyle="timer"
      modifiers={[
        font({ size, weight: 'bold', design: 'monospaced' }),
        monospacedDigit(),
        foregroundStyle(ACCENT),
        multilineTextAlignment('trailing'),
        frame({ width, alignment: 'trailing' }),
      ]}
    />
  );
  const glyph = <Image systemName="dumbbell.fill" size={16} color={ACCENT} />;
  const name = (
    <VStack alignment="leading" spacing={2}>
      <Text modifiers={[font({ size: 16, weight: 'bold' }), foregroundStyle(INK)]}>
        {props.title}
      </Text>
      <Text modifiers={[font({ size: 13 }), foregroundStyle(QUIET)]}>{props.kind}</Text>
    </VStack>
  );
  return {
    banner: (
      <HStack spacing={12} modifiers={[padding({ all: 16 }), activityBackgroundTint(FILL)]}>
        {glyph}
        {name}
        <Spacer />
        {timer(26, 120)}
      </HStack>
    ),
    compactLeading: glyph,
    compactTrailing: timer(14, 56),
    minimal: glyph,
    expandedLeading: glyph,
    expandedTrailing: timer(18, 80),
    expandedBottom: name,
  };
};

let created: HomeWidgets | null = null;

/** The widgets and the Lock Screen card, created the first time they're asked for. */
export function homeWidgets(): HomeWidgets {
  created ??= {
    nutritionWidget: createWidget('NutritionToday', NutritionToday),
    nextWorkoutWidget: createWidget('NextWorkout', NextWorkout),
    stepsWidget: createWidget('StepsToday', StepsToday),
    workoutActivity: createLiveActivity('WorkoutInProgress', WorkoutInProgress),
  };
  return created;
}
