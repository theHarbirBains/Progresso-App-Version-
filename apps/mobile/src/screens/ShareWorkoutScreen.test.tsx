import { StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { useAuth } from '../auth/AuthProvider';
import { expectNoBareText } from '../testUtils/expectNoBareText';
import { ProfileProvider } from '../profile/ProfileProvider';
import { fetchShareCardData, type ShareCardData } from '../sharing/shareCardData';
import { AppThemeContext } from '../theme/appThemeContext';
import { themeById } from '../theme/appThemes';
import { ShareWorkoutScreen } from './ShareWorkoutScreen';
import { fetchMyProfile } from '../profile/profileQueries';
import { fetchOwnMontage } from '../profile/montage/montageQueries';
import { framedRect } from '../profile/montage/montageFrame';
import { STORY_CANVAS } from '../sharing/ShareCard';

jest.mock('../profile/profileQueries', () => ({
  fetchMyProfile: jest.fn(),
}));

jest.mock('../auth/AuthProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../sharing/shareCardData', () => ({
  fetchShareCardData: jest.fn(),
}));

jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

jest.mock('expo-media-library/legacy', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  saveToLibraryAsync: jest.fn(),
}));

// Your own montage, as the photo chooser reads it.
jest.mock('../profile/montage/montageQueries', () => ({
  fetchOwnMontage: jest.fn(),
}));

// A photo picked from the phone is scaled down (native) and kept in the app's files: these stand
// in for both -- which files exist, and what's deleted.
jest.mock('../lib/imageResize', () => ({
  resizeForUpload: jest.fn(async (uri: string) => uri),
}));
const mockFiles = new Set<string>();
jest.mock('expo-file-system', () => {
  const join = (parts: unknown[]) =>
    parts
      .map((part) => (typeof part === 'string' ? part : (part as { uri: string }).uri))
      .join('/');
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    create() {}
  }
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    copy(to: File) {
      mockFiles.add(to.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  }
  return { Directory, File, Paths: { document: 'file:///docs' } };
});

const mockUseAuth = useAuth as jest.Mock;
const mockFetchMyProfile = fetchMyProfile as jest.Mock;
const mockFetchShareCardData = fetchShareCardData as jest.Mock;
const mockCaptureRef = captureRef as jest.Mock;
const mockIsAvailableAsync = Sharing.isAvailableAsync as jest.Mock;
const mockShareAsync = Sharing.shareAsync as jest.Mock;
const mockGetPermissions = MediaLibrary.getPermissionsAsync as jest.Mock;
const mockRequestPermissions = MediaLibrary.requestPermissionsAsync as jest.Mock;
const mockSaveToLibrary = MediaLibrary.saveToLibraryAsync as jest.Mock;

const mockGoBack = jest.fn();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const navigation: any = { goBack: mockGoBack };
const route = { params: { workoutId: 'w1' } } as never;
const justFinished = { params: { workoutId: 'w1', justFinished: true } } as never;

function topSet(name: string, overrides: Partial<ShareCardData['topSets'][number]> = {}) {
  return {
    exerciseName: name,
    displayName: name,
    label: 'Top Set',
    photoUrl: null,
    measurementType: 'weight_reps' as const,
    weightKg: 50,
    reps: 10,
    durationSeconds: null,
    pr: false,
    ...overrides,
  };
}

const cardData: ShareCardData = {
  workoutName: 'Push Day',
  title: 'Push Day',
  performedAt: '2026-01-01T10:00:00Z',
  musclesTrained: 'Chest, Shoulders',
  durationMinutes: 82,
  cardio: [],
  cardioSeconds: 0,
  exerciseCount: 2,
  totalSets: 9,
  totalReps: 72,
  totalVolumeKg: 2293,
  recordCount: 1,
  topSets: [
    topSet('Bench Press', { weightKg: 110, reps: 8, pr: true }),
    topSet('Lat Pulldown — Wide-Grip Straight Bar', {
      displayName: 'Lat Pulldown',
      weightKg: 60,
      reps: 10,
    }),
  ],
};

const treadmill = {
  activity: 'treadmill' as const,
  icon: 'trending-up' as const,
  name: 'Treadmill',
  figures: '15 min · 3 km · Speed 6.5 · Incline 5',
  durationSeconds: 900,
};

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 500));
}

