import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Alert,
  Animated,
  Easing,
  Pressable,
  SectionList,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type SectionListData,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { EmptyState } from '../design/EmptyState';
import { ErrorState } from '../design/ErrorState';
import { haptic } from '../design/haptics';
import { SwipeToDelete } from '../design/SwipeToDelete';
import { Text } from '../design/Text';
import { TextInput } from '../design/TextInput';
import { colors } from '../design/theme';
import { useReduceMotionPreference } from '../navigation/navigationTransitions';
import { exerciseLibraryStyles as styles } from '../screens/exerciseLibraryStyles';
import { groupExercisesByLetter } from './exerciseLibraryGrouping';
import type { Equipment } from './equipment';
import {
  ExerciseFilters,
  type ExerciseFilterCounts,
  type ExerciseFilterKey,
  type ExerciseFilterValues,
} from './ExerciseFilters';
import { ExerciseGuideSheet } from './ExerciseGuideSheet';
import { ExerciseInfoSheet } from './ExerciseInfoSheet';
import { ExercisePhoto } from './ExercisePhoto';
import type { ExerciseRow, ExerciseSource, ExerciseSourceCounts } from './exerciseQueries';
import { FriendPicker } from './FriendPicker';
import { LetterScrubber, SCRUBBER_WIDTH } from './LetterScrubber';
import { gripKindOf, handleTypeOf, type GripKind, type HandleType } from './gripAndHandle';
import { matchesMovement, movementCategoryOf, type MovementCategory } from './movementCategories';
import { MuscleBrowseSkeleton, MuscleBrowseStrip } from './MuscleBrowseStrip';
import type { SharingFriend } from './sharingFriends';
import { machineLine } from './machineDetails';
import { sidesLabel } from './movementTypes';
import { MUSCLE_GROUP_LABELS, type MuscleGroup } from './muscleGroups';
import { SkeletonRows } from '../design/Skeleton';

const SOURCE_OPTIONS: { value: ExerciseSource; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'builtin', label: 'Built-in' },
  { value: 'mine', label: 'Mine' },
  { value: 'friends', label: 'Friends' },
];

/** The Friends tab's filter value for every friend at once. */

/** The word on a shared exercise's row: whose it is. */
const SHARED_LABELS = { trainer: 'Trainer', client: 'Client', friend: 'Friend' } as const;

interface Props {
  searchInput: string;
  onSearchChange: (text: string) => void;
  muscleGroup: MuscleGroup | null;
  onMuscleGroupChange: (group: MuscleGroup | null) => void;
  /**
   * What it's done with; the equipment filter only shows when the caller can change it. Applied
   * here, to the rows in hand, as the muscle filter is -- the caller's rows are every equipment's.
   */
  equipment?: Equipment | null;
  onEquipmentChange?: (equipment: Equipment | null) => void;
  /** Browse by Muscle's tiles above the list (the library's and the picker's), while nothing's searched or chosen. */
  browseByMuscle?: boolean;
  source: ExerciseSource;
  onSourceChange: (source: ExerciseSource) => void;
  sourceCounts: ExerciseSourceCounts | null;
  rows: ExerciseRow[];
  loading: boolean;
  /**
   * The rows for a source or equipment just tapped are on their way (the caller's read): the list
   * fades softly until they're in, as it does for a muscle.
   */
  updating?: boolean;
  error: string | null;
  onRetry: () => void;
  /** The Workout accent, and its soft fill for the selected source tab. */
  accent: { color: string; background: string; onColor: string };
  /** A tap on any exercise (the picker). Its own exercises still get the Mine label. */
  onSelectRow?: (exercise: ExerciseRow) => void;
  /** Greys out a row, e.g. one already in the workout. */
  isRowDisabled?: (exercise: ExerciseRow) => boolean;
  /** Text added after the name, e.g. " (added)". */
  rowSuffix?: (exercise: ExerciseRow) => string;
  /**
   * The library's way into a person's own exercise: its editor. With `onOpenExercise` it's the
   * row's pencil (and its photo); without, the row itself.
   */
  onOpenMine?: (exercise: ExerciseRow) => void;
  /** The library's tap on any exercise: its page -- its top sets, best performances, journey. */
  onOpenExercise?: (exercise: ExerciseRow) => void;
  /** When given, a photo tap calls this instead of opening the photo itself (the picker shows it). */
  onPhotoPress?: (exercise: ExerciseRow) => void;
  /**
   * The library's delete for a person's own exercise: swiping its row left shows Delete (and
   * assistive tech gets it as an action). It asks first; this does the deleting. Without it, as
   * in the picker, no row can be deleted.
   */
  onDeleteMine?: (exercise: ExerciseRow) => Promise<void>;
  /**
   * The people you follow who share exercises (sharingFriends) -- in Friends, one row opening a
   * sheet to search them by name and show only one's exercises (FriendPicker).
   */
  friends?: SharingFriend[];
  /** A row shown first in the list, above the exercises (the picker's Create Custom). */
  listHeader?: ReactNode;
  /**
   * Where a search or filter finds nothing: "Can't find it?" with Create Exercise, handed what was
   * searched for (the library's Create Exercise starts with it as the name).
   */
  onCreate?: (searched: string) => void;
  /** Shown first, above the search: the library's own large title (LargeTitle). */
  heading?: ReactNode;
  /** The list's scroll, for a page whose title collapses with it (AppHeader's `scrollY`). */
  scrollY?: Animated.Value;
  testID?: string;
}

