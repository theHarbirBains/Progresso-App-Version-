import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { Feather } from '@expo/vector-icons';
import { TextInput } from '../design/TextInput';
import { spacing, typeScale } from '../design/theme';
import { AnswerRow } from './AnswerRow';
import { COUNTRIES, countryFlagEmoji, type Country } from './countries';
import { useAppTheme } from '../theme/appThemeContext';

interface Props {
  testID: string;
  value: string | null;
  onChange: (code: string) => void;
  /** The country the phone is in (Find your country), shown first in the list. */
  located?: string | null;
}

// A virtualized (FlatList) search-and-select country picker -- rendered in
// its own plain View by OnboardingScreen, not the outer ScrollView, same
// reasoning as the wheel-picker steps (a FlatList nested inside a
// same-orientation ScrollView trips React Native's own warning and its
// real windowing cost). ~195 countries, alphabetical, filtered by name as
// the user types; no image assets -- each flag is the two-letter code's
// own Unicode regional-indicator glyph (see countries.ts). Each country is
// an answer row (Meet Day, section 9) reaching the screen's edges, its flag
// at the left and a check lit when it's chosen; the country the phone is in,
// when Find your country found it, comes first, marked "Your location".
export function CountryStep({ testID, value, onChange, located = null }: Props) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = q ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(q)) : COUNTRIES;
    const here = located ? matching.find((c) => c.code === located) : undefined;
    return here ? [here, ...matching.filter((c) => c !== here)] : matching;
  }, [query, located]);

  const accent = useAppTheme().accent.accent;

  function renderItem({ item, index }: { item: Country; index: number }) {
    const isHere = item.code === located;
    return (
      <AnswerRow
        testID={`${testID}-option-${item.code}`}
        first={index === 0}
        edge={spacing.lg}
        leading={<Text style={styles.flag}>{countryFlagEmoji(item.code)}</Text>}
        title={item.name}
        extra={
          isHere ? (
            <View testID={`${testID}-located`} style={styles.here}>
              <Feather name="map-pin" size={12} color={accent} />
              <Text style={[styles.hereText, { color: accent }]}>Your location</Text>
            </View>
          ) : null
        }
        selected={item.code === value}
        onPress={() => onChange(item.code)}
        accessibilityLabel={isHere ? `${item.name}, your location` : item.name}
      />
    );
  }

  return (
    <View testID={testID} style={styles.container}>
      <TextInput
        testID={`${testID}-search`}
        placeholder="Search country..."
        value={query}
        onChangeText={setQuery}
        accessibilityLabel="Search country"
      />
      {/* The list reaches the screen's edges, its rows' gutters inside. */}
      <FlatList
        keyboardDismissMode="on-drag"
        testID={`${testID}-list`}
        data={filtered}
        keyExtractor={(item) => item.code}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        style={styles.list}
        contentContainerStyle={styles.listContent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    flex: 1,
    marginTop: spacing.md,
    marginHorizontal: -spacing.lg,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
  },
  flag: {
    fontSize: 22,
  },
  here: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  hereText: {
    ...typeScale.footnote,
  },
});
