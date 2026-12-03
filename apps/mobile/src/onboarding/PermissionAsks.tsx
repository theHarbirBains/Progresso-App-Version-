import { useState } from 'react';
import { askForSteps } from '../health/steps';
import { requestNotificationPermission } from '../lib/pushNotifications';
import { countryFromLocation } from './countryFromLocation';
import type { OnboardingDraft } from './onboardingDraft';
import { PermissionStep } from './PermissionStep';

// Onboarding's three asks -- location, notifications and Apple Health -- each Allow or Not Now,
// and each answer saved into the draft as it moves on (`onAnswer`).

interface AskProps {
  /** The answer, saved as it moves on. */
  onAnswer: (patch: Partial<OnboardingDraft>) => void;
}

/** Find your country: the phone's location, once, for the country it's in -- never kept. */
export function LocationAsk({ onAnswer }: AskProps) {
  const [locating, setLocating] = useState(false);
  return (
    <PermissionStep
      testID="onboarding-step-location"
      icon="map-pin"
      title="Find your country"
      description="Allow your location and the country you're in goes to the top of the list."
      points={[
        { icon: 'navigation', text: 'Your country first, ready to tap' },
        { icon: 'clock', text: 'Used just this once, while you sign up' },
        { icon: 'shield', text: 'Never sent to Progresso or kept' },
      ]}
      connectLabel="Allow"
      skipLabel="Not Now"
      connectBusy={locating}
      onConnect={() => {
        setLocating(true);
        void countryFromLocation()
          .catch(() => ({ status: 'unknown' as const }))
          .then((result) => {
            setLocating(false);
            onAnswer({
              locationAsked: true,
              locatedCountry: result.status === 'found' ? result.country : null,
            });
          });
      }}
      onSkip={() => onAnswer({ locationAsked: false, locatedCountry: null })}
    />
  );
}

/** Stay in the loop: iPhone's own notifications prompt. */
export function NotificationsAsk({ onAnswer }: AskProps) {
  const [requesting, setRequesting] = useState(false);
  return (
    <PermissionStep
      testID="onboarding-step-push-notifications"
      icon="bell"
      title="Stay in the loop"
      description="Would you like Progresso to send you notifications? You can change this later from Settings."
      points={[
        { icon: 'calendar', text: 'Reminders to train, and a weekly summary' },
        { icon: 'award', text: 'A cheer when you set a new record' },
        { icon: 'heart', text: 'Likes, comments and follow requests' },
      ]}
      connectLabel="Allow"
      skipLabel="Not Now"
      connectBusy={requesting}
      onConnect={() => {
        setRequesting(true);
        void requestNotificationPermission()
          .catch(() => false)
          .then((granted) => {
            setRequesting(false);
            // Saves what iOS actually allowed, so Settings never shows push on without permission.
            onAnswer({ pushNotificationsOptIn: granted });
          });
      }}
      onSkip={() => onAnswer({ pushNotificationsOptIn: false })}
    />
  );
}

/** Count your steps: Apple Health's own sheet, for steps only. */
export function AppleHealthAsk({ onAnswer }: AskProps) {
  return (
    <PermissionStep
      testID="onboarding-step-apple-health"
      icon="heart"
      title="Count your steps"
      description="Allow Apple Health so Progresso can show your steps. Progresso only reads your steps -- it never changes anything in Apple Health or keeps them."
      points={[
        { icon: 'activity', text: "Today's steps on Feed" },
        { icon: 'bar-chart-2', text: 'Your last four weeks in Progress' },
        { icon: 'shield', text: 'Read on your phone, never kept' },
      ]}
      connectLabel="Allow"
      skipLabel="Not Now"
      onConnect={() => {
        // Apple Health's own sheet; whatever's chosen there, move on once it's answered.
        void askForSteps()
          .catch(() => undefined)
          .then(() => onAnswer({ appleHealthAsked: true }));
      }}
      onSkip={() => onAnswer({ appleHealthAsked: false })}
    />
  );
}