/** The fewest letters worth an index down the edge: a short list is scrolled, not scrubbed. */
const MIN_INDEX_LETTERS = 4;

/**
 * The Exercise Library's browse layout, shared so every exercise picker looks the same. One page,
 * one scrolling list (Meet Day, Harbir's pick for section 3 -- no cards): the search; Equipment,
 * Grip, Handle and Movement filter pills, each opening its choices with their counts; All /
 * Built-in / Mine / Friends with their real counts in mono and a line sliding under the chosen
 * one; the count; Browse by Muscle's tiles; then the exercises, A-Z under letter headings, each a
 * row on a hairline -- its photo, its name, and under it its muscle, equipment, grip and attachment
 * and whose it is (Built-in, Mine) -- with an (i) on its right (Harbir's library redesign,
 * 2026-12-02): a built-in's opens its How to Do It guide, anyone else's its facts
 * (ExerciseInfoSheet), in the library and every picker alike, so an exercise can be checked without
 * opening or adding it. In Friends the count gives way to a choice of friend (FriendPicker). Down
 * the right edge, once the top has scrolled away, the letters to scrub through (LetterScrubber).
 */
export function ExerciseBrowser({
  searchInput,
  onSearchChange,
  muscleGroup,
  onMuscleGroupChange,
  equipment = null,
  onEquipmentChange,
  source,
  onSourceChange,
  sourceCounts,
  rows,
  loading,
  updating = false,
  error,
  onRetry,
  accent,
  onSelectRow,
  isRowDisabled,
  rowSuffix,
  onOpenMine,
  onOpenExercise,
  onPhotoPress,
  onDeleteMine,
  friends = [],
  listHeader,
  browseByMuscle = false,
  onCreate,
  heading,
  scrollY,
  testID = 'exercise-browser',
}: Props) {
  // The movement category chosen (the built-ins' own movement pattern), the grip and the handle --
  // each null for every one.
  const [movement, setMovement] = useState<MovementCategory | null>(null);
  const [grip, setGrip] = useState<GripKind | null>(null);
  const [handle, setHandle] = useState<HandleType | null>(null);
  // In Friends, the one friend whose exercises show, or null for everyone's.
  const [friendId, setFriendId] = useState<string | null>(null);
  // The (i): a built-in's guide (kept once made, so it can slide away), or anyone else's facts.
  const [guideFor, setGuideFor] = useState<{ id: string; name: string } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [infoFor, setInfoFor] = useState<ExerciseRow | null>(null);
  const openInfo = useCallback((exercise: ExerciseRow) => {
    if (exercise.createdBy === null) {
      setGuideFor({ id: exercise.id, name: exercise.name });
      setGuideOpen(true);
    } else {
      setInfoFor(exercise);
    }
  }, []);
  // A friend who no longer shares anything (unfollowed, say) stops being the filter.
  useEffect(() => {
    if (friendId !== null && !friends.some((friend) => friend.id === friendId)) setFriendId(null);
  }, [friends, friendId]);
  const inFriends = source === 'friends';
  // The muscle, equipment and movement filters are applied here, to the rows already in hand --
  // never a new read. A pill changes the moment its choice is tapped; the list (rows with a
  // drawing each) follows as a deferred render that never holds up a tap. Any filter on its way --
  // one of these, or the caller's rows for a source -- fades the list down a touch and lifts it
  // back in as the new rows land.
  const chosen: ExerciseFilterValues = useMemo(
    () => ({ muscle: muscleGroup, equipment, grip, handle, movement }),
    [muscleGroup, equipment, grip, handle, movement],
  );
  const listed = useDeferredValue(chosen);
  const switching = listed !== chosen || updating;
  // The rows of this friend (in Friends), before the three filters.
  const pool = useMemo(
    () => rows.filter((row) => !inFriends || friendId === null || row.shared?.ownerId === friendId),
    [rows, inFriends, friendId],
  );
  const shownRows = useMemo(() => pool.filter((row) => passes(row, listed, null)), [pool, listed]);
  // How many each choice of a filter would show, the other two as they are.
  const filterCounts = useMemo(() => countChoices(pool, chosen), [pool, chosen]);
  const onFilterChange = useCallback(
    <K extends ExerciseFilterKey>(key: K, value: ExerciseFilterValues[K]) => {
      if (key === 'muscle') onMuscleGroupChange(value as MuscleGroup | null);
      else if (key === 'equipment') onEquipmentChange?.(value as Equipment | null);
      else if (key === 'grip') setGrip(value as GripKind | null);
      else if (key === 'handle') setHandle(value as HandleType | null);
      else setMovement(value as MovementCategory | null);
    },
    [onMuscleGroupChange, onEquipmentChange],
  );
  // Browse by Muscle is the muscle filter where it's shown: no pill for it as well.
  const filterKeys: ExerciseFilterKey[] = [
    ...(browseByMuscle ? [] : (['muscle'] as const)),
    ...(onEquipmentChange ? (['equipment'] as const) : []),
    'grip',
    'handle',
    'movement',
  ];
  const anyFilter = Object.values(chosen).some((value) => value !== null);
  const clearFilters = useCallback(() => {
    onMuscleGroupChange(null);
    onEquipmentChange?.(null);
    setGrip(null);
    setHandle(null);
    setMovement(null);
  }, [onMuscleGroupChange, onEquipmentChange]);
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(fade, {
      toValue: switching ? 0.4 : 1,
      duration: switching ? 90 : 220,
      easing: switching ? Easing.out(Easing.quad) : Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [switching, fade]);
  // The rows (never the search above them) dim a touch and lift back in as a filter's rows land.
  const settling = useMemo(
    () => ({
      opacity: fade,
      transform: [{ translateY: fade.interpolate({ inputRange: [0.4, 1], outputRange: [6, 0] }) }],
    }),
    [fade],
  );

  // The one row showing Delete, if any; and whether a row is being swiped, when the list holds
  // its scroll still.
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null);
  const [rowSwiping, setRowSwiping] = useState(false);

  const requestDelete = useCallback(
    (exercise: ExerciseRow) => {
      if (!onDeleteMine) return;
      const remove = async () => {
        try {
          await onDeleteMine(exercise);
          setSwipeOpenId(null);
        } catch (err) {
          Alert.alert(
            `Couldn't delete ${exercise.name}`,
            err instanceof Error ? err.message : 'Please try again.',
          );
        }
      };
      Alert.alert(
        `Delete ${exercise.name}?`,
        'It leaves your library. Past workouts keep their history.',
        [
          { text: 'Keep it', style: 'cancel', onPress: () => setSwipeOpenId(null) },
          { text: 'Delete', style: 'destructive', onPress: () => void remove() },
        ],
      );
    },
    [onDeleteMine],
  );

  // A search's results (rows marked with their searchKind, best first): Best Matches, then
  // Related Exercises -- the same movement or muscles, never mixed in with the matches.
  const searched = useMemo(() => shownRows.some((row) => row.searchKind), [shownRows]);
  const matchCount = useMemo(
    () => shownRows.filter((row) => row.searchKind === 'match').length,
    [shownRows],
  );

  // Otherwise A-Z under a letter each. With a muscle chosen, only the exercises that are for it
  // (their primary muscle group) -- never one that only works it secondarily.
  const listSections = useMemo(() => {
    if (searched) {
      const matches = shownRows.filter((row) => row.searchKind === 'match');
      const related = shownRows.filter((row) => row.searchKind === 'related');
      return [
        ...(matches.length > 0 ? [{ title: SEARCH_SECTIONS.match, data: matches }] : []),
        ...(related.length > 0 ? [{ title: SEARCH_SECTIONS.related, data: related }] : []),
      ];
    }
    return groupExercisesByLetter(shownRows).map((section) => ({
      title: section.letter,
      data: section.data,
    }));
  }, [shownRows, searched]);
  const showList = !error && !loading;

  // The index down the right edge: the A-Z list's own letters, once there are enough of them.
  const letters = useMemo(
    () => (searched || !showList ? [] : listSections.map((section) => section.title)),
    [searched, showList, listSections],
  );
  const indexed = letters.length >= MIN_INDEX_LETTERS;

  // The list scrolls the whole page: the page's title follows it (`scrollY`), and the index comes
  // in once the search and filters above the rows have gone off the top.
  const ownScroll = useRef(new Animated.Value(0)).current;
  const scroll = scrollY ?? ownScroll;
  const listRef = useRef<SectionList<ExerciseRow, { title: string }>>(null);
  const headerHeight = useRef(0);
  const [pastTop, setPastTop] = useState(false);
  const pastTopRef = useRef(false);
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], {
        useNativeDriver: true,
        listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
          const past =
            headerHeight.current > 0 &&
            event.nativeEvent.contentOffset.y > headerHeight.current - INDEX_AFTER;
          if (past !== pastTopRef.current) {
            pastTopRef.current = past;
            setPastTop(past);
          }
        },
      }),
    [scroll],
  );

  // Scrubbing to a letter: straight to its heading. A heading not drawn yet (the list draws a few
  // screens at a time) is first scrolled near, by the rows' average height, then reached.
  const jumpTarget = useRef<number | null>(null);
  const jumpTries = useRef(0);
  const scrollToSection = useCallback((sectionIndex: number) => {
    jumpTarget.current = sectionIndex;
    jumpTries.current = 0;
    listRef.current?.scrollToLocation({
      sectionIndex,
      itemIndex: 0,
      viewPosition: 0,
      animated: false,
    });
  }, []);
  const onScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      const target = jumpTarget.current;
      if (target === null || jumpTries.current >= 3) return;
      jumpTries.current += 1;
      listRef.current?.getScrollResponder()?.scrollTo({
        y: headerHeight.current + info.index * info.averageItemLength,
        animated: false,
      });
      requestAnimationFrame(() => {
        if (jumpTarget.current !== target) return;
        listRef.current?.scrollToLocation({
          sectionIndex: target,
          itemIndex: 0,
          viewPosition: 0,
          animated: false,
        });
      });
    },
    [],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: SectionListData<ExerciseRow, { title: string }> }) => (
      <Animated.View style={settling}>
        <View testID={`exercise-library-section-${section.title}`} style={styles.sectionHead}>
          <Text style={styles.sectionHeadText} accessibilityRole="header">
            {section.title}
          </Text>
        </View>
      </Animated.View>
    ),
    [settling],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: ExerciseRow; index: number }) => {
      // Someone else's, shared: never edited or deleted here, and with no page of its own yet --
      // the person's history with it starts once it's theirs.
      const shared = item.shared;
      const isMine = item.createdBy != null && !shared;
      const deletable = isMine && onDeleteMine !== undefined;
      const disabled = isRowDisabled?.(item) ?? false;
      const onRowPress = onSelectRow
        ? () => onSelectRow(item)
        : onOpenExercise && !shared
          ? () => onOpenExercise(item)
          : isMine && onOpenMine
            ? () => onOpenMine(item)
            : undefined;
      const marker = shared
        ? shared.source === 'friend'
          ? null
          : SHARED_LABELS[shared.source]
        : isMine
          ? 'Mine'
          : 'Built-in';
      const photo =
        onPhotoPress !== undefined && item.photoUrl ? (
          <TouchableOpacity
            testID={`exercise-item-${item.id}-photo`}
            onPress={() => item.photoUrl && onPhotoPress(item)}
            disabled={!item.photoUrl}
            accessibilityRole={item.photoUrl ? 'imagebutton' : undefined}
            accessibilityLabel={item.photoUrl ? `View ${item.name} photo` : undefined}
          >
            <ExercisePhoto uri={item.photoUrl} name={item.name} />
          </TouchableOpacity>
        ) : (
          <ExercisePhoto
            testID={`exercise-item-${item.id}-photo`}
            uri={item.photoUrl}
            name={item.name}
            onEdit={isMine && onOpenMine ? () => onOpenMine(item) : undefined}
            exerciseId={item.createdBy === null ? item.id : undefined}
            slug={item.slug}
          />
        );
      const title = `${item.name}${rowSuffix?.(item) ?? ''}`;
      // Its gym, handle, loading and pulley after the muscle, so two machines of the same name
      // read apart -- then whose it is (Built-in, Mine, Trainer...).
      const subtitle = [
        machineLine(item, MUSCLE_GROUP_LABELS[item.muscleGroup], sidesLabel(item.movementType)),
        marker,
      ]
        .filter((part): part is string => Boolean(part))
        .join(' · ');
      const divided = !deletable && index > 0;
      const tappable = !disabled && onRowPress !== undefined;
      const rowStyle = [
        styles.row,
        indexed && styles.rowIndexed,
        divided && styles.rowDivider,
        disabled && styles.rowDisabled,
      ];
      const body = (
        <>
          {photo}
          <View style={styles.flex}>
            <Text style={styles.rowName} numberOfLines={2}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.rowLine} numberOfLines={2}>
                {subtitle}
              </Text>
            ) : null}
            {shared ? (
              <Text style={styles.rowLine} numberOfLines={1}>
                From {shared.ownerName}
              </Text>
            ) : null}
          </View>
          <TouchableOpacity
            testID={`exercise-info-${item.id}`}
            onPress={() => openInfo(item)}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={`About ${item.name}`}
            style={styles.infoButton}
          >
            <Feather name="info" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </>
      );
      // The row is one accessible element, so the (i) and the photo inside it are out of
      // VoiceOver's reach: each is an action of the row instead, with a swipe's Delete.
      const a11y = {
        accessibilityLabel: subtitle ? `${title}, ${subtitle}` : title,
        accessibilityActions: [
          { name: 'info', label: `About ${item.name}` },
          ...(onPhotoPress !== undefined && item.photoUrl
            ? [{ name: 'photo', label: `View ${item.name} photo` }]
            : []),
          ...(deletable ? [{ name: 'delete', label: 'Delete' }] : []),
        ],
        onAccessibilityAction: (event: { nativeEvent: { actionName: string } }) => {
          const action = event.nativeEvent.actionName;
          if (action === 'info') openInfo(item);
          else if (action === 'photo' && item.photoUrl) onPhotoPress?.(item);
          else if (action === 'delete' && deletable) requestDelete(item);
        },
      };
      const row = tappable ? (
        <Pressable
          testID={`exercise-item-${item.id}`}
          onPress={onRowPress}
          style={({ pressed }) => [rowStyle, pressed && styles.rowPressed]}
          accessibilityRole="button"
          accessibilityState={{ disabled: false }}
          {...a11y}
        >
          {body}
        </Pressable>
      ) : (
        <View
          testID={`exercise-item-${item.id}`}
          style={rowStyle}
          accessible
          accessibilityState={{ disabled }}
          {...a11y}
        >
          {body}
        </View>
      );
      return (
        <Animated.View style={settling}>
          {deletable ? (
            <SwipeToDelete
              testID={`exercise-swipe-${item.id}`}
              style={index > 0 && styles.rowDivider}
              name={item.name}
              open={swipeOpenId === item.id}
              onOpenChange={(open) => setSwipeOpenId(open ? item.id : null)}
              onSwipingChange={setRowSwiping}
              onDelete={() => requestDelete(item)}
            >
              {row}
            </SwipeToDelete>
          ) : (
            row
          )}
        </Animated.View>
      );
    },
    [
      indexed,
      openInfo,
      isRowDisabled,
      onDeleteMine,
      onOpenExercise,
      onOpenMine,
      onPhotoPress,
      onSelectRow,
      requestDelete,
      rowSuffix,
      settling,
      swipeOpenId,
    ],
  );

  // Everything above the rows, scrolling with them.
  const top = (
    <View
      testID={`${testID}-top`}
      onLayout={(event: LayoutChangeEvent) => {
        headerHeight.current = event.nativeEvent.layout.height;
      }}
    >
      {heading}
      <View testID={`${testID}-browse`} style={styles.browse}>
        <TextInput
          testID="exercise-search"
          placeholder="Search name, muscle, equipment, grip..."
          accessibilityLabel="Search exercises"
          value={searchInput}
          onChangeText={onSearchChange}
          autoCapitalize="none"
          leftAccessory={<Feather name="search" size={16} color={colors.textMuted} />}
        />

        <View testID="exercise-library-filters-wrap" style={styles.chipsWrap}>
          <ExerciseFilters
            testID={`${testID}-filters`}
            values={chosen}
            counts={filterCounts}
            onChange={onFilterChange}
            keys={filterKeys}
            accentColor={accent.color}
            active={anyFilter}
            onClear={clearFilters}
          />
        </View>

        <SourceSwitch
          source={source}
          counts={sourceCounts}
          onChange={onSourceChange}
          accentColor={accent.color}
        />
      </View>

      {inFriends ? (
        friends.length > 0 ? (
          <View style={styles.gutter}>
            <FriendPicker
              testID="exercise-friend-filter"
              friends={friends}
              value={friendId}
              onChange={setFriendId}
              accentColor={accent.color}
            />
          </View>
        ) : null
      ) : showList ? (
        <Text testID="exercise-library-count" style={styles.countText}>
          {searched
            ? searchCountText(matchCount, shownRows.length - matchCount)
            : `${shownRows.length} ${shownRows.length === 1 ? 'exercise' : 'exercises'}`}
        </Text>
      ) : null}

      {showList && browseByMuscle ? (
        <MuscleBrowseStrip
          testID={`${testID}-muscle-browse`}
          counts={filterCounts.muscle}
          chosen={muscleGroup}
          onChoose={onMuscleGroupChange}
          accentColor={accent.color}
          inset={styles.gutter.paddingHorizontal}
        />
      ) : null}
      {showList && listHeader ? <View style={styles.gutter}>{listHeader}</View> : null}
    </View>
  );

  const empty = error ? (
    <View style={styles.gutter}>
      <ErrorState testID="exercise-library-error" message={error} onRetry={onRetry} />
    </View>
  ) : loading ? (
    <View testID="exercise-library-loading">
      {browseByMuscle ? (
        <MuscleBrowseSkeleton
          testID={`${testID}-muscle-browse-loading`}
          inset={styles.gutter.paddingHorizontal}
        />
      ) : null}
      <View style={styles.gutter}>
        <SkeletonRows count={6} />
      </View>
    </View>
  ) : (
    <View style={styles.gutter}>
      {source === 'friends' && !searchInput.trim() && !anyFilter ? (
        <EmptyState
          testID="exercise-library-empty"
          title="Nothing from friends yet"
          description="Exercises made by the people you follow show here, to add to your own library."
        />
      ) : onCreate ? (
        <EmptyState
          testID="exercise-library-empty"
          icon={<Feather name="plus-circle" size={28} color={accent.color} />}
          title="Can't find it?"
          description={
            searchInput.trim()
              ? `Nothing matches "${searchInput.trim()}". Create it as your own exercise and it stays in your library.`
              : 'Nothing matches these filters. Create it as your own exercise and it stays in your library.'
          }
          action={{
            label: 'Create Exercise',
            onPress: () => onCreate(searchInput.trim()),
            testID: 'exercise-library-empty-create',
          }}
        />
      ) : (
        <EmptyState testID="exercise-library-empty" title="No exercises found" />
      )}
    </View>
  );

  return (
    <View testID="exercise-library-list" style={styles.flex}>
      <Animated.SectionList
        ref={listRef}
        keyboardDismissMode="on-drag"
        testID="exercise-library-list-section"
        sections={showList ? listSections : []}
        keyExtractor={(item) => item.id}
        // A screenful or so at first, and only a few screens either side kept drawn: a filter with
        // forty exercises doesn't draw forty pictures at once.
        initialNumToRender={10}
        maxToRenderPerBatch={6}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!rowSwiping}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollToIndexFailed={onScrollToIndexFailed}
        contentContainerStyle={styles.listContent}
        accessibilityState={{ busy: switching }}
        ListHeaderComponent={top}
        ListEmptyComponent={empty}
        renderSectionHeader={renderSectionHeader}
        renderItem={renderItem}
      />
      {indexed ? (
        <LetterScrubber
          testID={`${testID}-index`}
          letters={letters}
          onLetter={scrollToSection}
          shown={pastTop}
          accentColor={accent.color}
        />
      ) : null}
      {guideFor ? (
        <ExerciseGuideSheet
          testID={`${testID}-guide`}
          visible={guideOpen}
          onClose={() => setGuideOpen(false)}
          exerciseId={guideFor.id}
          exerciseName={guideFor.name}
        />
      ) : null}
      <ExerciseInfoSheet
        testID={`${testID}-info`}
        exercise={infoFor}
        onClose={() => setInfoFor(null)}
        onEdit={
          onOpenMine
            ? (exercise) => {
                setInfoFor(null);
                onOpenMine(exercise);
              }
            : undefined
        }
      />
    </View>
  );
}

