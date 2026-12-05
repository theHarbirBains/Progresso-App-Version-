import { useEffect, useState } from 'react';
import { useHealthSetup } from '../health/data/useHealthSetup';
import { HEALTH_PREVIEW_ENABLED } from '../health/preview/healthPreview';
import { stepsAccess } from '../health/steps';
import { useProfile } from '../profile/ProfileProvider';
import { questionsToCatchUp, type CatchUpQuestion, type HealthAnswer } from './catchUpQuestions';
import { accountMadeThisLaunch } from './welcomeStage';

const NOTHING: CatchUpQuestion[] = [];

/** Whether Apple Health is here to ask about, as onboarding decides it: null until it's known. */
function useHealthAvailable(): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(HEALTH_PREVIEW_ENABLED ? null : false);
  useEffect(() => {
    if (!HEALTH_PREVIEW_ENABLED) return undefined;
    let alive = true;
    stepsAccess()
      .then((access) => {
        if (alive) setAvailable(access !== 'unavailable');
      })
      .catch(() => {
        if (alive) setAvailable(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  return available;
}

/**
 * Onboarding's questions waiting for the signed-in account (catchUpQuestions.ts): none while
 * anything they depend on is still being read -- the profile, and what they use for Health where
 * that's asked -- so every one waiting is asked together, and none in the launch the account was
 * made (one skipped there waits for the next time the app opens).
 */
export function useCatchUpQuestions(): CatchUpQuestion[] {
  const { profile, loading } = useProfile();
  const health = useHealthSetup();
  const healthAvailable = useHealthAvailable();
  if (loading || !profile || accountMadeThisLaunch() || healthAvailable === null) return NOTHING;
  let answer: HealthAnswer = 'unknown';
  if (healthAvailable) {
    if (!health.loaded) return NOTHING;
    // A read that failed never asks: it may well be set up.
    if (!health.error) answer = health.setup ? 'answered' : 'unanswered';
  }
  return questionsToCatchUp(profile, { health: answer });
}
