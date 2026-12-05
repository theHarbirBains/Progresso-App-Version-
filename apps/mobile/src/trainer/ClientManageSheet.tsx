import { StyleSheet, View } from 'react-native';
import { BottomSheet } from '../design/BottomSheet';
import { TextButton } from '../design/Button';
import { ListRow } from '../design/ListRow';
import { Text } from '../design/Text';
import { spacing } from '../design/theme';
import type { TrainerClient } from '../lib/api';
import { settingsStyles } from '../settings/settingsStyles';

/**
 * What's behind the "..." on a client's page (TrainerClientDetailScreen): Rep Ranges and Group
 * Workout while you train them, Edit Details for a client you made, Get Claim Code for a history
 * they haven't claimed yet, and End Trainer Link. Each row closes the sheet, then does its thing;
 * End Trainer Link asks first (`onEnd`).
 */
export function ClientManageSheet({
  visible,
  onClose,
  client,
  ending,
  onRepRanges,
  onGroup,
  onEdit,
  onClaimCode,
  onEnd,
}: {
  visible: boolean;
  onClose: () => void;
  client: TrainerClient | null;
  /** Ending the link is under way. */
  ending: boolean;
  onRepRanges: () => void;
  onGroup: () => void;
  onEdit: () => void;
  onClaimCode: () => void;
  onEnd: () => void;
}) {
  const closeThen = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} testID="trainer-client-manage-sheet">
      <Text accessibilityRole="header" style={settingsStyles.sheetTitle}>
        Manage
      </Text>
      {client && client.status === 'active' ? (
        <ListRow
          testID="trainer-client-rep-ranges"
          title="Rep Ranges"
          subtitle="Their range, and exercises outside it"
          onPress={closeThen(onRepRanges)}
        />
      ) : null}
      {client && client.status === 'active' ? (
        <ListRow
          testID="trainer-client-group"
          title="Group Workout"
          subtitle="Coach them with other clients at once"
          divider
          onPress={closeThen(onGroup)}
        />
      ) : null}
      {client?.source === 'managed' ? (
        <ListRow
          testID="trainer-client-edit"
          title="Edit Details"
          divider
          onPress={closeThen(onEdit)}
        />
      ) : null}
      {client?.awaitingClaim ? (
        <ListRow
          testID="trainer-client-claim-code"
          title="Get Claim Code"
          subtitle="Hand this to them so they can link their history"
          divider
          onPress={closeThen(onClaimCode)}
        />
      ) : null}
      <View style={styles.endAction}>
        <TextButton
          testID="trainer-client-end-link"
          label={ending ? 'Ending…' : 'End Trainer Link'}
          destructive
          disabled={ending}
          onPress={onEnd}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  endAction: {
    marginTop: spacing.md,
    alignItems: 'flex-start',
  },
});