function renderShare(options: { routeValue?: never } = {}) {
  return render(
    <ProfileProvider>
      <AppThemeContext.Provider
        value={{
          theme: themeById('forest'),
          accent: { accent: '#9DBF7A', onAccent: '#1A1206' } as never,
          chosenId: 'forest',
          followSeasons: false,
          loaded: true,
          choose: () => undefined,
          setFollowSeasons: () => undefined,
        }}
      >
        <ShareWorkoutScreen navigation={navigation} route={options.routeValue ?? route} />
      </AppThemeContext.Provider>
    </ProfileProvider>,
  );
}

beforeEach(() => {
  mockUseAuth.mockReturnValue({
    user: { id: 'user-1' },
    session: { access_token: 'token-123' },
  });
  mockFetchMyProfile.mockReset().mockResolvedValue({
    id: 'user-1',
    email: 'a@example.com',
    role: 'user',
    displayName: null,
    username: null,
    weightUnit: 'kg',
  });
  mockFetchShareCardData.mockReset().mockResolvedValue(cardData);
  mockCaptureRef.mockReset().mockResolvedValue('file:///tmp/share.png');
  mockIsAvailableAsync.mockReset().mockResolvedValue(true);
  mockShareAsync.mockReset().mockResolvedValue(undefined);
  mockGetPermissions.mockReset().mockResolvedValue({ granted: true, canAskAgain: true });
  mockRequestPermissions.mockReset().mockResolvedValue({ granted: true, canAskAgain: true });
  mockSaveToLibrary.mockReset().mockResolvedValue(undefined);
  mockGoBack.mockClear();
});

beforeEach(async () => {
  await AsyncStorage.clear();
});

/** The theme photo -- or the person's -- drawn under every template, so the cards can be captured. */
function drawBackdrops(event: 'load' | 'error' = 'load') {
  act(() => {
    for (const backdrop of screen.getAllByTestId('share-story-backdrop')) {
      fireEvent(backdrop, event);
    }
  });
}

/** The room above the controls, measured: 390 wide, 600 tall -> each preview 322 wide. */
const PITCH = 322 + 12;
function measureStage() {
  act(() => {
    fireEvent(screen.getByTestId('share-card-stage'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } },
    });
  });
}

/** Swipes the templates to the n-th (0-based). */
function swipeTo(n: number) {
  act(() => {
    fireEvent(screen.getByTestId('share-templates'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: n * PITCH, y: 0 } },
    });
  });
}

const stored = async (key: string) => JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');

