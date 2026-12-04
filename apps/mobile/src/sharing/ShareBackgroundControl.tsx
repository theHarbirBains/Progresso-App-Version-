import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { BottomSheet } from '../design/BottomSheet';
import { ListRow } from '../design/ListRow';
import { SegmentedControl } from '../design/SegmentedControl';
import { Text } from '../design/Text';
import { colors, fonts, radii, spacing, typeScale } from '../design/theme';
import { SHARE_BACKDROPS, type ShareBackdropId } from './shareBackdrops';
import { ShareDesign } from './ShareCard';
import { photoRect, type SharePhoto } from './sharePhoto';
import type { ShareBackgroundKind } from './shareLook';
import type { SharePhotoState } from './useSharePhoto';

const THUMB = 36;
const CHOICE = 64;

/** A photo in a circle `size` across, covering it as the card draws it. */
function PhotoCircle({ photo, size }: { photo: SharePhoto; size: number }) {
  const rect = photoRect(size, photo);
  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
      <Image
        source={photo.source}
        style={rect ? { position: 'absolute', ...rect } : { width: size, height: size }}
        contentFit="cover"
        cachePolicy="memory-disk"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/**
 * The six backgrounds side by side (shareBackdrops.ts), each a small tile of itself -- the one
 * chosen ringed in the accent with a tick.
 */
function BackdropTiles({
  chosen,
  onChoose,
  accentColor,
  onAccentColor,
  disabled,
  testID,
}: {
  chosen: ShareBackdropId;
  onChoose: (id: ShareBackdropId) => void;
  accentColor: string;
  onAccentColor: string;
  disabled: boolean;
  testID: string;
}) {
  return (
    <View testID={testID} style={styles.tiles} accessibilityRole="radiogroup">
      {SHARE_BACKDROPS.map((backdrop) => {
        const selected = backdrop.id === chosen;
        return (
          <TouchableOpacity
            key={backdrop.id}
            testID={`${testID}-${backdrop.id}`}
            style={[styles.tile, selected && { borderColor: accentColor }]}
            onPress={() => onChoose(backdrop.id)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={backdrop.name}
            accessibilityState={{ selected, disabled }}
          >
            {backdrop.kind === 'photo' ? (
              <Image
                source={backdrop.photo}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                accessibilityIgnoresInvertColors
              />
            ) : (
              <ShareDesign design={backdrop.id} accent={accentColor} />
            )}
            {selected ? (
              <View style={[styles.tileTick, { backgroundColor: accentColor }]}>
                <Feather name="check" size={10} color={onAccentColor} />
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/**
 * Share Workout's background (Harbir's redesign, 2026-12-03): what the card sits on -- one of its
 * six Backgrounds (four theme photos and two plain designs, darkened so the words read: the
 * default, the theme's own photo where it's one of them), Your Photo, or See-Through (nothing,
 * to lay over their own story). With Background, the six as tiles under it. With Your Photo, the photo chosen with Adjust (where it sits in the
 * card -- SharePhotoFramer, once its size is known) and Change Photo under it; with
 * none chosen yet, the chooser opens -- the profile picture and the montage's photos as circles
 * (the one chosen ringed in the accent), Choose From Photos, and Remove Photo once there's one,
 * with a line that the photo stays on the phone.
 */
export function ShareBackgroundControl({
  background,
  onChange,
  state,
  backdrop,
  onBackdrop,
  accentColor,
  onAccentColor,
  onAdjust,
  disabled = false,
  testID = 'share-background',
}: {
  background: ShareBackgroundKind;
  onChange: (background: ShareBackgroundKind) => void;
  state: SharePhotoState;
  /** The background chosen (or the default one), and choosing another. */
  backdrop: ShareBackdropId;
  onBackdrop: (backdrop: ShareBackdropId) => void;
  /** Opens Adjust Photo, for where the photo sits in the card. */
  onAdjust: () => void;
  accentColor: string;
  onAccentColor: string;
  disabled?: boolean;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const busy = disabled || state.picking || state.setting === null;

  function openChooser() {
    state.loadMontage();
    setOpen(true);
  }

  function choose(next: ShareBackgroundKind) {
    onChange(next);
    // Your Photo with no photo yet: choose one.
    if (next === 'photo' && !state.photo && !state.resolving) openChooser();
  }

  const chosenKey = state.photo?.key ?? null;

  return (
    <>
      <SegmentedControl
        testID={testID}
        options={[
          { value: 'theme', label: 'Background' },
          { value: 'photo', label: 'Your Photo' },
          { value: 'clear', label: 'See-Through' },
        ]}
        value={background}
        onChange={choose}
        disabled={disabled}
        accentColor={accentColor}
        onAccentColor={onAccentColor}
        stretch
        sliding
      />
      {background === 'theme' ? (
        <BackdropTiles
          testID={`${testID}-backdrops`}
          chosen={backdrop}
          onChoose={onBackdrop}
          accentColor={accentColor}
          onAccentColor={onAccentColor}
          disabled={disabled}
        />
      ) : null}
      {background === 'photo' ? (
        <View style={styles.photoRow}>
          {state.picking ? (
            <View style={[styles.circle, styles.thumbWaiting]}>
              <ActivityIndicator color={accentColor} />
            </View>
          ) : state.photo ? (
            <PhotoCircle photo={state.photo} size={THUMB} />
          ) : (
            <View style={[styles.circle, styles.thumbWaiting]}>
              <Feather name="image" size={16} color={colors.textSecondary} />
            </View>
          )}
          <Text style={styles.photoLabel} numberOfLines={1}>
            {state.picking
              ? 'Adding your photo…'
              : state.photo
                ? state.photo.label
                : 'No photo chosen'}
          </Text>
          {/* Where it sits in the card, once its size is known (a photo can't be framed without). */}
          {state.photo && !state.picking ? (
            <TouchableOpacity
              testID={`${testID}-adjust`}
              style={styles.rowAction}
              onPress={onAdjust}
              disabled={busy || !state.photo.size}
              accessibilityRole="button"
              accessibilityLabel="Adjust photo"
              accessibilityHint="Move and zoom it in the card"
              accessibilityState={{ disabled: busy || !state.photo.size }}
            >
              <Text
                style={[
                  styles.change,
                  { color: accentColor },
                  !state.photo.size && styles.actionWaiting,
                ]}
              >
                Adjust
              </Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            testID={`${testID}-photo-row`}
            style={styles.rowAction}
            onPress={openChooser}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={
              state.photo ? `${state.photo.label}. Change photo` : 'Choose your photo'
            }
          >
            <Text style={[styles.change, { color: accentColor }]}>
              {state.photo ? 'Change' : 'Choose Photo'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <BottomSheet visible={open} onClose={() => setOpen(false)} testID={`${testID}-sheet`}>
        <Text style={styles.sheetTitle}>Your Photo</Text>
        <Text style={styles.sheetNote}>
          The card sits on it. It stays on this phone, and is only in the image you share or save.
        </Text>

        <Text style={styles.kicker}>FROM YOUR PROFILE</Text>
        <ScrollView
          keyboardDismissMode="on-drag"
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.choices}
        >
          {state.profilePhotos.map((photo) => {
            const chosen = photo.key === chosenKey;
            return (
              <TouchableOpacity
                key={photo.key}
                testID={`${testID}-choice-${photo.key.split(':')[0]}${
                  photo.key.startsWith('montage:') ? `-${photo.key.slice(8)}` : ''
                }`}
                style={styles.choice}
                onPress={() => {
                  state.chooseProfilePhoto(photo.key);
                  setOpen(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${photo.label}${chosen ? '. Chosen' : ''}`}
                accessibilityState={{ selected: chosen }}
              >
                <View style={[styles.choiceRing, chosen && { borderColor: accentColor }]}>
                  <PhotoCircle photo={photo} size={CHOICE} />
                </View>
                {chosen ? (
                  <View style={[styles.tick, { backgroundColor: accentColor }]}>
                    <Feather name="check" size={12} color={onAccentColor} />
                  </View>
                ) : null}
                <Text style={styles.choiceLabel} numberOfLines={1}>
                  {photo.key.startsWith('avatar:') ? 'Profile' : 'Montage'}
                </Text>
              </TouchableOpacity>
            );
          })}
          {state.montageLoading ? (
            <View style={styles.loadingChoice}>
              <ActivityIndicator color={accentColor} />
            </View>
          ) : null}
        </ScrollView>
        {state.profilePhotos.length === 0 && !state.montageLoading ? (
          <Text testID={`${testID}-none`} style={styles.sheetNote}>
            {state.montageFailed
              ? "Your montage couldn't be loaded. Try again, or choose one from your photos."
              : 'No profile picture or montage photos yet.'}
          </Text>
        ) : null}

        <View style={styles.actions}>
          <ListRow
            testID={`${testID}-library`}
            icon="image"
            title="Choose From Photos"
            onPress={() => {
              setOpen(false);
              void state.chooseFromLibrary();
            }}
          />
          {state.setting?.choice ? (
            <ListRow
              testID={`${testID}-remove`}
              icon="trash-2"
              title="Remove Photo"
              destructive
              chevron={false}
              divider
              onPress={() => {
                state.remove();
                setOpen(false);
              }}
            />
          ) : null}
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  // The six backgrounds, sharing the line's width: square tiles, the chosen one's edge in the accent.
  tiles: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  tile: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: colors.hairlineStrong,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
  },
  tileTick: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 16,
    height: 16,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Your Photo's line: the photo, its name, and Change Photo.
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
  },
  thumbWaiting: {
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoLabel: {
    ...typeScale.callout,
    flex: 1,
    minWidth: 0,
    color: colors.textPrimary,
  },
  change: {
    ...typeScale.callout,
    fontFamily: fonts.semibold,
  },
  // Adjust and Change, side by side at the line's end, each a full 44pt target.
  rowAction: {
    minHeight: 44,
    justifyContent: 'center',
  },
  // Adjust while the photo's size is still being read.
  actionWaiting: {
    opacity: 0.4,
  },
  circle: {
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
  },
  sheetTitle: {
    ...typeScale.cardTitle,
    color: colors.textPrimary,
  },
  sheetNote: {
    ...typeScale.secondary,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  kicker: {
    ...typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
    letterSpacing: 0.8,
    marginTop: spacing.lg,
  },
  choices: {
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  choice: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  // The chosen photo's ring, in the accent; the rest keep a quiet one the same size, so nothing
  // moves when the choice does.
  choiceRing: {
    padding: 2,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.glassBorderStrong,
  },
  tick: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceLabel: {
    ...typeScale.caption,
    color: colors.textSecondary,
  },
  loadingChoice: {
    width: CHOICE + 8,
    height: CHOICE + 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    marginTop: spacing.sm,
  },
});
