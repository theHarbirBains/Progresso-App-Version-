import { ScrollView, StyleSheet } from 'react-native';
import { spacing } from '../design/theme';
import { RankExplainer } from './RankExplainer';
import { PageSheet } from '../design/PageSheet';

/**
 * How ranks work, as a page of its own over whatever opened it -- an iPhone page sheet, swiped
 * down or closed with its X. Onboarding opens it from How ranks work, so the step itself stays a
 * line and a button.
 */
export function RankExplainerPage({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <PageSheet
      visible={visible}
      title="How Ranks Work"
      onClose={onClose}
      testID="rank-explainer-page"
      style={styles.page}
    >
      <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={styles.content}>
        <RankExplainer />
      </ScrollView>
    </PageSheet>
  );
}

const styles = StyleSheet.create({
  // Under the sheet's header, a little room before its content.
  page: {
    paddingTop: spacing.md,
  },
  content: {
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
});