describe('ShareWorkoutScreen -- the templates', () => {
  it('shows a loading placeholder while fetching', async () => {
    renderShare();
    expect(screen.getByTestId('share-workout-loading')).toBeTruthy();
    await screen.findByTestId('share-story-spotlight', {}, { timeout: 5000 });
    await settle();
  });

  it('offers Top Sets at the front, then his four templates, a dot each, the one in view filled', async () => {
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    for (const id of ['top-sets', 'spotlight', 'band', 'stack', 'footer']) {
      expect(screen.getByTestId(`share-template-${id}`)).toBeTruthy();
    }
    expect(screen.getByTestId('share-template-top-sets').props.accessibilityLabel).toBe(
      'Top Sets template, 1 of 5',
    );
    expect(screen.getByTestId('share-template-top-sets').props.accessibilityState).toEqual({
      selected: true,
    });
    const dot = (i: number) =>
      StyleSheet.flatten(
        screen.getByTestId(`share-template-dot-${i}`, { includeHiddenElements: true }).props.style,
      );
    expect(dot(0)).toMatchObject({ width: 6, backgroundColor: '#F5F0E8' });
    expect(dot(1).width).toBe(6);
    expect(dot(1).backgroundColor).not.toBe('#F5F0E8');
    await settle();
  });

  it('lays each story out at its one size and scales only the previews, the next ones peeking in', async () => {
    renderShare();
    const story = StyleSheet.flatten(
      (await screen.findByTestId('share-story-spotlight')).props.style,
    );
    expect(story).toMatchObject({ width: 360, height: 640 });
    measureStage();
    // Width-bound: 390 less 34 either side.
    const preview = StyleSheet.flatten(screen.getByTestId('share-template-band').props.style);
    expect(preview.width).toBe(322);
    expect(preview.height).toBeCloseTo((322 * 640) / 360);
    await settle();
  });

  it("puts one figure in Spotlight: the weight lifted, in the person's unit", async () => {
    renderShare();
    expect(await screen.findByTestId('share-story-headline')).toHaveTextContent('2,293');
    expect(screen.getByTestId('share-story-spotlight')).toHaveTextContent(
      /2,293kilograms lifted.*PROGRESSO/,
    );
    await settle();
  });

  it("gives Band, Stack and Footer their references' figures, in their order", async () => {
    renderShare();
    await screen.findByTestId('share-story-band');
    expect(screen.getByTestId('share-story-band')).toHaveTextContent(
      'PROGRESSOWeight Lifted2,293 kgReps Logged72 repsSets Logged9 sets',
    );
    expect(screen.getByTestId('share-story-stack')).toHaveTextContent(
      'Weight Lifted2,293 kgReps Logged72 repsSets Logged9 setsWorkout Time1h 22mPROGRESSO',
    );
    expect(screen.getByTestId('share-story-footer')).toHaveTextContent(
      'PROGRESSOWeight Lifted2,293 kgWorkout Time1h 22mReps Logged72 repsSets Logged9 sets',
    );
    await settle();
  });

  it('lists every top set in Top Sets by its everyday name, PR only where it beats every earlier one', async () => {
    renderShare();
    await screen.findByTestId('share-story-top-sets');
    expect(screen.getByTestId('share-story-title')).toHaveTextContent('Push Day');
    expect(screen.getByTestId('share-top-set-0')).toHaveTextContent('Bench PressPR110 kg × 8');
    expect(screen.getByTestId('share-top-set-0-pr')).toBeTruthy();
    expect(screen.getByTestId('share-top-set-1')).toHaveTextContent('Lat Pulldown60 kg × 10');
    expect(screen.queryByTestId('share-top-set-1-pr')).toBeNull();
    expect(screen.getByTestId('share-story-top-sets')).not.toHaveTextContent(/Wide-Grip/);
    // VoiceOver hears the card whole, the PR said in words.
    expect(screen.getByTestId('share-story-top-sets').props.accessibilityLabel).toBe(
      'Push Day. Bench Press, 110 kg × 8, personal record. Lat Pulldown, 60 kg × 10',
    );
    await settle();
  });

  it("says how many more when Top Sets can't hold them all, and lists cardio by its time", async () => {
    mockFetchShareCardData.mockResolvedValue({
      ...cardData,
      cardio: [treadmill],
      cardioSeconds: 900,
    });
    const view = renderShare();
    expect(await screen.findByTestId('share-cardio-0')).toHaveTextContent('Treadmill15 min');
    view.unmount();

    const twelve = Array.from({ length: 12 }, (_, i) => topSet(`Lift ${i + 1}`));
    mockFetchShareCardData.mockResolvedValue({ ...cardData, topSets: twelve });
    renderShare();
    expect(await screen.findByTestId('share-top-sets-more')).toHaveTextContent('+3 more');
    expect(screen.queryByTestId('share-top-set-9')).toBeNull();
    await settle();
  });

  it('never renders email, user id, or nutrition information', async () => {
    renderShare();
    await screen.findByTestId('share-story-top-sets');
    for (const id of ['spotlight', 'band', 'stack', 'footer', 'top-sets']) {
      const story = screen.getByTestId(`share-story-${id}`);
      expect(story).not.toHaveTextContent('a@example.com');
      expect(story).not.toHaveTextContent('user-1');
      expect(story).not.toHaveTextContent(/protein|calorie/i);
    }
    await settle();
  });

  it('shows an error state with retry when loading fails', async () => {
    mockFetchShareCardData.mockRejectedValue(new Error('Only completed workouts can be shared'));
    renderShare();
    expect(await screen.findByTestId('share-workout-load-error')).toHaveTextContent(
      'Only completed workouts can be shared',
    );
    mockFetchShareCardData.mockResolvedValue(cardData);
    fireEvent.press(screen.getByTestId('share-workout-retry'));
    expect(await screen.findByTestId('share-story-spotlight')).toBeTruthy();
    await settle();
  });

  it('closes when Close is pressed, named for assistive tech', async () => {
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    expect(screen.getByTestId('share-workout-close').props.accessibilityLabel).toBe('Close');
    fireEvent.press(screen.getByTestId('share-workout-close'));
    expect(mockGoBack).toHaveBeenCalled();
    await settle();
  });

  it('renders no bare text outside <Text>', async () => {
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    expectNoBareText();
    await settle();
  });
});

