import {
  NavigationContainer,
  StackActions,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ScreenBackdrop } from '../design/AppBackgroundLayer';
import {
  getScreenTransitionOptions,
  useReduceMotionPreference,
} from '../navigation/navigationTransitions';
import type { RootStackParamList } from '../navigation/types';
import { ProgramHostProvider, type ProgramChoice, type ProgramHost } from '../programs/programHost';
import { PROGRAM_SCREENS } from '../programs/programScreens';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { draftPreferences, EMPTY_DRAFT } from './onboardingDraft';
import { OnboardingProgramsContext } from './onboardingPrograms';

type OnboardingStackParamList = RootStackParamList & { Onboarding: undefined };

const Stack = createNativeStackNavigator<OnboardingStackParamList>();

const SwitchToSignIn = createContext<() => void>(() => undefined);

/** Onboarding itself: the stack's first page, under the program pages. */
function OnboardingRoute() {
  return <OnboardingScreen onSwitchToSignIn={useContext(SwitchToSignIn)} />;
}

/** Before onboarding's split question has said what Use Program does. */
const WAITING_HOST: ProgramHost = {
  mode: 'onboarding',
  chosen: null,
  preferences: draftPreferences(EMPTY_DRAFT),
  use: async () => null,
};

const screenLayout = ({ children }: { children: ReactNode }) => (
  <ScreenBackdrop>{children}</ScreenBackdrop>
);

/**
 * Onboarding, as the first page of a stack of its own (there's no account, so no app navigator,
 * yet), with the app's own program pages pushed over it from the split question -- iPhone's own
 * push, Back and swipe back, exactly as in the app (Harbir, 2026-12-06: Use Program did nothing and
 * the pages couldn't be swiped or closed in the full-screen sheet they had been in). Onboarding
 * stays as it was underneath, so coming back loses nothing; Use Program only remembers the choice,
 * and the split is made with the account (submitOnboardingDraft).
 */
export function OnboardingNavigator({ onSwitchToSignIn }: { onSwitchToSignIn: () => void }) {
  const navigationRef = useNavigationContainerRef<OnboardingStackParamList>();
  const reduceMotion = useReduceMotionPreference();
  const [host, setHost] = useState<ProgramHost>(WAITING_HOST);

  const back = useCallback(() => {
    if (navigationRef.isReady() && navigationRef.canGoBack()) {
      navigationRef.dispatch(StackActions.popToTop());
    }
  }, [navigationRef]);
  const open = useCallback(
    (choice?: ProgramChoice | null) => {
      if (!navigationRef.isReady()) return;
      if (choice) navigationRef.navigate('ProgramDetail', choice);
      else navigationRef.navigate('WorkoutPrograms');
    },
    [navigationRef],
  );
  const programs = useMemo(() => ({ open, back, provide: setHost }), [open, back]);

  const screenOptions = useCallback(
    ({ route }: { route: { name: string } }) => ({
      headerShown: false,
      contentStyle: { backgroundColor: 'transparent' },
      ...getScreenTransitionOptions(route.name, reduceMotion),
    }),
    [reduceMotion],
  );

  return (
    <SwitchToSignIn.Provider value={onSwitchToSignIn}>
      <OnboardingProgramsContext.Provider value={programs}>
        <ProgramHostProvider host={host}>
          <NavigationContainer ref={navigationRef}>
            <Stack.Navigator
              initialRouteName="Onboarding"
              screenOptions={screenOptions}
              screenLayout={screenLayout}
            >
              <Stack.Screen name="Onboarding" component={OnboardingRoute} />
              {PROGRAM_SCREENS.map((screen) => (
                <Stack.Screen key={screen.name} name={screen.name} component={screen.component} />
              ))}
            </Stack.Navigator>
          </NavigationContainer>
        </ProgramHostProvider>
      </OnboardingProgramsContext.Provider>
    </SwitchToSignIn.Provider>
  );
}
