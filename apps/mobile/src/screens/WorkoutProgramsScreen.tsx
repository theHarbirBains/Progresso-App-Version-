import { AppHeader } from '../design/AppHeader';
import { Screen } from '../design/Screen';
import type { RootStackScreenProps } from '../navigation/types';
import { ProgramBrowser } from '../programs/ProgramBrowser';
import { useProgramHost } from '../programs/programHost';
import { workoutSplitStyles as splitStyles } from './workoutSplitStyles';

type Props = RootStackScreenProps<'WorkoutPrograms'>;

/**
 * The Split Library on a page of its own (programs/ProgramBrowser.tsx) -- days a week, filters,
 * Recommended for You and the library's sections. The first page of onboarding's programs sheet
 * (its `x` closes it); in the app this page is only reached by a link -- Workout Splits' Browse
 * Splits lists the complete splits by days a week (BrowseSplitsScreen).
 */
export function WorkoutProgramsScreen({ navigation }: Props) {
  const host = useProgramHost();

  return (
    <Screen
      contentContainerStyle={splitStyles.page}
      testID="workout-programs"
      header={
        <AppHeader
          title="Split Library"
          onBack={host.mode === 'app' ? () => navigation.goBack() : undefined}
          leftAction={
            host.mode === 'onboarding' && host.close
              ? {
                  icon: 'x',
                  onPress: host.close,
                  accessibilityLabel: 'Close',
                  testID: 'workout-programs-close',
                }
              : undefined
          }
        />
      }
    >
      <ProgramBrowser
        testID="workout-programs-browser"
        preferences={host.preferences}
        chosen={host.chosen}
        onOpen={(choice) => navigation.navigate('ProgramDetail', choice)}
      />
    </Screen>
  );
}
