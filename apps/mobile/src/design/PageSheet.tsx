import type { ReactNode } from 'react';
import { Modal, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppHeader } from './AppHeader';
import { colors } from './theme';

/**
 * A short task over the page (Meet Day: short tasks are native sheets): iPhone's own page sheet --
 * the page behind steps back, the grabber, a swipe down anywhere closes it as its X does -- with
 * its title in the header. The sheet takes the ground itself, a native Modal being a window of its
 * own. `testID` names the page and `<testID>-close` its X.
 */
export function PageSheet({
  visible,
  title,
  onClose,
  testID,
  style,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  testID?: string;
  /** The page under the header (a sheet's own padding). */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View testID={testID} style={[styles.page, style]}>
        <AppHeader
          title={title}
          safeArea={false}
          rightAction={{
            icon: 'x',
            onPress: onClose,
            accessibilityLabel: 'Close',
            testID: testID ? `${testID}-close` : undefined,
          }}
        />
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
