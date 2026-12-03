import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale } from '../design/theme';

// Every signed-out screen (Sign In, Sign Up, Forgot/Reset Password, Welcome),
// via AuthFrame. Token-only; inputs and buttons are the shared design
// components, so this holds only the frame and a few text blocks -- in Meet
// Day (section 9): the app's 16pt gutter, the title in Barlow's largeTitle,
// its words in subhead, and hairlines.
export const authStyles = StyleSheet.create({
  // The Screen's scrolling body: centred vertically when the form is short.
  // Horizontal padding here (Screen itself is edge-to-edge by default, see
  // DESIGN.md's Feed section) -- a form screen's inputs/buttons need a real
  // gutter, unlike Feed's own full-bleed cards.
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxxl,
  },
  frame: {
    gap: spacing.xl,
  },
  header: {
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  // The cream P (design/brandMark.ts) at its own shape: 96 wide.
  logo: {
    width: 96,
    height: 80,
    marginBottom: spacing.md,
  },
  title: {
    ...typeScale.largeTitle,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  info: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  errorText: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
  actions: {
    gap: spacing.sm,
  },
  // "or" between the password form and the OAuth buttons, flanked by hairlines.
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairlineStrong,
  },
  dividerText: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },
});
