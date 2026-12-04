import type { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
import { setTokenSource } from '../lib/apiAuth';
import { supabase } from '../lib/supabase';
import { forgetThisDevice } from '../lib/pushNotifications';
import { clearSentryUser, setSentryUser } from '../lib/sentry';
import { signInWithOAuthProvider, type OAuthProvider } from './oauth';
import { parseTokensFromUrl } from './parseSessionUrl';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'passwordRecovery';

export interface SignUpResult {
  error: string | null;
  /** True when the project requires email confirmation before a session is issued. */
  requiresEmailConfirmation: boolean;
  /** Null whenever requiresEmailConfirmation is true (or signup failed) -- there is no session yet to get a token from. */
  accessToken: string | null;
  /** The new account's id, straight from this call's own response -- unlike
   * accessToken, the auth account itself exists (and so does its id) even
   * when requiresEmailConfirmation is true. Null only if signup failed. */
  userId: string | null;
}

export interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  signInWithPassword: (email: string, password: string) => Promise<string | null>;
  signUpWithPassword: (email: string, password: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<string | null>;
  updatePassword: (newPassword: string) => Promise<string | null>;
  signInWithProvider: (provider: OAuthProvider) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let mounted = true;

    // A password-recovery email link lands here (cold start or already
    // running). OAuth's own redirect is handled inline by
    // signInWithOAuthProvider instead, since it can wait synchronously on
    // the browser session's result rather than needing this listener —
    // but if the OS also delivers that same URL here, re-establishing the
    // same session is harmless.
    async function handleIncomingUrl(url: string | null) {
      if (!url) return;
      const tokens = parseTokensFromUrl(url);
      if (!tokens) return;
      await supabase.auth.setSession({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      });
    }

    Linking.getInitialURL().then(handleIncomingUrl);
    const urlSubscription = Linking.addEventListener('url', ({ url }) => {
      void handleIncomingUrl(url);
    });

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setStatus(data.session ? 'signedIn' : 'signedOut');
      if (data.session?.user) {
        setSentryUser(data.session.user.id);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!mounted) return;
      setSession(newSession);

      if (event === 'PASSWORD_RECOVERY') {
        setStatus('passwordRecovery');
      } else {
        setStatus(newSession ? 'signedIn' : 'signedOut');
      }

      if (newSession?.user) {
        setSentryUser(newSession.user.id);
      } else {
        clearSentryUser();
      }
    });

    // Supabase's React Native guidance: JS timers pause in the background, so restart token
    // refresh the moment the app is active again rather than waiting for the next timer tick.
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void supabase.auth.startAutoRefresh();
      } else {
        void supabase.auth.stopAutoRefresh();
      }
    });

    // Where the API client gets a current token when the one a screen hands it has expired or is
    // refused (lib/apiAuth.ts): the session's own, which getSession() refreshes first if needed.
    setTokenSource({
      current: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
      refreshed: async (stale) => {
        const { data } = await supabase.auth.getSession();
        const now = data.session?.access_token ?? null;
        if (!now || now !== stale) return now;
        const { data: next } = await supabase.auth.refreshSession();
        return next.session?.access_token ?? null;
      },
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
      urlSubscription.remove();
      appStateSubscription.remove();
      setTokenSource(null);
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      signInWithPassword: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return error?.message ?? null;
      },
      signUpWithPassword: async (email, password) => {
        // Without an explicit emailRedirectTo, Supabase's confirmation
        // email links back to the project's default Site URL (a plain
        // website, not this app) -- deep-linking back into Progresso
        // instead, the same way requestPasswordReset and the OAuth flow
        // already do, is what lets this global handleIncomingUrl listener
        // (above) pick up the resulting session the moment the user taps
        // "Confirm your email", exactly as OnboardingScreen's own "Check
        // your email" copy already promises.
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: Linking.createURL('confirm-email') },
        });
        return {
          error: error?.message ?? null,
          requiresEmailConfirmation: !error && !data.session,
          // Returned directly from this call's own response rather than
          // read back from context's `session`/`user` state, which updates
          // via a separate onAuthStateChange listener and isn't guaranteed
          // to have landed yet by the time this promise resolves -- a
          // caller that needs to write profile fields immediately after
          // signup (e.g. onboarding's own account-creation step) needs
          // values it can trust are current, not a possibly-stale read.
          accessToken: data.session?.access_token ?? null,
          userId: data.user?.id ?? null,
        };
      },
      signOut: async () => {
        // This phone stops getting their pushes first, while the session can still say so.
        await forgetThisDevice(session?.access_token);
        await supabase.auth.signOut();
      },
      requestPasswordReset: async (email) => {
        const redirectTo = Linking.createURL('reset-password');
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        return error?.message ?? null;
      },
      updatePassword: async (newPassword) => {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        return error?.message ?? null;
      },
      signInWithProvider: signInWithOAuthProvider,
    }),
    [status, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
