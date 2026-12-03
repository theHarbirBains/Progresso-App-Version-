import { useCallback, useEffect, useRef } from 'react';
import {
  FlatList,
  StyleSheet,
  TouchableOpacity,
  View,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
} from 'react-native';
import { haptic } from './haptics';
import { Text } from './Text';
import { colors, fonts, radii, spacing, typeScale } from '../design/theme';

const ITEM_HEIGHT = 44;
const VISIBLE_ITEMS = 5;
const CONTAINER_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;

interface Props {
  testID: string;
  /** Values are shown in this exact order; `selectedValue` must be one of them. */
  values: string[];
  selectedValue: string;
  onChange: (value: string) => void;
}

/**
 * A single reusable scroll-snap wheel column -- the shared primitive behind
 * DateWheelPicker (month/day/year), WeightWheelPicker, and HeightWheelPicker.
 * Deliberately a plain FlatList with snapping rather than a native picker
 * dependency: no wheel-picker library exists in this project yet, and this
 * gives full control over styling to match the app's theme (see the
 * onboarding architecture inspection/approval).
 *
 * Every value it passes gives a soft tick, as iPhone's own pickers do (Harbir's pick, section 9 --
 * wheel ticks), and so does a value tapped.
 */
export function WheelPicker({ testID, values, selectedValue, onChange }: Props) {
  const listRef = useRef<FlatList<string>>(null);
  const selectedIndex = Math.max(0, values.indexOf(selectedValue));
  // The value last ticked for: the one under the highlight as it turns.
  const ticked = useRef(selectedIndex);
  useEffect(() => {
    ticked.current = selectedIndex;
  }, [selectedIndex]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const index = Math.min(
        values.length - 1,
        Math.max(0, Math.round(event.nativeEvent.contentOffset.y / ITEM_HEIGHT)),
      );
      if (index !== ticked.current) {
        ticked.current = index;
        haptic('selection');
      }
    },
    [values.length],
  );

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const rawIndex = event.nativeEvent.contentOffset.y / ITEM_HEIGHT;
      const index = Math.min(values.length - 1, Math.max(0, Math.round(rawIndex)));
      const value = values[index];
      if (value !== undefined && value !== selectedValue) {
        onChange(value);
      }
    },
    [values, selectedValue, onChange],
  );

  return (
    <View testID={testID} style={styles.container}>
      <View pointerEvents="none" style={styles.highlight} />
      <FlatList
        keyboardDismissMode="on-drag"
        ref={listRef}
        data={values}
        keyExtractor={(value) => value}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        getItemLayout={(_, index) => ({
          length: ITEM_HEIGHT,
          offset: ITEM_HEIGHT * index,
          index,
        })}
        initialScrollIndex={selectedIndex}
        contentContainerStyle={{
          paddingVertical: (CONTAINER_HEIGHT - ITEM_HEIGHT) / 2,
        }}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={handleMomentumEnd}
        renderItem={({ item }) => (
          <TouchableOpacity
            testID={`${testID}-item-${item}`}
            style={styles.item}
            activeOpacity={0.7}
            onPress={() => {
              if (item === selectedValue) return;
              haptic('selection');
              onChange(item);
            }}
          >
            <Text style={[styles.itemText, item === selectedValue && styles.itemTextSelected]}>
              {item}
            </Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: CONTAINER_HEIGHT,
    width: '100%',
    justifyContent: 'center',
  },
  highlight: {
    position: 'absolute',
    top: (CONTAINER_HEIGHT - ITEM_HEIGHT) / 2,
    left: 0,
    right: 0,
    height: ITEM_HEIGHT,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineStrong,
  },
  item: {
    height: ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemText: {
    ...typeScale.figureM,
    color: colors.textMuted,
    paddingHorizontal: spacing.md,
  },
  itemTextSelected: {
    color: colors.textPrimary,
    fontFamily: fonts.monoBold,
  },
});
