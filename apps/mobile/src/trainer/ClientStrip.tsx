import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { haptic } from '../design/haptics';
import { Text } from '../design/Text';
import { colors, fonts, spacing, typeScale } from '../design/theme';
import { withAlpha } from '../theme/accentColor';
import { useAppTheme } from '../theme/appThemeContext';
import { firstName } from '../workouts/groupWorkoutHistory';
import { ClientAvatar } from './ClientAvatar';

const FACE = 56;

/** One face on the strip. */
export interface StripClient {
  clientId: string;
  name: string;
  avatarUrl?: string | null;
  rankPeak?: number;
}

/**
 * The Trainer Workspace's row of client faces (Activity): All first, then each client you train in
 * their rank frame with their first name, sliding sideways. The one chosen is ringed and named in
 * the accent; a tap picks another (a selection haptic), a tap on the one chosen goes back to All.
 */
export function ClientStrip({
  clients,
  selected,
  onSelect,
  testID,
}: {
  clients: readonly StripClient[];
  /** The client chosen, or null for everyone. */
  selected: string | null;
  onSelect: (clientId: string | null) => void;
  testID?: string;
}) {
  const accent = useAppTheme().accent.accent;
  const pick = (clientId: string | null) => {
    const next = clientId === selected ? null : clientId;
    if (next !== selected) haptic('selection');
    onSelect(next);
  };
  return (
    <ScrollView
      testID={testID}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardDismissMode="on-drag"
      contentContainerStyle={styles.row}
    >
      <Face
        testID={testID ? `${testID}-all` : undefined}
        label="All"
        spoken="All clients"
        chosen={selected === null}
        accent={accent}
        onPress={() => pick(null)}
      >
        <View style={[styles.all, { backgroundColor: withAlpha(accent, 0.14) }]}>
          <Feather name="users" size={22} color={accent} />
        </View>
      </Face>
      {clients.map((client) => (
        <Face
          key={client.clientId}
          testID={testID ? `${testID}-${client.clientId}` : undefined}
          label={firstName(client.name)}
          spoken={client.name}
          chosen={selected === client.clientId}
          accent={accent}
          onPress={() => pick(client.clientId)}
        >
          <ClientAvatar
            name={client.name}
            avatarUrl={client.avatarUrl}
            rankPeak={client.rankPeak}
            size={FACE}
          />
        </Face>
      ))}
    </ScrollView>
  );
}

function Face({
  label,
  spoken,
  chosen,
  accent,
  onPress,
  children,
  testID,
}: {
  label: string;
  spoken: string;
  chosen: boolean;
  accent: string;
  onPress: () => void;
  children: React.ReactNode;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [styles.face, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ selected: chosen }}
    >
      <View style={[styles.ring, chosen && { borderColor: accent }]}>{children}</View>
      <Text
        style={[styles.label, chosen && { color: accent, fontFamily: fonts.semibold }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  face: {
    width: FACE + 12,
    alignItems: 'center',
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.7,
  },
  ring: {
    width: FACE + 8,
    height: FACE + 8,
    borderRadius: (FACE + 8) / 2,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  all: {
    width: FACE,
    height: FACE,
    borderRadius: FACE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...typeScale.caption,
    color: colors.textSecondary,
    maxWidth: FACE + 12,
  },
});