describe('ShareWorkoutScreen -- what the card sits on', () => {
  const AVATAR = 'https://cdn.example.com/avatars/user-1/1.jpg';
  const mockFetchOwnMontage = fetchOwnMontage as jest.Mock;
  const withAvatar = () =>
    mockFetchMyProfile.mockResolvedValue({
      id: 'user-1',
      email: 'a@example.com',
      role: 'user',
      displayName: null,
      username: null,
      weightUnit: 'kg',
      avatarUrl: AVATAR,
    });

  beforeEach(() => {
    mockFiles.clear();
    mockFetchOwnMontage.mockReset().mockResolvedValue([]);
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValue({
      granted: true,
    } as never);
  });

  it("sits on the theme's own photo by default, and shares only once it's drawn", async () => {
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    const backdrops = screen.getAllByTestId('share-story-backdrop');
    expect(backdrops).toHaveLength(5);
    expect(backdrops[0]!.props.source).toBe(themeById('forest').photo);
    expect(screen.getByTestId('share-background-theme').props.accessibilityState).toMatchObject({
      selected: true,
    });
    // The six backgrounds under it, the theme's own photo (Forest) chosen.
    for (const id of ['golden-hour', 'forest', 'alpine', 'coast', 'midnight', 'accent']) {
      expect(screen.getByTestId(`share-background-backdrops-${id}`)).toBeTruthy();
    }
    expect(
      screen.getByTestId('share-background-backdrops-forest').props.accessibilityState,
    ).toMatchObject({ selected: true });

    fireEvent.press(screen.getByTestId('share-workout-share'));
    expect(mockCaptureRef).not.toHaveBeenCalled();

    drawBackdrops();
    await act(async () => {
      fireEvent.press(screen.getByTestId('share-workout-share'));
    });
    expect(mockCaptureRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ width: 1080, height: 1920, format: 'png' }),
    );
  });

  it('sits on another of the six backgrounds when chosen -- a design drawn with the card -- and remembers it', async () => {
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    fireEvent.press(screen.getByTestId('share-background-backdrops-alpine'));
    expect(screen.getAllByTestId('share-story-backdrop')[0]!.props.source).toBe(
      themeById('alpine').photo,
    );

    // A plain design: nothing to load, so it shares at once.
    fireEvent.press(screen.getByTestId('share-background-backdrops-midnight'));
    expect(screen.queryAllByTestId('share-story-backdrop')).toHaveLength(0);
    expect(screen.getAllByTestId('share-story-design')).toHaveLength(5);
    expect(
      screen.getByTestId('share-background-backdrops-midnight').props.accessibilityState,
    ).toMatchObject({ selected: true });
    await act(async () => {
      fireEvent.press(screen.getByTestId('share-workout-share'));
    });
    expect(mockCaptureRef).toHaveBeenCalled();
    await waitFor(async () =>
      expect(await stored('@progresso/shareLook/user-1')).toEqual({
        template: 'top-sets',
        background: 'theme',
        backdrop: 'midnight',
      }),
    );
  });

  it('is see-through when chosen: no photo under it, checks only in the preview -- and remembered', async () => {
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    fireEvent.press(screen.getByTestId('share-background-clear'));

    expect(screen.queryByTestId('share-story-backdrop')).toBeNull();
    expect(
      StyleSheet.flatten(screen.getByTestId('share-story-spotlight').props.style).backgroundColor,
    ).toBe('transparent');
    // Nothing to wait for.
    await act(async () => {
      fireEvent.press(screen.getByTestId('share-workout-share'));
    });
    expect(mockCaptureRef).toHaveBeenCalled();
    await waitFor(async () =>
      expect(await stored('@progresso/shareLook/user-1')).toEqual({
        template: 'top-sets',
        background: 'clear',
        backdrop: null,
      }),
    );
  });

  it('swipes to a template, shares that one and remembers it for next time', async () => {
    const view = renderShare();
    await screen.findByTestId('share-story-spotlight');
    measureStage();
    swipeTo(4);

    expect(
      StyleSheet.flatten(
        screen.getByTestId('share-template-dot-4', { includeHiddenElements: true }).props.style,
      ).backgroundColor,
    ).toBe('#F5F0E8');
    expect(screen.getByTestId('share-template-footer').props.accessibilityState).toEqual({
      selected: true,
    });
    await waitFor(async () =>
      expect(await stored('@progresso/shareLook/user-1')).toEqual({
        template: 'footer',
        background: 'theme',
        backdrop: null,
      }),
    );
    view.unmount();

    // The next card opens on it.
    renderShare();
    await screen.findByTestId('share-story-footer');
    await waitFor(() =>
      expect(screen.getByTestId('share-template-footer').props.accessibilityState).toEqual({
        selected: true,
      }),
    );
  });

  it('asks for a photo when Your Photo has none yet, then sits the card on it', async () => {
    withAvatar();
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    fireEvent.press(screen.getByTestId('share-background-photo'));

    fireEvent.press(await screen.findByTestId('share-background-choice-avatar'));
    expect(screen.getAllByTestId('share-story-backdrop')[0]!.props.source).toEqual({
      uri: AVATAR,
    });
    // Under the switch: the photo, and a way to change it.
    expect(screen.getByTestId('share-background-photo-row')).toHaveTextContent('Change');
    expect(screen.getByTestId('share-background-photo-row').props.accessibilityLabel).toBe(
      'Profile Picture. Change photo',
    );
    expect(await stored('@progresso/sharePhoto/user-1')).toEqual({
      choice: { kind: 'avatar' },
      frame: null,
    });
  });

  it('adjusts where the photo sits in the card, and keeps it for next time', async () => {
    withAvatar();
    await AsyncStorage.setItem(
      '@progresso/shareLook/user-1',
      JSON.stringify({ template: 'top-sets', background: 'photo' }),
    );
    await AsyncStorage.setItem(
      '@progresso/sharePhoto/user-1',
      JSON.stringify({ choice: { kind: 'avatar' } }),
    );
    renderShare();
    await screen.findByTestId('share-story-top-sets');
    // Its size is read from the photo (320x240 in tests): then it can be framed.
    await waitFor(() =>
      expect(screen.getByTestId('share-background-adjust').props.accessibilityState).toEqual({
        disabled: false,
      }),
    );
    const before = StyleSheet.flatten(
      screen.getAllByTestId('share-story-backdrop')[0]!.props.style,
    );
    fireEvent.press(screen.getByTestId('share-background-adjust'));

    // The card in view over the photo, ringed in its frame.
    const stage = await screen.findByTestId('share-photo-framer-stage');
    fireEvent(stage, 'layout', { nativeEvent: { layout: { width: 300, height: 600 } } });
    expect(await screen.findByTestId('share-photo-framer-card')).toBeTruthy();
    fireEvent(stage, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    fireEvent.press(screen.getByTestId('share-photo-framer-done'));

    await waitFor(async () =>
      expect(await stored('@progresso/sharePhoto/user-1')).toMatchObject({
        choice: { kind: 'avatar' },
        frame: { zoom: 1.25 },
      }),
    );
    // The card draws it zoomed in.
    const after = StyleSheet.flatten(screen.getAllByTestId('share-story-backdrop')[0]!.props.style);
    expect(after.width).toBeGreaterThan(before.width as number);
  });

  it('frames a montage photo as its owner framed it -- never offering its videos', async () => {
    const photo = {
      id: 'gym',
      kind: 'photo',
      url: 'https://signed.example.com/gym.jpg',
      width: 1080,
      height: 1920,
      durationSeconds: null,
      frame: { x: 0.5, y: 0.3, zoom: 1.5 },
      path: 'user-1/gym.jpg',
    };
    mockFetchOwnMontage.mockResolvedValue([
      { ...photo, id: 'clip', kind: 'video', url: 'https://signed.example.com/clip.mp4' },
      photo,
    ]);
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    fireEvent.press(screen.getByTestId('share-background-photo'));

    fireEvent.press(await screen.findByTestId('share-background-choice-montage-gym'));
    expect(screen.queryByTestId('share-background-choice-montage-clip')).toBeNull();
    const backdrop = screen.getAllByTestId('share-story-backdrop')[0]!;
    expect(backdrop.props.source).toEqual({ uri: photo.url, cacheKey: 'profile-montage-gym' });
    const rect = framedRect(STORY_CANVAS, { width: 1080, height: 1920 }, photo.frame);
    expect(StyleSheet.flatten(backdrop.props.style)).toMatchObject({
      position: 'absolute',
      ...rect,
    });
  });

  it("adds one from the phone's photos, whole, and removes it", async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///cache/ImagePicker/p.jpg', width: 900, height: 1600 }],
    } as never);
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    fireEvent.press(screen.getByTestId('share-background-photo'));
    await act(async () => {
      fireEvent.press(await screen.findByTestId('share-background-library'));
    });

    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(
      expect.not.objectContaining({ allowsEditing: true }),
    );
    const kept = screen.getAllByTestId('share-story-backdrop')[0]!.props.source.uri as string;
    expect(kept).toMatch(/^file:\/\/\/docs\/share-photo\/user-1\/\d+\.jpg$/);

    fireEvent.press(screen.getByTestId('share-background-photo-row'));
    fireEvent.press(await screen.findByTestId('share-background-remove'));
    expect(mockFiles.has(kept)).toBe(false);
    // Back on the theme's photo.
    expect(screen.getAllByTestId('share-story-backdrop')[0]!.props.source).toBe(
      themeById('forest').photo,
    );
  });

  it('says how to allow Photos when turned down, adding nothing', async () => {
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValueOnce({
      granted: false,
    } as never);
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    fireEvent.press(screen.getByTestId('share-background-photo'));
    await act(async () => {
      fireEvent.press(await screen.findByTestId('share-background-library'));
    });

    expect(screen.getByTestId('share-photo-error')).toHaveTextContent(
      'Allow Progresso to use Photos in iPhone Settings to add a photo.',
    );
  });

  it("sits on the theme's photo when yours can't be loaded, says so, and still shares", async () => {
    withAvatar();
    await AsyncStorage.setItem(
      '@progresso/sharePhoto/user-1',
      JSON.stringify({ choice: { kind: 'avatar' } }),
    );
    await AsyncStorage.setItem(
      '@progresso/shareLook/user-1',
      JSON.stringify({ template: 'spotlight', background: 'photo' }),
    );
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    await waitFor(() =>
      expect(screen.getAllByTestId('share-story-backdrop')[0]!.props.source).toEqual({
        uri: AVATAR,
      }),
    );
    drawBackdrops('error');

    expect(screen.getByTestId('share-photo-failed')).toHaveTextContent(
      "Your photo couldn't be loaded, so the card sits on its background.",
    );
    expect(screen.getAllByTestId('share-story-backdrop')[0]!.props.source).toBe(
      themeById('forest').photo,
    );
    drawBackdrops();
    await act(async () => {
      fireEvent.press(screen.getByTestId('share-workout-share'));
    });
    expect(mockCaptureRef).toHaveBeenCalled();
  });

  it('says when there are no profile photos to choose from', async () => {
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    fireEvent.press(screen.getByTestId('share-background-photo'));

    expect(await screen.findByTestId('share-background-none')).toHaveTextContent(
      'No profile picture or montage photos yet.',
    );
    expect(screen.queryByTestId('share-background-remove')).toBeNull();
  });
});

