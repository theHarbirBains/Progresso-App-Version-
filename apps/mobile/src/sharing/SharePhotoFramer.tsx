import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import type { MontageFrame } from '../lib/api';
import { framedRect, type Size } from '../profile/montage/montageFrame';
import { useFramingGesture } from '../profile/montage/useFramingGesture';
import type { SharePhoto } from './sharePhoto';
import { STORY_CANVAS } from './storyLayout';

/** How much of the stage's height the card takes: room to see the rest of the photo round it. */
const CARD_SHARE = 0.86;

interface Props {
  visible: boolean;
  /** The photo, its size known (it can't be framed without it). */
  photo: SharePhoto;
  /** The card in view, drawn at its own size over this photo as framed. */
  renderStory: (photo: SharePhoto) => ReactNode;
  accentColor: string;
  onAccentColor: string;
  /** Done: the framing to keep -- null for the photo's own again. */
  onDone: (frame: MontageFrame | null) => void;
  onClose: () => void;
  testID?: string;
}

/**
 * Adjust Photo for the share card (Harbir's call, 2026-12-03): a page sheet with the card in view
 * over Your Photo, the rest of the photo faint round it, and the card's frame ringed in the
 * accent. Drag to move the photo, pinch to zoom (useFramingGesture, the montage's own); what's
 * inside the frame is what the card shows. Done keeps it on the phone; Use Automatic goes back to
 * the photo's own framing. VoiceOver: swipe up or down to zoom, and actions to move it.
 */
export function SharePhotoFramer({
  visible,
  photo,
  renderStory,
  accentColor,
  onAccentColor,
  onDone,
  onClose,
  testID = 'share-photo-framer',
}: Props) {
  const [frame, setFrame] = useState<MontageFrame | null>(photo.frame);
  const [stage, setStage] = useState<Size | null>(null);

  // Each time it opens, from where the photo is now.
  useEffect(() => {
    if (visible) setFrame(photo.frame);
  }, [visible, photo.frame]);

  const boxHeight = stage
    ? Math.min(stage.height * CARD_SHARE, (stage.width * STORY_CANVAS.height) / STORY_CANVAS.width)
    : 0;
  const box: Size = {
    width: (boxHeight * STORY_CANVAS.width) / STORY_CANVAS.height,
    height: boxHeight,
  };
  const boxLeft = stage ? (stage.width - box.width) / 2 : 0;
  const boxTop = stage ? (stage.height - box.height) / 2 : 0;
  const scale = box.width / STORY_CANVAS.width;
  const size = photo.size;
  const rect = size && box.width > 0 ? framedRect(box, size, frame) : null;

  const framing = useFramingGesture(box, size, frame, setFrame);

  function handleStageLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setStage({ width, height });
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View testID={testID} style={styles.page}>
        <AppHeader
          title="Adjust Photo"
          safeArea={false}
          rightAction={{
            icon: 'x',
            onPress: onClose,
            accessibilityLabel: 'Close',
            testID: `${testID}-close`,
          }}
        />
        <View style={styles.body}>
          <Text style={styles.hint}>
            Drag to move it, pinch to zoom. What&apos;s inside the frame is what the card shows.
          </Text>
          <View
            testID={`${testID}-stage`}
            style={styles.stage}
            onLayout={handleStageLayout}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Your photo in the card"
            accessibilityValue={{ text: `Zoom ${(frame?.zoom ?? 1).toFixed(1)} times` }}
            accessibilityActions={framing.accessibilityActions}
            onAccessibilityAction={framing.onAccessibilityAction}
            {...framing.panHandlers}
          >
            {rect ? (
              <>
                {/* The whole photo, faint, so what's outside the frame shows. */}
                <Image
                  source={photo.source}
                  style={[
                    styles.around,
                    {
                      left: boxLeft + rect.left,
                      top: boxTop + rect.top,
                      width: rect.width,
                      height: rect.height,
                    },
                  ]}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  accessibilityIgnoresInvertColors
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.card,
                    { left: boxLeft, top: boxTop, width: box.width, height: box.height },
                  ]}
                >
                  <View
                    testID={`${testID}-story`}
                    style={{
                      position: 'absolute',
                      left: (box.width - STORY_CANVAS.width) / 2,
                      top: (box.height - STORY_CANVAS.height) / 2,
                      transform: [{ scale }],
                    }}
                  >
                    {renderStory({ ...photo, frame })}
                  </View>
                </View>
                <View
                  pointerEvents="none"
                  style={[
                    styles.outline,
                    {
                      left: boxLeft,
                      top: boxTop,
                      width: box.width,
                      height: box.height,
                      borderColor: accentColor,
                    },
                  ]}
                />
              </>
            ) : null}
          </View>
          <PrimaryButton
            testID={`${testID}-done`}
            label="Done"
            onPress={() => onDone(frame)}
            accentColor={accentColor}
            onAccentColor={onAccentColor}
          />
          {frame ? (
            <TextButton
              testID={`${testID}-reset`}
              label="Use Automatic"
              onPress={() => setFrame(null)}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.background,
  },
  body: {
    flex: 1,
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  hint: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  stage: {
    flex: 1,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  around: {
    position: 'absolute',
    opacity: 0.3,
  },
  card: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: radii.lg,
    borderCurve: 'continuous',
  },
  outline: {
    position: 'absolute',
    borderWidth: 2,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
  },
});
