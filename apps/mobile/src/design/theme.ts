// Progresso design tokens. "Warm Minimal" is the current direction: warm
// charcoal and near-black surfaces, warm off-white text and one soft amber
// accent, replacing the earlier pitch-black/monochrome look -- see DESIGN.md.
// Every screen's styling should derive from these values rather than
// hand-picking colors/sizes, so the visual system stays coherent.

export const colors = {
  // Warm near-black. Surfaces (below) stay distinct so cards still read as
  // raised against it.
  background: '#12110F',
  surface: '#1C1916',
  surfaceRaised: '#26211C',
  // Used only for the single "hero" card per screen -- a thin amber-tinted
  // border over a warm dark tint instead of a fill, so elevation reads as
  // "this is the important one" without another color block.
  surfaceHero: '#211A13',
  borderHero: '#4F3A24',
  border: '#393129',
  divider: '#2C2620',

  textPrimary: '#F5F0E8',
  textSecondary: '#B6ADA1',
  // A brighter step between textSecondary and textPrimary -- for secondary
  // text sitting where textSecondary's normal contrast reads as too dim
  // (no card behind it, or a card whose own tint isn't enough on its own).
  // Reach for this instead of a one-off hex wherever textSecondary tests
  // too dim in the same way.
  textSecondaryBright: '#D3CBBF',
  // Lifted from #7E7569 (4.2:1 on the background) so small muted text passes AA: 4.9:1.
  textMuted: '#8A8174',

  // The single Progresso brand accent: soft amber. Used for: primary CTA,
  // active states, key performance numbers, chart line, and PR indicators.
  // `onAccent` below is computed per-accent by buildAccentTheme for the two
  // mode accents (accentColor.ts); this literal only backs direct
  // `colors.accent` consumers (Button, Toggle, SegmentedControl, Badge,
  // etc.), so it stays hand-picked for the same dark-ink-on-amber contrast.
  accent: '#D99A50',
  onAccent: '#12110F',

  // The warm cream fill of the one action on a photo hero (Card's `hero`),
  // read against the photo the way Option 4's Start Workout button does --
  // a light pill with dark text, never the amber accent itself.
  heroAction: '#F2E3CD',

  destructive: '#F0555C',
  destructiveBorder: '#3A2226',

  chartAccent: '#D99A50',
  chartMuted: '#393129',

  // Glass-surface hairline borders (see GlassBackground.tsx) -- a warm
  // light-alpha edge that reads as "catching light" against the warm
  // background and its photo, rather than the (much darker) `border`
  // token. `glassBorder` is the default weight (cards,
  // controls); `glassBorderStrong` is for the few persistent chrome
  // surfaces (bottom nav, side menu, bottom sheet) that want a slightly
  // more defined edge against constantly-changing content behind them.
  glassBorder: 'rgba(245, 230, 210, 0.08)',
  glassBorderStrong: 'rgba(245, 230, 210, 0.14)',

  // A raised block inside a widget (StatBlock, icon wells): a faint warm
  // lift over whatever card it sits in, translucent like the card itself, so
  // it never reads as an opaque patch blocking the background photo the
  // card lets through (see `widgetFillAlpha`).
  surfaceLift: 'rgba(245, 230, 210, 0.06)',

  // The warm brown behind the launch screen's P until the theme's photo eases in: app.json's
  // native splash uses the same, so opening the app goes from the splash to the launch screen
  // without a jump from near-black. (Named for the wood the launch once showed.)
  launchWood: '#2E1707',

  // Meet Day (the design system Harbir approved, 2026-12-02): chalk is the judges' three lights --
  // a set or workout that counted -- and magnitude bars in charts, never text; the hairlines are
  // the system's one line, between rows and around attempt boxes.
  chalk: '#ECE7DD',
  hairline: 'rgba(245, 230, 210, 0.10)',
  hairlineStrong: 'rgba(245, 230, 210, 0.16)',
} as const;