describe('ShareWorkoutScreen -- Save to Photos', () => {
  it('saves the same 1080x1920 image into Photos, asking first', async () => {
    mockGetPermissions.mockResolvedValue({ granted: false, canAskAgain: true });
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    drawBackdrops();

    fireEvent.press(screen.getByTestId('share-workout-save'));

    await waitFor(() => expect(mockSaveToLibrary).toHaveBeenCalledWith('file:///tmp/share.png'));
    expect(mockRequestPermissions).toHaveBeenCalledWith(false);
    expect(mockCaptureRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ width: 1080, height: 1920, format: 'png' }),
    );
    expect(await screen.findByText('Saved to Photos')).toBeTruthy();
    await settle();
  });

  it('says how to allow it when Photos is turned down, saving nothing', async () => {
    mockGetPermissions.mockResolvedValue({ granted: false, canAskAgain: false });
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    drawBackdrops();

    fireEvent.press(screen.getByTestId('share-workout-save'));

    expect(await screen.findByTestId('share-workout-share-error')).toHaveTextContent(
      /iPhone Settings/,
    );
    expect(mockSaveToLibrary).not.toHaveBeenCalled();
    await settle();
  });
});

describe('ShareWorkoutScreen share action', () => {
  it('captures the card in view and opens the native share sheet', async () => {
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    drawBackdrops();

    fireEvent.press(screen.getByTestId('share-workout-share'));

    await waitFor(() =>
      expect(mockShareAsync).toHaveBeenCalledWith('file:///tmp/share.png', {
        mimeType: 'image/png',
        UTI: 'public.png',
      }),
    );
    await settle();
  });

  it('shows an error and does not crash when capture fails', async () => {
    mockCaptureRef.mockRejectedValue(new Error('Capture failed'));
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    drawBackdrops();

    fireEvent.press(screen.getByTestId('share-workout-share'));

    expect(await screen.findByTestId('share-workout-share-error')).toHaveTextContent(
      'Capture failed',
    );
    expect(mockShareAsync).not.toHaveBeenCalled();
    await settle();
  });

  it('allows retrying after a share failure', async () => {
    mockCaptureRef.mockRejectedValueOnce(new Error('Capture failed'));
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    drawBackdrops();

    fireEvent.press(screen.getByTestId('share-workout-share'));
    await screen.findByTestId('share-workout-share-error');

    fireEvent.press(screen.getByTestId('share-workout-share'));
    await waitFor(() => expect(mockShareAsync).toHaveBeenCalled());
    await settle();
  });

  it('shows Share as busy while the card is being captured', async () => {
    mockCaptureRef.mockReturnValue(new Promise(() => {}));
    renderShare();
    await screen.findByTestId('share-story-spotlight');
    drawBackdrops();

    fireEvent.press(screen.getByTestId('share-workout-share'));

    await waitFor(() =>
      expect(screen.getByTestId('share-workout-share').props.accessibilityState).toEqual({
        disabled: true,
        busy: true,
      }),
    );
  });
});

