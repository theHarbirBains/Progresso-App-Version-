import { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { PrimaryButton, SecondaryButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { SkeletonRows } from '../design/Skeleton';
import { Text } from '../design/Text';
import { colors, spacing, typeScale } from '../design/theme';
import { matchContacts, type FollowSearchResult, type FollowStatus } from '../lib/api';
import { phoneCountry } from '../lib/phoneNumbers';
import { useProfile } from '../profile/ProfileProvider';
import { contactHashes } from './contactHashes';
import { PeopleList } from './PeopleList';

type Step =
  | { kind: 'searching' }
  | { kind: 'ask' }
  | { kind: 'denied' }
  | { kind: 'error'; message: string }
  | { kind: 'found'; people: FollowSearchResult[]; limited: boolean };

/** Who to follow first: those you don't follow yet, then those asked, then those followed. */
const STATUS_ORDER: Record<FollowStatus, number> = { none: 0, pending: 1, accepted: 2 };

/**
 * Find People's Suggested tab (and the welcome's friends step): everyone in your phone's
 * contacts who's on Progresso, found by their email or phone number, each to follow from here
 * -- those you don't follow yet first. Once Progresso may see the contacts they're read each time
 * the tab opens; until then nothing is read until you tap Allow Contacts, which asks. If iPhone
 * was told to show Progresso only some contacts, it says how to allow them all. The addresses and
 * numbers are scrambled on the phone (contactHashes.ts) and only that is sent, and nothing sent
 * is kept.
 */
export function ContactSuggestions({ onOpen }: { onOpen: (userId: string) => void }) {
  const { user, session } = useAuth();
  const accessToken = session?.access_token;
  const country = phoneCountry(useProfile().profile?.country);
  const [step, setStep] = useState<Step>({ kind: 'searching' });

  const find = useCallback(
    async (ask: boolean) => {
      if (!accessToken) return;
      setStep({ kind: 'searching' });
      try {
        const { access, limited, emailHashes, phoneHashes } = await contactHashes(country, {
          ask,
        });
        if (access !== 'granted') {
          setStep({ kind: access === 'denied' ? 'denied' : 'ask' });
          return;
        }
        const people =
          emailHashes.length > 0 || phoneHashes.length > 0
            ? await matchContacts(accessToken, emailHashes, phoneHashes)
            : [];
        setStep({
          kind: 'found',
          people: [...people].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]),
          limited,
        });
      } catch (err) {
        setStep({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Could not look through your contacts',
        });
      }
    },
    [accessToken, country],
  );

  // Read as the tab opens -- asking nothing.
  useEffect(() => {
    void find(false);
  }, [find]);

  if (step.kind === 'searching') {
    return (
      <View style={styles.gutter}>
        <SkeletonRows testID="contact-suggestions-loading" count={4} />
      </View>
    );
  }
  if (step.kind === 'error') {
    return (
      <View style={styles.gutter}>
        <ErrorState
          testID="contact-suggestions-error"
          message={step.message}
          onRetry={() => void find(false)}
        />
      </View>
    );
  }
  if (step.kind === 'denied') {
    return (
      <View testID="contact-suggestions-denied" style={styles.note}>
        <View style={styles.body}>
          <Text style={styles.title}>Progresso can&apos;t see your contacts</Text>
          <Text style={styles.text}>
            To see which of your contacts are on Progresso, allow Contacts for Progresso in your
            iPhone&apos;s Settings.
          </Text>
          <SecondaryButton
            testID="contact-suggestions-settings"
            label="Open iPhone Settings"
            onPress={() => void Linking.openSettings()}
          />
        </View>
      </View>
    );
  }
  if (step.kind === 'ask') {
    return (
      <View testID="contact-suggestions-ask" style={styles.note}>
        <View style={styles.body}>
          <Text style={styles.title}>Find your friends</Text>
          <Text style={styles.text}>
            Allow Progresso to see your contacts, and everyone in them on Progresso shows up here to
            follow. Nothing from your contacts is kept.
          </Text>
          <PrimaryButton
            testID="contact-suggestions-find"
            label="Allow Contacts"
            onPress={() => void find(true)}
          />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.found}>
      {step.limited ? (
        <View testID="contact-suggestions-limited" style={styles.note}>
          <View style={styles.body}>
            <Text style={styles.text}>
              Progresso can only see the contacts you picked. To find everyone, choose Full Access
              under Contacts in your iPhone&apos;s Settings.
            </Text>
            <SecondaryButton
              testID="contact-suggestions-limited-settings"
              label="Open iPhone Settings"
              onPress={() => void Linking.openSettings()}
            />
          </View>
        </View>
      ) : null}
      {step.people.length === 0 ? (
        <View style={styles.gutter}>
          <EmptyState
            testID="contact-suggestions-none"
            title="None of your contacts are on Progresso yet"
            description="When they join, they show up here."
          />
        </View>
      ) : (
        <View testID="contact-suggestions-found">
          <View style={styles.heading}>
            <Text style={styles.headingText}>
              <Text style={styles.headingCount}>{step.people.length}</Text>
              {step.people.length === 1 ? ' contact' : ' contacts'} on Progresso
            </Text>
          </View>
          <PeopleList
            people={step.people}
            selfId={user?.id ?? ''}
            onOpen={onOpen}
            testIDPrefix="contact-suggestions-person"
            edge
          />
        </View>
      )}
    </View>
  );
}

// Meet Day (section 6): no cards. Asking for contacts, or saying they can't be seen, is a short
// note in the page's gutter; the people found are rows to the screen's edges (`PeopleList`'s
// `edge`) under a quiet heading with its count in mono, as Find People's own lists.
const styles = StyleSheet.create({
  found: {
    gap: spacing.lg,
  },
  gutter: {
    paddingHorizontal: spacing.lg,
  },
  note: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  body: {
    gap: spacing.md,
  },
  title: {
    ...typeScale.title3,
    color: colors.textPrimary,
  },
  text: {
    ...typeScale.subhead,
    color: colors.textSecondary,
  },
  heading: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  headingText: {
    ...typeScale.headline,
    color: colors.textMuted,
  },
  headingCount: {
    ...typeScale.figureM,
    color: colors.textSecondary,
  },
});
