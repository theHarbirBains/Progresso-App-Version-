import { StyleSheet } from 'react-native';
import { colors, spacing, typeScale } from '../design/theme';

// FoodLibraryScreen (Meet Day -- section 5): one page with no cards, the search and count in the
// page's gutter, and the foods as rows reaching the screen's edges, each a `ListRow` with the
// gutter inside it so a pressed row lights edge to edge, on hairlines under quiet letter headings
// -- as the Exercise Library's.
export const foodLibraryStyles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  // The whole page: the search and count, then the list, which takes the remaining height and
  // scrolls inside itself.
  page: {
    flex: 1,
    gap: spacing.xs,
    paddingBottom: spacing.lg,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  controls: {
    paddingHorizontal: spacing.lg,
  },
  listCard: {
    flex: 1,
  },
  block: {
    marginBottom: spacing.xs,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countText: {
    ...typeScale.footnote,
    color: colors.textMuted,
  },

  // Saved Meals, Usual, Recent or a letter, over its rows: quiet, never in capitals.
  sectionHead: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  sectionHeadText: {
    ...typeScale.headline,
    color: colors.textMuted,
  },
  // A heading after the first: room above it, so the groups read apart.
  laterSection: {
    paddingTop: spacing.lg,
  },
  // A food row: the ListRow (logs it) beside its edit button; consecutive rows in a section are
  // separated by a hairline across both, edge to edge.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // With the pencil at its right, the row keeps a little of the gutter after it.
  rowWithEdit: {
    paddingRight: spacing.xs,
  },
  rowInset: {
    paddingHorizontal: spacing.lg,
  },
  rowInsetBeforeEdit: {
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairlineStrong,
  },

  // A saved meal's sheet: its name, how many foods and calories, the foods, then Log Meal
  // and Edit Meal.
  sheetContent: {
    gap: spacing.sm,
    padding: spacing.lg,
  },
  sheetTitle: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  sheetSummary: {
    ...typeScale.footnote,
    color: colors.textSecondary,
  },
  sheetList: {
    maxHeight: 320,
    marginVertical: spacing.sm,
  },
  sheetError: {
    ...typeScale.footnote,
    color: colors.destructive,
  },
});
