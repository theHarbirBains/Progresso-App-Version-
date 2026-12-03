import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../design/AppHeader';
import { PrimaryButton } from '../design/Button';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { Screen } from '../design/Screen';
import { SkeletonRows } from '../design/Skeleton';
import { FeedbackStatusBadge } from '../feedback/FeedbackStatusBadge';
import { CATEGORY_LABELS } from '../feedback/feedbackLabels';
import { fetchMyFeedback } from '../feedback/feedbackQueries';
import type { FeedbackSubmission } from '../lib/feedbackApi';
import type { RootStackScreenProps } from '../navigation/types';
import {
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  settingsListStyles,
} from '../settings/SettingsList';
import { useAppTheme } from '../theme/appThemeContext';
import { formatShortDate } from '../workouts/workoutFormat';

type Props = RootStackScreenProps<'Feedback'>;

/**
 * Feedback & Suggestions (Settings > Support & About): one filled Send Feedback, then everything
 * the person has sent, newest first, each with its status -- read on every visit, so feedback
 * just sent, or a status an admin moved on, shows at once. Only theirs: Supabase's RLS.
 */
export function FeedbackScreen({ navigation }: Props) {
  const { user } = useAuth();
  const userId = user?.id;
  const { accent } = useAppTheme();
  const [items, setItems] = useState<FeedbackSubmission[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setError(null);
    try {
      setItems(await fetchMyFeedback(userId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your feedback');
    }
  }, [userId]);

  // Read on every visit -- the first included: it comes as the page opens.
  useEffect(() => navigation.addListener('focus', () => void load()), [navigation, load]);

  return (
    <Screen
      testID="feedback-screen"
      scrollTestID="feedback-scroll"
      contentContainerStyle={settingsListStyles.page}
      header={
        <AppHeader
          testID="feedback-header"
          title="Feedback & Suggestions"
          onBack={() => navigation.goBack()}
        />
      }
    >
      <SettingsNote>
        <PrimaryButton
          testID="feedback-send"
          label="Send Feedback"
          icon="edit-3"
          onPress={() => navigation.navigate('FeedbackForm')}
          accentColor={accent.accent}
          onAccentColor={accent.onAccent}
        />
      </SettingsNote>

      {items === null && !error ? (
        <SettingsNote>
          <SkeletonRows testID="feedback-loading" count={3} />
        </SettingsNote>
      ) : items === null ? (
        <SettingsNote>
          <ErrorState testID="feedback-error" message={error!} onRetry={() => void load()} />
        </SettingsNote>
      ) : items.length === 0 ? (
        <SettingsNote>
          <EmptyState
            testID="feedback-empty"
            title="Nothing sent yet"
            description="Report a bug, suggest a feature, or tell us what's hard to use. You'll see what happens to it here."
          />
        </SettingsNote>
      ) : (
        <SettingsGroup title="Your Feedback">
          {items.map((item, index) => (
            <SettingsRow
              key={item.id}
              testID={`feedback-item-${item.id}`}
              title={item.title}
              subtitle={`${CATEGORY_LABELS[item.category]} · ${formatShortDate(item.createdAt)}`}
              trailing={<FeedbackStatusBadge status={item.status} />}
              first={index === 0}
              onPress={() => navigation.navigate('FeedbackDetail', { id: item.id })}
              accessibilityLabel={`${item.title}, ${CATEGORY_LABELS[item.category]}, sent ${formatShortDate(item.createdAt)}`}
            />
          ))}
        </SettingsGroup>
      )}
    </Screen>
  );
}
