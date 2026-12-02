import { usePreventRemove, type NavigationAction } from '@react-navigation/native';
import { Alert } from 'react-native';

interface Navigation {
  dispatch: (action: NavigationAction) => void;
}

/**
 * Asks before leaving a page holding a typed-in workout that isn't saved -- Log a Past Workout,
 * Edit Workout -- however it's left: the back button, a swipe back, or another section from the
 * tab bar or the menu. Their draft lives only on the page, so without this a stray swipe loses a
 * whole workout's sets. Off while there's nothing to lose, and while saving, so the move to the
 * saved workout's page goes ahead. `usePreventRemove` also holds iPhone's own swipe back.
 */
export function useDiscardDraftGuard(
  navigation: Navigation,
  unsaved: boolean,
  { title, message }: { title: string; message: string },
) {
  usePreventRemove(unsaved, ({ data }) => {
    Alert.alert(title, message, [
      { text: 'Keep Editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
}
