import { useRef } from 'react';
import { Modal, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppHeader } from '../design/AppHeader';
import { colors, spacing } from '../design/theme';
import { WorkoutComments } from './WorkoutComments';

/**
 * A workout's comments in a sheet over Feed (Harbir's ask, 2026-12-05: "easy and quick to just
 * comment, similar to Instagram -- no need to open the entire workout page"): iPhone's own page
 * sheet, the comments oldest first with the box under them, the keyboard already up as it opens.
 * Post, and the comment lands in the list; swipe down or Close, and the card's count follows
 * (Feed reads its counts again as it closes). A name opens that person's profile. The workout's likes
 * stay on its card.
 */
export function CommentsSheet({
  workoutId,
  onClose,
  onOpenPerson,
  accentColor,
  onAccentColor,
}: {
  /** The workout whose comments are open, or null when the sheet is closed. */
  workoutId: string | null;
  onClose: () => void;
  onOpenPerson: (userId: string) => void;
  accentColor: string;
  onAccentColor: string;
}) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The newest comments and the box stay in view as the comments come in and grow.
  const toEnd = (animated: boolean) => scrollRef.current?.scrollToEnd({ animated });
  return (
    <Modal
      visible={workoutId !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View testID="comments-sheet" style={styles.page}>
        <AppHeader
          title="Comments"
          safeArea={false}
          rightAction={{
            icon: 'x',
            onPress: onClose,
            accessibilityLabel: 'Close',
            testID: 'comments-sheet-close',
          }}
        />
        <ScrollView
          ref={scrollRef}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          // The keyboard's height is taken off the scroll natively, so the box sits just above it.
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.content}
          onContentSizeChange={() => toEnd(false)}
        >
          {workoutId ? (
            <WorkoutComments
              inSheet
              testID="comments-sheet-comments"
              workoutId={workoutId}
              accentColor={accentColor}
              onAccentColor={onAccentColor}
              onOpenPerson={onOpenPerson}
              onPosted={() => requestAnimationFrame(() => toEnd(true))}
            />
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // A native Modal opens its own window, so it takes the ground itself.
  page: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
});