// Lifetime ranks (achievements/ranks.ts), Bronze to Legacy: the one place a
// run of hues beyond the accent appears -- by explicit request, each rank its
// own two-colour palette so it reads at a glance: `primary` for its outline,
// name and figures, `deep` for its emblem's body. Flat colour, no gradients or
// glow.
export const rankPalettes = {
  bronze: { primary: '#C98A5A', deep: '#4A2E1C' },
  silver: { primary: '#C3CBD3', deep: '#3A4048' },
  gold: { primary: '#F2C14E', deep: '#5A4214' },
  platinum: { primary: '#7FDCCF', deep: '#1F4A45' },
  diamond: { primary: '#6FB8FF', deep: '#1B3A5C' },
  vanguard: { primary: '#4FD18B', deep: '#174A31' },
  titan: { primary: '#E5506A', deep: '#561A26' },
  sovereign: { primary: '#A97CFF', deep: '#36255C' },
  legacy: { primary: '#FF8BD1', deep: '#55203F' },
} as const;

// Three working radii plus the pill, each with one role so nested surfaces
// stay optically concentric (outer radius >= inner radius + padding gap):
//   sm   -- small inset elements (a wheel-picker highlight, a bar track)
//   md   -- controls: buttons, inputs, chips, icon wells
//   lg   -- surfaces that contain controls: cards, sheets
//   pill -- fully rounded: segmented controls, tabs, badges, avatars
// (Controls previously sat *above* their card in radius -- buttons 14 vs
// cards 10 -- which reads as inverted once a button sits inside a card.)
export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  // Softer, more pronounced corner for the new flat Card redesign (see
  // design/Card.tsx) -- bigger than `lg`, still well short of `pill`.
  xl: 24,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

// The maximum gap between two adjacent Dashboard widgets (cards, stat tiles,
// the rows of tiles that hold them). A deliberate one-off rather than a step
// on the spacing scale above -- 6 sits between xs (4) and sm (8), and
// widget-to-widget separation is its own concept, distinct from a card's
// internal padding. Applied once, as `gap` on each widget stack, so no
// individual widget carries its own outer margin.
export const widgetGap = 6;

// How opaque a widget's fill is -- Card's surface and GlassBackground's
// `surface` tint (AppCard, controls) -- so the background photo stays visible
// through every widget. Measured over the sunset photo's brightest pixels,
// Feed's brighter hero state and scrolling included: at 0.8, textSecondary
// keeps WCAG AA (4.5:1) inside a card, a StatBlock's `surfaceLift` included.
// Don't lower it without re-measuring.
export const widgetFillAlpha = 0.8;

