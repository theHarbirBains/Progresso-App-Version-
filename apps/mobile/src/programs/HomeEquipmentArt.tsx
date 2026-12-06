import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { colors, radii } from '../design/theme';
import { HOME_EQUIPMENT_OPTIONS, type HomeEquipment } from './homeEquipment';

/**
 * Harbir's pictures of each piece of home equipment, as he sends them (2026-12-06: "leave room for
 * images for equipment that I will provide to you later") -- bundled under
 * assets/home-equipment/<value>.webp and listed here, one line each:
 *
 *   dumbbells: require('../../assets/home-equipment/dumbbells.webp'),
 *
 * None yet: until one's in, its square shows the option's glyph instead.
 */
// A bundled picture is require()'s asset number.
export const HOME_EQUIPMENT_IMAGES: Partial<Record<HomeEquipment, number>> = {};

/** The square each piece's picture sits in, at a row's left. */
export const HOME_EQUIPMENT_ART_SIZE = 56;

/**
 * A piece of home equipment at a row's left: its picture in a rounded square -- or, until the
 * picture's in, its glyph in the same square, so nothing moves when it arrives. A picture only:
 * the row says what it is.
 */
export function HomeEquipmentArt({ item }: { item: HomeEquipment }) {
  const image = HOME_EQUIPMENT_IMAGES[item];
  const icon = HOME_EQUIPMENT_OPTIONS.find((option) => option.value === item)?.icon ?? 'box';
  return (
    <View
      style={styles.square}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {image ? (
        <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <Feather name={icon} size={22} color={colors.textSecondary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  square: {
    width: HOME_EQUIPMENT_ART_SIZE,
    height: HOME_EQUIPMENT_ART_SIZE,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
});
