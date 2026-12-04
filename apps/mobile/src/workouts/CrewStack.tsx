import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Avatar } from '../design/Avatar';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';

/** One person in the group: their photo, or their initial. */
export interface CrewMember {
  key: string;
  name: string;
  avatarUrl: string | null;
}

const FACE = 32;
/** How far each face tucks under the one before it. */
const OVERLAP = 10;
/** The faces shown before "+N". */
const MOST_FACES = 6;

/**
 * Who's working out (Group Start, Meet Day section 6): the crew stack, Harbir's pick. Everyone
 * chosen as overlapping photos -- you first -- beside "You and 2 others". Each person ticked pops
 * into the stack; one unticked drops out of it. The faces already there as the page opens are
 * simply there, and under Reduce Motion every change just happens. VoiceOver reads the line alone.
 */
export function CrewStack({
  members,
  summary,
  testID = 'crew-stack',
}: {
  members: CrewMember[];
  summary: string;
  testID?: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  // The faces there as the page opened, which don't pop.
  const initial = useRef(new Set(members.map((member) => member.key))).current;
  const previous = useRef(members);
  // Faces dropping out: kept on screen until they've gone.
  const [leaving, setLeaving] = useState<CrewMember[]>([]);

  useEffect(() => {
    const now = new Set(members.map((member) => member.key));
    const gone = previous.current.filter((member) => !now.has(member.key));
    previous.current = members;
    if (gone.length === 0 || reduceMotion) return;
    setLeaving((prev) => [
      ...prev.filter((member) => !now.has(member.key)),
      ...gone.filter((member) => !prev.some((p) => p.key === member.key)),
    ]);
  }, [members, reduceMotion]);

  const present = new Set(members.map((member) => member.key));
  const faces = members.slice(0, MOST_FACES);
  const more = members.length - faces.length;
  const dropping = leaving.filter((member) => !present.has(member.key));

  return (
    <View
      testID={testID}
      style={styles.row}
      accessible
      accessibilityRole="text"
      accessibilityLabel={summary}
    >
      <View style={styles.faces} importantForAccessibility="no-hide-descendants">
        {faces.map((member, index) => (
          <Face
            key={member.key}
            member={member}
            first={index === 0}
            pop={!initial.has(member.key) && !reduceMotion}
            leaving={false}
            testID={`${testID}-face-${member.key}`}
          />
        ))}
        {dropping.map((member) => (
          <Face
            key={member.key}
            member={member}
            first={false}
            pop={false}
            leaving
            onGone={() => setLeaving((prev) => prev.filter((p) => p.key !== member.key))}
          />
        ))}
      </View>
      {more > 0 ? <Text style={styles.more}>+{more}</Text> : null}
      <Text testID={`${testID}-summary`} style={styles.summary} numberOfLines={1}>
        {summary}
      </Text>
    </View>
  );
}

function Face({
  member,
  first,
  pop,
  leaving,
  onGone,
  testID,
}: {
  member: CrewMember;
  first: boolean;
  pop: boolean;
  leaving: boolean;
  onGone?: () => void;
  testID?: string;
}) {
  const there = useRef(new Animated.Value(pop ? 0 : 1)).current;

  useEffect(() => {
    if (leaving) {
      Animated.timing(there, { toValue: 0, duration: 160, useNativeDriver: true }).start(
        ({ finished }) => {
          if (finished) onGone?.();
        },
      );
      return;
    }
    if (!pop) return;
    // A tap's small momentum: a little give as it lands.
    Animated.spring(there, {
      toValue: 1,
      stiffness: 380,
      damping: 20,
      mass: 1,
      useNativeDriver: true,
    }).start();
    // Once, as it arrives or starts to leave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  return (
    <Animated.View
      testID={testID}
      style={[
        styles.face,
        !first && styles.tucked,
        {
          opacity: there,
          transform: [{ scale: there.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
        },
      ]}
    >
      <Avatar
        uri={member.avatarUrl}
        initial={member.name.replace('@', '').charAt(0).toUpperCase()}
        size={FACE}
        iconSize={14}
        iconColor={colors.textSecondary}
        circle
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
  },
  faces: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Each face ringed in the page's own colour, so the overlaps read as separate people.
  face: {
    borderRadius: FACE / 2 + 2,
    borderWidth: 2,
    borderColor: colors.background,
    backgroundColor: colors.surfaceRaised,
  },
  tucked: {
    marginLeft: -OVERLAP,
  },
  more: {
    ...typeScale.figureS,
    color: colors.textSecondary,
    marginLeft: -spacing.xs,
  },
  summary: {
    ...typeScale.subhead,
    color: colors.textSecondary,
    flexShrink: 1,
  },
});