// Loaded via useFonts() in App.tsx before anything renders (Meet Day, the design system Harbir
// approved on 2026-12-02). Barlow carries text -- body, rows, buttons -- and Barlow Condensed the
// display: titles and the names of workouts and exercises, scoreboard lettering that fits a long
// exercise name. Both are bundled (assets/fonts, SIL Open Font License). JetBrains Mono is for
// numeric readouts only, never prose. Every theme shares these: a theme is an accent, never a
// face. The weights below are the only ones loaded -- see `Text` for how a `fontWeight` written
// in a style resolves to one of them.
export const fonts = {
  body: 'Barlow_400Regular',
  displayMedium: 'Barlow_500Medium',
  semibold: 'Barlow_600SemiBold',
  bold: 'Barlow_700Bold',
  display: 'BarlowCondensed_700Bold',
  displayHeavy: 'BarlowCondensed_700Bold',
  displaySemibold: 'BarlowCondensed_600SemiBold',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

// The complete type scale. Use these; do not hand-pick a `fontSize`. Eight
// text tokens plus three numeric readouts replace the 16 distinct literal
// sizes the app had drifted into (10-30px) -- in particular `callout` (14)
// exists because 14 was already the single most-used size, just without a
// token.
export const typeScale = {
  // Largest tier, above screenTitle -- for the rare hero/large-heading
  // moment the reference design language calls for (e.g. a completion
  // screen), not a general replacement for screenTitle.
  display: { fontFamily: fonts.displayHeavy, fontSize: 32 },
  screenTitle: { fontFamily: fonts.displayHeavy, fontSize: 24 },
  sectionHeading: {
    fontFamily: fonts.display,
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
  },
  cardTitle: { fontFamily: fonts.display, fontSize: 16 },
  // Numeric readouts -- JetBrains Mono, the only place it is used.
  statLarge: { fontFamily: fonts.monoBold, fontSize: 30 },
  statMedium: { fontFamily: fonts.mono, fontSize: 19 },
  statSmall: { fontFamily: fonts.monoBold, fontSize: 15 },
  body: { fontFamily: fonts.body, fontSize: 15 },
  // Dense list/row text: titles inside a row, button labels, compact meta.
  callout: { fontFamily: fonts.body, fontSize: 14 },
  // `secondary` already covers the "bodySmall" role (fontSize 13, muted
  // supporting text) -- intentionally not duplicated under a second name.
  secondary: { fontFamily: fonts.body, fontSize: 13 },
  // Form-field label above an input -- distinct from sectionHeading, which
  // is uppercase/letter-spaced for section dividers, not per-field labels.
  label: { fontFamily: fonts.displayMedium, fontSize: 13 },
  caption: { fontFamily: fonts.displayMedium, fontSize: 11 },

  // Meet Day's scale (DESIGN.md): each screen moves to these as it's redesigned, and the tokens
  // above go once nothing uses them. Every one carries its line height; tracking tightens as the
  // size grows. Sentence case throughout -- nothing here is uppercase.
  largeTitle: { fontFamily: fonts.display, fontSize: 36, lineHeight: 38, letterSpacing: -0.36 },
  title1: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30 },
  title2: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26 },
  title3: { fontFamily: fonts.displaySemibold, fontSize: 21, lineHeight: 24 },
  headline: { fontFamily: fonts.displaySemibold, fontSize: 17, lineHeight: 20 },
  reading: { fontFamily: fonts.body, fontSize: 17, lineHeight: 24 },
  buttonLabel: { fontFamily: fonts.displayMedium, fontSize: 17, lineHeight: 22 },
  subhead: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  footnote: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  figureHero: { fontFamily: fonts.monoBold, fontSize: 34, lineHeight: 36, letterSpacing: -0.68 },
  figureL: { fontFamily: fonts.monoBold, fontSize: 24, lineHeight: 28, letterSpacing: -0.48 },
  figureM: { fontFamily: fonts.mono, fontSize: 17, lineHeight: 22, letterSpacing: -0.34 },
  figureS: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 18, letterSpacing: -0.13 },
} as const;

// Minimum comfortable touch target (Apple HIG / WCAG 2.2 native guidance).
// Interactive controls are at least this tall/wide -- either visibly, or via
// `hitSlop` when the visible glyph is smaller (icon buttons).
export const minTouchTarget = 44;

/**
 * Muscle analytics' palette (Progress's Muscles tab, Harbir's colour system, November 2026):
 * distinct hues, so each kind of thing reads at a glance on charcoal rather than as one more shade
 * of gold. The heat levels -- coral for recently trained, amber for frequently, a muted teal for
 * less recently, slate for no recent training -- and blue for the analytics' charts and secondary
 * figures. Gold stays the theme's accent: selected controls and the highlights that matter. Each
 * holds its contrast on the charcoal surfaces without shouting.
 */
export const analyticsColors = {
  recent: '#E8785E',
  frequent: '#E3A33E',
  less: '#5FA79E',
  none: '#66707C',
  chart: '#6E9BE6',
} as const;

/**
 * An exercise guide's palette (Harbir's Exercise Guide design, November 2026), on that page only:
 * blue for the muscle chips under its name, coral and amber for its primary and secondary muscles
 * (the muscle analytics' own two, so a worked muscle reads the same on both pages), and a muted
 * green and red for its Do and Avoid cards. Gold stays the theme's accent: its tabs, step numbers,
 * section icons and Watch Full Demonstration.
 */
export const guideColors = {
  chip: analyticsColors.chart,
  primary: analyticsColors.recent,
  secondary: analyticsColors.frequent,
  do: '#6CBF84',
  avoid: '#E56B6F',
} as const;
