import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Avatar } from '../design/Avatar';
import { haptic } from '../design/haptics';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';

export interface PersonTab {
  key: string;
  /** Their first name, or "You". */
  label: string;
  avatarUrl: string | null;
}

const FACE = 40;

/**
 * A group workout's people (Meet Day section 6, Harbir's pick): a tab each -- their photo, or
 * their initial, over their first name -- the one being logged for ringed in the accent, its name
 * in ink. A row that slides sideways when it doesn't fit; a tap moves to that person with a
 * selection tick.
 */
export function PeopleTabs({
  people,
  active,
  onSelect,
  accentColor,
  testID,
}: {
  people: PersonTab[];
  active: string;
  onSelect: (key: string) => void;
  accentColor: string;
  testID?: string;
}) {
  return (
    <View testID={testID} style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.row}
      >
        {people.map((person) => {
          const selected = person.key === active;
          return (
            <Pressable
              key={person.key}
              testID={testID ? `${testID}-${person.key}` : undefined}
              onPress={() => {
                if (!selected) haptic('selection');
                onSelect(person.key);
              }}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={person.label}
              accessibilityState={{ selected }}
            >
              <View style={[styles.ring, selected && { borderColor: accentColor }]}>
                <Avatar
                  uri={person.avatarUrl}
                  initial={person.label.replace('@', '').charAt(0).toUpperCase()}
                  size={FACE}
                  iconSize={18}
                  iconColor={colors.textSecondary}
                />
              </View>
              <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
                {person.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairlineStrong,
  },
  row: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  tab: {
    alignItems: 'center',
    gap: spacing.xs,
    minWidth: 56,
    borderRadius: 12,
    paddingVertical: spacing.xs,
  },
  pressed: {
    opacity: 0.7,
  },
  // The chosen one's ring, in the accent; the rest keep the room so nothing moves.
  ring: {
    padding: 2,
    borderRadius: FACE / 2 + 4,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  label: {
    ...typeScale.footnote,
    color: colors.textMuted,
    maxWidth: 72,
  },
  labelSelected: {
    color: colors.textPrimary,
  },
});