/** How close to the rows the list has to scroll before the index comes in. */
const INDEX_AFTER = 24;

/**
 * All / Built-in / Mine / Friends: each its name over its real count in mono, the chosen one in full
 * ink with the accent's line under it -- the line sliding across as another is chosen (critically
 * damped; set straight there under Reduce Motion), with a selection tick.
 */
function SourceSwitch({
  source,
  counts,
  onChange,
  accentColor,
}: {
  source: ExerciseSource;
  counts: ExerciseSourceCounts | null;
  onChange: (source: ExerciseSource) => void;
  accentColor: string;
}) {
  const reduceMotion = useReduceMotionPreference();
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    SOURCE_OPTIONS.findIndex((option) => option.value === source),
  );
  const segment = width / SOURCE_OPTIONS.length;
  const slide = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    if (reduceMotion) {
      slide.setValue(index);
      return;
    }
    Animated.spring(slide, {
      toValue: index,
      stiffness: 420,
      damping: 41,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }, [index, reduceMotion, slide]);
  return (
    <View
      testID="exercise-source-switch"
      style={styles.sources}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {SOURCE_OPTIONS.map((option) => {
        const selected = option.value === source;
        const count = counts?.[option.value] ?? null;
        return (
          <Pressable
            key={option.value}
            testID={`exercise-source-${option.value}`}
            style={styles.source}
            onPress={() => {
              if (selected) return;
              haptic('selection');
              onChange(option.value);
            }}
            accessibilityRole="button"
            accessibilityLabel={
              count !== null ? `${option.label}, ${count} exercises` : option.label
            }
            accessibilityState={{ selected }}
          >
            <Text
              style={[styles.sourceLabel, selected && styles.sourceLabelChosen]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
            <Text testID={`exercise-source-${option.value}-count`} style={styles.sourceCount}>
              {count !== null ? String(count) : ' '}
            </Text>
          </Pressable>
        );
      })}
      {width > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sourceLine,
            {
              width: segment,
              backgroundColor: accentColor,
              transform: [
                {
                  translateX: slide.interpolate({
                    inputRange: [0, SOURCE_OPTIONS.length - 1],
                    outputRange: [0, segment * (SOURCE_OPTIONS.length - 1)],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
    </View>
  );
}

/** Whether a row passes the filters -- all but `skip`, when counting that one's choices. */
function passes(
  row: ExerciseRow,
  values: ExerciseFilterValues,
  skip: ExerciseFilterKey | null,
): boolean {
  if (skip !== 'muscle' && values.muscle !== null && row.muscleGroup !== values.muscle) {
    return false;
  }
  if (skip !== 'equipment' && values.equipment !== null && row.equipment !== values.equipment) {
    return false;
  }
  if (skip !== 'grip' && values.grip !== null && gripKindOf(row.grip) !== values.grip) {
    return false;
  }
  if (
    skip !== 'handle' &&
    values.handle !== null &&
    handleTypeOf(row.attachment) !== values.handle
  ) {
    return false;
  }
  if (skip !== 'movement' && !matchesMovement(row, values.movement)) return false;
  return true;
}

/** A search's two sections. */
const SEARCH_SECTIONS = { match: 'Best Matches', related: 'Related Exercises' } as const;

/** "3 matches · 5 related", or "No matches · 5 related". */
export function searchCountText(matches: number, related: number): string {
  const found = matches === 0 ? 'No matches' : `${matches} ${matches === 1 ? 'match' : 'matches'}`;
  return related > 0 ? `${found} · ${related} related` : found;
}

/** How many rows each choice of each filter would show, with the others as they are. */
function countChoices(
  rows: readonly ExerciseRow[],
  values: ExerciseFilterValues,
): ExerciseFilterCounts {
  const counts: ExerciseFilterCounts = {
    muscle: {},
    equipment: {},
    grip: {},
    handle: {},
    movement: {},
  };
  function bump<K extends string>(into: Partial<Record<K, number>>, key: K | null | undefined) {
    if (key) into[key] = (into[key] ?? 0) + 1;
  }
  for (const row of rows) {
    if (passes(row, values, 'muscle')) bump(counts.muscle, row.muscleGroup);
    if (passes(row, values, 'equipment')) bump(counts.equipment, row.equipment);
    if (passes(row, values, 'grip')) bump(counts.grip, gripKindOf(row.grip));
    if (passes(row, values, 'handle')) bump(counts.handle, handleTypeOf(row.attachment));
    if (passes(row, values, 'movement')) {
      bump(counts.movement, movementCategoryOf(row.movementPattern));
    }
  }
  return counts;
}
