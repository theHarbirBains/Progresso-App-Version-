import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale } from '../design/theme';

// Onboarding's frame (Meet Day, section 9): the app's 16pt gutter, the question in Barlow's
// `title1`, its line in `subhead`, and where it is ("About You · 2 of 6") over it with its
// figures in mono.

export const onboardingStyles = StyleSheet.create({
  screen: {
    flex: 1,
    // Transparent like every other screen, so onboarding sits on the plain
    // background AppBackgroundLayer paints before sign-in.
    backgroundColor: 'transparent',
  },
  keyboardAvoiding: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingBottom: spacing.lg,
  },
  progress: {
    flex: 1,
  },
  // Every question starts at the same height, so moving on never shifts where to look; the body
  // still fills the screen, which keeps Continue at its foot.
  body: {
    flex: 1,
    justifyContent: 'flex-start',
  },
  // "About You · 2 of 6", over each question.
  sectionLabel: {
    ...typeScale.footnote,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  // Its figures ("2", "6"), in mono.
  sectionFigure: {
    ...typeScale.figureS,
    color: colors.textSecondary,
  },
  stepTitle: {
    ...typeScale.title1,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  stepExplanation: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
  },
  // The birthday and height wheels on the page, no card; each picker centres what it holds itself.
  wheels: {
    paddingTop: spacing.sm,
  },
  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
    marginBottom: spacing.md,
  },
  footer: {
    paddingTop: spacing.lg,
  },
  // A quiet line under a step's own buttons: where to find this again later.
  footnote: {
    ...typeScale.footnote,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