describe('ShareWorkoutScreen -- cheering a new PR', () => {
  const { scheduleNotificationAsync } = jest.requireMock('expo-notifications') as {
    scheduleNotificationAsync: jest.Mock;
  };
  const { RemindersContext } = jest.requireActual(
    '../notifications/remindersContext',
  ) as typeof import('../notifications/remindersContext');
  const { defaultReminderSettings } = jest.requireActual(
    '../notifications/reminderSettings',
  ) as typeof import('../notifications/reminderSettings');

  function renderFinished(prCheers = true, routeValue: never = justFinished) {
    const settings = defaultReminderSettings();
    return render(
      <ProfileProvider>
        <RemindersContext.Provider
          value={{
            settings: { ...settings, prCheers: { on: prCheers } },
            update: jest.fn(),
            allowed: true,
            refreshAllowed: jest.fn(),
            active: true,
          }}
        >
          <ShareWorkoutScreen navigation={navigation} route={routeValue} />
        </RemindersContext.Provider>
      </ProfileProvider>,
    );
  }

  beforeEach(() => {
    scheduleNotificationAsync.mockClear();
    mockFetchMyProfile.mockResolvedValue({
      id: 'user-1',
      email: 'a@example.com',
      role: 'user',
      displayName: 'Harbir Bains',
      username: null,
      weightUnit: 'kg',
    });
  });

  it('plays the finish moment over the page as a workout is finished -- never when opened later', async () => {
    renderFinished();
    expect(screen.getByTestId('finish-moment', { includeHiddenElements: true })).toBeTruthy();
    expect(
      await screen.findByTestId('finish-moment-totals', { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  it('cheers by name as the workout is finished with a new PR', async () => {
    renderFinished();

    await waitFor(() =>
      expect(scheduleNotificationAsync).toHaveBeenCalledWith({
        content: {
          title: 'KEEP GOING, HARBIR!',
          body: 'You hit a new PR on your Push Day workout: Bench Press, 110 kg × 8.',
        },
        trigger: null,
      }),
    );
  });

  it('does not cheer a workout opened to share later, or with PR Cheers off', async () => {
    renderFinished(true, route);
    await screen.findByTestId('share-story-spotlight', {}, { timeout: 5000 });
    renderFinished(false);
    await settle();

    expect(scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});
