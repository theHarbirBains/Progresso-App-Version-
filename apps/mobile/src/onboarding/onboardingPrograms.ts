import { createContext, useContext } from 'react';
import type { ProgramChoice, ProgramHost } from '../programs/programHost';

/** Onboarding's way into the program pages, from OnboardingNavigator. */
export interface OnboardingProgramsValue {
  /** Pushes the Split Library over onboarding -- or, given one, that program's page. */
  open: (choice?: ProgramChoice | null) => void;
  /** Back to onboarding from wherever in the program pages, as it was left. */
  back: () => void;
  /** What Use Program does, and what's recommended and chosen, as onboarding's answers stand. */
  provide: (host: ProgramHost) => void;
}

export const OnboardingProgramsContext = createContext<OnboardingProgramsValue | null>(null);

/** Onboarding's way into the program pages (WorkoutSplitStep). */
export function useOnboardingPrograms(): OnboardingProgramsValue {
  const value = useContext(OnboardingProgramsContext);
  if (!value) throw new Error('useOnboardingPrograms needs OnboardingNavigator');
  return value;
}
