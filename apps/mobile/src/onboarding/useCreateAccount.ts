import { useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import type { CreateAccountFields, GoogleSignUpFields } from './CreateAccountStep';
import { submitOnboardingDraft, type OnboardingDraft } from './onboardingDraft';
import { clearOnboardingDraft, saveOnboardingDraft } from './onboardingDraftStorage';
import { setWelcomeStage } from './welcomeStage';

/** The name, username and phone number Create Account adds to the draft. */
function pendingFields(fields: CreateAccountFields | GoogleSignUpFields): Partial<OnboardingDraft> {
  return {
    pendingUsername: fields.username,
    pendingDisplayName: fields.displayName,
    pendingLastName: fields.lastName,
    pendingPhoneNumber: fields.phoneNumber,
  };
}

/**
 * Onboarding's last step, Create Account (OnboardingScreen): the account made, then every answer
 * saved to it -- or, where the email waits to be confirmed or Google signs them in, the answers
 * kept on the phone for App.tsx's Root to finish once a session appears.
 */
export function useCreateAccount({
  draft,
  stepIndex,
  updateDraft,
}: {
  draft: OnboardingDraft;
  stepIndex: number;
  updateDraft: (patch: Partial<OnboardingDraft>) => void;
}) {
  const { signUpWithPassword, signInWithProvider } = useAuth();
  const [saving, setSaving] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState('');

  // Set once signUpWithPassword has actually created the auth account, so a
  // retry after a later failure (e.g. the profile PATCH itself fails)
  // re-attempts only that PATCH -- calling signUp a second time for the
  // same email would just fail with "already exists".
  const accountCreatedRef = useRef(false);
  const credsRef = useRef<{ accessToken: string; userId: string } | null>(null);

  async function createAccount(fields: CreateAccountFields) {
    setSaving(true);
    setError(null);
    // Written into the draft (not just kept as this function's own local
    // fields) so it survives the email-confirmation gap below -- see
    // OnboardingDraft's own comment on pendingUsername/pendingDisplayName.
    updateDraft(pendingFields(fields));

    // The app waits while the answers save, then welcomes them (onboarding/welcomeStage.ts).
    setWelcomeStage('saving');
    try {
      if (!accountCreatedRef.current) {
        const result = await signUpWithPassword(fields.email, fields.password);
        if (result.error) {
          setWelcomeStage('none');
          setError(result.error);
          setSaving(false);
          return;
        }
        accountCreatedRef.current = true;

        if (result.requiresEmailConfirmation) {
          // No session yet -- the draft (already on disk, now including
          // pendingUsername/pendingDisplayName) stays there; App.tsx's Root
          // finishes this the moment a real session appears, once the user
          // confirms and signs in.
          setWelcomeStage('none');
          setConfirmationEmail(fields.email);
          setConfirmationSent(true);
          setSaving(false);
          return;
        }
        if (result.accessToken && result.userId) {
          credsRef.current = { accessToken: result.accessToken, userId: result.userId };
        }
      }

      if (!credsRef.current) {
        throw new Error('Missing session after account creation.');
      }
      await submitOnboardingDraft(
        credsRef.current.accessToken,
        credsRef.current.userId,
        // draft's own state update above hasn't necessarily flushed into
        // this closure yet -- pass the fields through explicitly via a
        // fresh merge instead of relying on the next render's `draft`.
        { ...draft, ...pendingFields(fields) },
      );
      await clearOnboardingDraft();
      setWelcomeStage('welcome');
      // No explicit navigation: signUpWithPassword already established the
      // session above, so AuthProvider's status flips to 'signedIn'
      // shortly after (via its own onAuthStateChange listener), and
      // App.tsx's Root swaps this whole screen for the real, signed-in app
      // on its own.
    } catch (err) {
      setWelcomeStage('none');
      setError(err instanceof Error ? err.message : 'Failed to finish creating your account');
      setSaving(false);
    }
  }

  // Google replaces typing an email/password, nothing else: Display
  // Name/Username still come from this same step (Google's own profile
  // doesn't supply a Progresso username). Unlike signUpWithPassword, OAuth
  // establishes the session itself, so there's no separate "create the
  // account" call here -- just persist the draft (now including
  // pendingUsername/pendingDisplayName) and start the OAuth flow. App.tsx's
  // Root already submits a pending draft the moment a signed-in session
  // with no completed onboarding appears (see its own effect) -- the exact
  // same mechanism createAccount's requiresEmailConfirmation branch
  // relies on above, reused here rather than duplicated.
  async function googleSignUp(fields: GoogleSignUpFields) {
    setGoogleSubmitting(true);
    setError(null);
    const nextDraft: OnboardingDraft = { ...draft, ...pendingFields(fields) };
    updateDraft(pendingFields(fields));
    await saveOnboardingDraft(nextDraft, stepIndex);

    const errorMessage = await signInWithProvider('google');
    if (errorMessage) {
      setError(errorMessage);
      setGoogleSubmitting(false);
    }
  }

  return {
    saving,
    googleSubmitting,
    error,
    confirmationSent,
    confirmationEmail,
    createAccount,
    googleSignUp,
  };
}
