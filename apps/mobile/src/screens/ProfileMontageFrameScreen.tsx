import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton, TextButton } from '../design/Button';
import { Text } from '../design/Text';
import { colors, radii, spacing, typeScale } from '../design/theme';
import type { MontageFrame } from '../lib/api';
import type { RootStackScreenProps } from '../navigation/types';
import {
  framedRect,
  leanFor,
  photoSize,
  PICTURE_BOX_ASPECT,
  type Size,
} from '../profile/montage/montageFrame';
import { photoSource } from '../profile/montage/montageMedia';
import { saveMontageFrame } from '../profile/montage/montageQueries';
import { MontagePanel } from '../profile/montage/ProfileMontage';
import { useFramingGesture } from '../profile/montage/useFramingGesture';
import { Screen } from '../design/Screen';
import { useAppTheme } from '../theme/appThemeContext';

type Props = RootStackScreenProps<'ProfileMontageFrame'>;

/** How much of the page's width the panel's picture box takes. */
const BOX_SHARE = 0.72;
/** How tall the stage is for the box: room to see the rest of the photo around it. */
const STAGE_FOR_BOX = 1.7;
/**
 * Adjust Photo (from Montage, a photo's row): one of your montage's photos in its panel, drawn
 * large, the rest of the photo faint around it. Drag to move it, pinch to zoom; what's inside the
 * frame is what your profile shows. Save keeps it (montageFrame.ts); Use Automatic goes back to
 * the photo centred. VoiceOver: swipe up or down to zoom, and actions to move it.
 */
export function ProfileMontageFrameScreen({ navigation, route }: Props) {
  const { item } = route.params;
  const { accent } = useAppTheme();
  const photo = photoSize(item);
  const [stageWidth, setStageWidth] = useState(0);
  const [frame, setFrame] = useState<MontageFrame | null>(item.frame ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const box: Size = {
    width: stageWidth * BOX_SHARE,
    height: (stageWidth * BOX_SHARE) / PICTURE_BOX_ASPECT,
  };
  const stageHeight = box.height * STAGE_FOR_BOX;
  const boxLeft = (stageWidth - box.width) / 2;
  const boxTop = (stageHeight - box.height) / 2;
  const lean = leanFor(box.height);
  const rect = photo && stageWidth > 0 ? framedRect(box, photo, frame) : null;

  const framing = useFramingGesture(box, photo, frame, setFrame);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveMontageFrame(item.id, frame);
      navigation.goBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not save. Please try again.');
      setSaving(false);
    }
  }

  const panel = {
    left: boxLeft + lean / 2,
    top: boxTop,
    width: box.width - lean,
    height: box.height,
  };

  return (
    <Screen
      testID="profile-montage-frame-screen"
      scroll={false}
      contentContainerStyle={styles.content}
      header={
        <AppHeader
          testID="profile-montage-frame-header"
          title="Adjust Photo"
          onBack={() => navigation.goBack()}
        />
      }
    >
      {photo ? (
        <>
          <Text style={styles.hint}>
            Drag to move it, pinch to zoom. What&apos;s inside the frame is what your profile shows.
          </Text>
          <View
            testID="profile-montage-frame-stage"
            style={[styles.stage, { height: stageHeight || undefined }]}
            onLayout={(event) => setStageWidth(event.nativeEvent.layout.width)}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Your photo in its frame"
            accessibilityValue={{ text: `Zoom ${(frame?.zoom ?? 1).toFixed(1)} times` }}
            accessibilityActions={framing.accessibilityActions}
            onAccessibilityAction={framing.onAccessibilityAction}
            {...framing.panHandlers}
          >
            {rect ? (
              <>
                {/* The whole photo, faint, so you can see what's outside the frame. */}
                <Image
                  source={photoSource(item)}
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
                />
                <MontagePanel {...panel} seam="transparent" style={styles.shownPanel}>
                  <Image
                    testID="profile-montage-frame-photo"
                    source={photoSource(item)}
                    style={{ position: 'absolute', ...rect }}
                    contentFit="cover"
                  />
                </MontagePanel>
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <MontagePanel
                    {...panel}
                    seam={accent.accent}
                    style={[styles.outline, { borderColor: accent.accent }]}
                  />
                </View>
              </>
            ) : null}
          </View>

          {error ? (
            <Text testID="profile-montage-frame-error" style={styles.error}>
              {error}
            </Text>
          ) : null}

          <PrimaryButton
            testID="profile-montage-frame-save"
            label="Save"
            onPress={() => void save()}
            loading={saving}
            disabled={saving}
            accentColor={accent.accent}
            onAccentColor={accent.onAccent}
          />
          {frame ? (
            <TextButton
              testID="profile-montage-frame-reset"
              label="Use Automatic"
              onPress={() => setFrame(null)}
              disabled={saving}
            />
          ) : null}
        </>
      ) : (
        <Text testID="profile-montage-frame-unknown" style={styles.hint}>
          This photo can&apos;t be adjusted. Remove it and add it again to adjust it.
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingTop: spacing.md,
  },
  hint: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  stage: {
    borderRadius: radii.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  around: {
    position: 'absolute',
    opacity: 0.3,
  },
  // The panel showing the photo, with no seam: its picture lines up with the faint one exactly.
  shownPanel: {
    borderLeftWidth: 0,
  },
  outline: {
    borderWidth: 2,
    backgroundColor: 'transparent',
  },
  error: {
    ...typeScale.subhead,
    color: colors.destructive,
  },
});
