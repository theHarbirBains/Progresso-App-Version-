// react-native-safe-area-context has no real native module in the Jest
// environment; its own package ships this mock for exactly this purpose
// (see its README). Applied globally here since ScreenContainer -- and so
// every screen that uses it -- depends on useSafeAreaInsets().
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

// Same situation as safe-area-context: no real native module in Jest.
// Applied globally since BackgroundThemeContext (and so anything that
// renders AppearanceCategory/AccountSettingsScreen, or App.tsx itself)
// depends on it now, not just lib/supabase.ts's storage adapter.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// expo-font's native loader (ExpoFontLoader) has no jest-expo auto-mock.
// @expo/vector-icons imports expo-font internally, so this now affects any
// screen that renders an icon, not just App.tsx's own useFonts() call --
// applied globally rather than repeated per test file. Fonts always report
// as "loaded" in tests; nothing here exercises real font loading.
// expo-haptics (design/haptics.ts): the phone's haptics. Each call resolves, and a test reads which
// kind of moment was played from these.
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-font', () => ({
  useFonts: () => [true],
  loadAsync: jest.fn().mockResolvedValue(undefined),
  isLoaded: () => true,
}));

// Expo's SDK 57 "winter" runtime installs global.fetch as a lazy getter
// that, on first access, requires a real native module (ExpoFetchModule)
// with no jest-expo auto-mock -- so merely *reading* global.fetch (e.g.
// api.test.ts capturing it to restore later) crashes. Assigning a plain
// function here -- never reading the getter first -- replaces it with an
// ordinary property so nothing ever tries to reach the native module.
// Nothing in this suite relies on a real network fetch; every test that
// cares mocks global.fetch itself.
global.fetch = jest.fn();

// expo-image-picker has no jest-expo auto-mock either (its native module
// resolution crashes jest-expo's own mock lookup, not just "no native
// implementation"). Only the functions/enum ProfileScreen's Choose Photo
// flow and ExerciseFormScreen's Add Machine Photo flow use are exported
// here; permission defaults to granted and the picker defaults to
// "cancelled" so any test that doesn't care about a photo-picker flow is
// unaffected -- tests that do exercise it override these mocks' resolved
// values themselves.
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({ canceled: true, assets: null }),
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  launchCameraAsync: jest.fn().mockResolvedValue({ canceled: true, assets: null }),
  MediaTypeOptions: { Images: 'Images' },
  VideoExportPreset: { H264_1280x720: 6 },
}));

// expo-video plays a profile montage's videos. Its players and views are native: a test gets a
// player whose methods are jest.fn()s (play, pause, release, addListener) and a plain view in
// VideoView's place. Like the real one, a released player throws when it's played or paused
// (iPhone: "Unable to find the native shared object"), so a test catches a player used after
// it's let go.
// The share card's Save to Photos (ShareWorkoutScreen): the native module isn't there in Jest.
jest.mock('expo-media-library/legacy', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  saveToLibraryAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-video', () => {
  const { View } = require('react-native');
  return {
    createVideoPlayer: jest.fn((source) => ({
      source,
      muted: false,
      loop: false,
      audioMixingMode: 'auto',
      duration: 0,
      timeUpdateEventInterval: 0,
      released: false,
      play: jest.fn(function play() {
        if (this.released) throw new Error('Unable to find the native shared object (released)');
      }),
      pause: jest.fn(function pause() {
        if (this.released) throw new Error('Unable to find the native shared object (released)');
      }),
      release: jest.fn(function release() {
        this.released = true;
      }),
      // Its events (timeUpdate, playToEnd): a test fires one through `listeners`.
      listeners: {},
      addListener: jest.fn(function addListener(event, listener) {
        this.listeners[event] = listener;
        return { remove: jest.fn() };
      }),
    })),
    VideoView: (props) => require('react').createElement(View, { ...props, testID: 'video-view' }),
  };
});

// expo-linking has no jest-expo auto-mock either. AuthProvider.tsx uses it
// for the password-reset deep-link flow; GlassBackground's
// useBackgroundTheme() fallback (see BackgroundThemeContext.tsx) now pulls
// AuthProvider in transitively for *any* component that renders a glass
// surface (AppCard, BottomNavBar, SegmentedControl, ...), so this needs to
// be a global mock rather than something only auth-specific tests declare.
jest.mock('expo-linking', () => ({
  getInitialURL: jest.fn().mockResolvedValue(null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  createURL: jest.fn((path) => `progresso://${path}`),
}));

// expo-blur/expo-linear-gradient (the new global glass-surface system) have
// no jest-expo auto-mock either -- both are pure native view wrappers, so a
// plain passthrough View (rendering `children`) is a faithful enough stand-in
// for every test that doesn't specifically assert on the blur/gradient
// itself.
jest.mock('expo-blur', () => {
  const { View } = require('react-native');
  return { BlurView: View };
});
jest.mock('expo-linear-gradient', () => {
  const { View } = require('react-native');
  return { LinearGradient: View };
});

// expo-camera has no jest-expo auto-mock either. Used by
// BarcodeScannerScreen.tsx's Scan Barcode flow, now imported transitively
// by App.tsx (and so by App.test.tsx too) -- a plain passthrough View plus
// an always-granted permission is a faithful enough stand-in for every test
// that doesn't specifically exercise scanning itself. Tests that do
// (BarcodeScannerScreen.test.tsx) declare their own more detailed local
// mock of this same module, which jest uses instead for that file.
jest.mock('expo-camera', () => {
  const { View } = require('react-native');
  return {
    CameraView: View,
    useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  };
});

// expo-secure-store/expo-crypto have no jest-expo auto-mock either, and
// lib/supabase.ts (via SecureSessionStorage) now imports both transitively
// for basically every screen. An in-memory Map stands in for the Keychain/
// Keystore; secureSessionStorage.test.ts exercises the real encrypt/decrypt
// round trip against these mocks directly, so nothing here needs to fake
// actual randomness/entropy -- deterministic bytes are fine for every other
// test, which never inspects them.
jest.mock('expo-secure-store', () => {
  const store = new Map();
  return {
    getItemAsync: jest.fn((key) => Promise.resolve(store.get(key) ?? null)),
    setItemAsync: jest.fn((key, value) => {
      store.set(key, value);
      return Promise.resolve();
    }),
    deleteItemAsync: jest.fn((key) => {
      store.delete(key);
      return Promise.resolve();
    }),
  };
});

// expo-constants has no jest-expo auto-mock either (its native module
// resolution crashes jest-expo's own mock lookup the same way expo-image-
// picker/expo-camera do). pushNotifications.ts is the one place that reads
// it (for the EAS project id passed to getExpoPushTokenAsync), now imported
// transitively by AccountSettingsScreen.tsx.
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: 'test-project-id' } } } },
  ExecutionEnvironment: { Bare: 'bare', Standalone: 'standalone', StoreClient: 'storeClient' },
}));

// expo-notifications has no jest-expo auto-mock either. Only the
// permission/token functions pushNotifications.ts actually calls are
// exported here; permission defaults to granted and the token is a fixed
// test value, matching expo-image-picker's own mock's "default to the
// happy path, let a test that cares override it" convention.
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  getExpoPushTokenAsync: jest.fn().mockResolvedValue({ data: 'ExponentPushToken[test]' }),
  // The reminders (notifications/reminderScheduler.ts) and a tapped one's link (linking.ts).
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('id'),
  getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  getLastNotificationResponse: jest.fn(() => null),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  // Push notifications (notifications/PushSync.tsx): a refreshed token, and the icon's badge.
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  setBadgeCountAsync: jest.fn().mockResolvedValue(true),
}));

// expo-status-bar draws nothing in a test, and loading the real one pulls in
// all of expo -- whose native modules jest-expo looks up by walking a
// stack-trace path up to its package.json. Under a folder name like
// "Progresso (APP VERSION)" the source-mapped path comes out malformed
// ("...(APP VERSION)../../../../node_modules/..."), the walk finds no
// package.json, and the lookup throws. App only uses the component.
jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('expo-crypto', () => {
  let callCount = 0;
  let uuidCount = 0;
  return {
    // A distinct, well-formed v4 UUID per call (lib/idempotency.ts's keys).
    randomUUID: jest.fn(() => {
      uuidCount += 1;
      return `00000000-0000-4000-8000-${String(uuidCount).padStart(12, '0')}`;
    }),
    // Varies per call (not just per byte index) so two keys generated in
    // the same test are never accidentally identical -- deterministic
    // randomness would otherwise make a real bug (e.g. reusing one key for
    // every value) invisible to a test asserting keys differ.
    getRandomBytesAsync: jest.fn((byteCount) => {
      callCount += 1;
      const bytes = new Uint8Array(byteCount);
      for (let i = 0; i < byteCount; i += 1) bytes[i] = (i + callCount) % 256;
      return Promise.resolve(bytes);
    }),
  };
});

// expo-image-manipulator is a native module. Suites that reach the upload helpers load it,
// and the test environment has no native side, so it is mocked here once for every suite.
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(async (uri) => ({ uri })),
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
}));

// expo-image has no jest-expo auto-mock either. react-native's own Image accepts the same
// source/style/onError/testID props Avatar/FoodImage/PhotoLightbox actually use --
// contentFit/cachePolicy are simply extra props it ignores -- so it's a faithful stand-in
// for every test that doesn't specifically assert on expo-image's own caching behavior.
jest.mock('expo-image', () => {
  const { Image } = require('react-native');
  return { Image };
});

// React Native's Image.getSize asks the native image loader for a promise; jest-expo's stand-in
// for that loader answers an old-style callback instead, which throws. Every photo here measures
// 320x240, answered the way React Native answers (a promise, or the callback when one is given).
{
  const { Image } = require('react-native');
  Image.getSize = jest.fn((uri, success) => {
    if (typeof success === 'function') {
      process.nextTick(() => success(320, 240));
      return undefined;
    }
    return Promise.resolve({ width: 320, height: 240 });
  });
}

// expo-widgets (the home-screen widgets and the Lock Screen workout card) talks to an iOS widget
// extension that doesn't exist in Jest. createWidget/createLiveActivity hand back stand-ins whose
// methods are jest.fn()s, and keep the layout they were given -- already a string, since the
// widget Babel transform runs in Jest too -- so widgetLayouts.test.ts can run each layout the way
// the widget itself does. A started card's own end() is a jest.fn() too.
//
// On a phone, a widget's props are kept in iOS's UserDefaults, which can't hold a null (or
// undefined, or a non-finite number): writing one crashes the whole app, which is what builds 28
// and 29 did at launch. So the stand-ins check what they're handed the way the phone would, and
// note anything it couldn't store; jest.setup.after-env.js fails the test that did it. A timeline
// entry's date must be a Date, as the real updateTimeline calls getTime() on it.
global.__widgetStorageViolations = [];
function mockCheckWidgetStorable(value, path) {
  if (value === null || value === undefined) {
    global.__widgetStorageViolations.push(`${path} is ${value}`);
  } else if (typeof value === 'number' && !Number.isFinite(value)) {
    global.__widgetStorageViolations.push(`${path} is ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => mockCheckWidgetStorable(item, `${path}[${index}]`));
  } else if (typeof value === 'object') {
    for (const [key, item] of Object.entries(value))
      mockCheckWidgetStorable(item, `${path}.${key}`);
  }
}
jest.mock('expo-widgets', () => ({
  createWidget: jest.fn((name, layout) => ({
    name,
    layout,
    updateTimeline: jest.fn((entries) => {
      entries.forEach((entry, index) => {
        if (!(entry.date instanceof Date)) {
          global.__widgetStorageViolations.push(`${name} timeline[${index}].date is not a Date`);
        }
        mockCheckWidgetStorable(entry.props, `${name} timeline[${index}].props`);
      });
    }),
    updateSnapshot: jest.fn((props) => mockCheckWidgetStorable(props, `${name} snapshot`)),
    reload: jest.fn(),
    getTimeline: jest.fn().mockResolvedValue([]),
  })),
  createLiveActivity: jest.fn((name, layout) => ({
    name,
    layout,
    start: jest.fn(() => ({
      getId: () => 'activity',
      update: jest.fn().mockResolvedValue(undefined),
      end: jest.fn().mockResolvedValue(undefined),
    })),
    getInstances: jest.fn(() => []),
  })),
}));

// expo-file-system and expo-asset are native: by default a test has no files and no App Group,
// and a suite that keeps files (the share card's photo) fakes its own.
jest.mock('expo-file-system', () => ({
  Paths: { appleSharedContainers: {} },
  Directory: jest.fn(),
  File: jest.fn(),
}));
jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn() } }));

// The gym a workout was done at is read from Supabase (gyms/workoutGyms.ts); a screen's test that
// cares says what's there -- by default no workout has one and none were used lately.
// A RollingNumber rolls each digit through a column of digits, all of which a test reading the
// figure would see; screens' tests read the figure as it settles. design/RollingNumber.test.tsx
// checks the roll itself.
jest.mock('./src/design/RollingNumber', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    ROLL_MS: 650,
    RollingNumber: ({ value, style, testID, adjustsFontSizeToFit, minimumFontScale }) =>
      React.createElement(
        Text,
        { testID, style, numberOfLines: 1, adjustsFontSizeToFit, minimumFontScale },
        value,
      ),
  };
});

jest.mock('./src/gyms/workoutGyms', () => ({
  fetchWorkoutGym: jest.fn().mockResolvedValue(null),
  fetchGymsForWorkouts: jest.fn().mockResolvedValue(new Map()),
  setWorkoutGym: jest.fn(),
  removeWorkoutGym: jest.fn().mockResolvedValue(undefined),
  fetchRecentGyms: jest.fn().mockResolvedValue([]),
}));

// The gym picker's map (react-native-maps) is native: a plain view in its place, its markers
// plain views carrying what they were given, so a test can find and press them.
jest.mock('react-native-maps', () => {
  const react = require('react');
  const { View } = require('react-native');
  const MapView = (props) => react.createElement(View, props, props.children);
  const Marker = (props) =>
    react.createElement(View, { ...props, testID: props.testID ?? 'map-marker' });
  return { __esModule: true, default: MapView, Marker };
});

// Tests stand for a real build, which has the widgets', Apple Health's and location's native
// sides (Expo Go has neither of the first two); lib/nativeModules.test.ts and the tests that cover
// going without them say so.
jest.mock('./src/lib/nativeModules', () => ({
  hasWidgetsNative: jest.fn(() => true),
  hasHealthKitNative: jest.fn(() => true),
  hasLocationNative: jest.fn(() => true),
}));

// The SwiftUI views and modifiers the widget layouts are written with only exist inside the
// widget (see above): in the app, and so in Jest, the layouts are strings and these are never
// called.
jest.mock('@expo/ui/swift-ui', () => ({}));
jest.mock('@expo/ui/swift-ui/modifiers', () => ({}));

// Apple Health (health/steps.ts) is a native module. By default it reports itself unavailable, as
// off iPhone, so Feed shows no Steps card; a test that cares makes it available.
jest.mock('@kingstinct/react-native-healthkit', () => ({
  AuthorizationRequestStatus: { unknown: 0, shouldRequest: 1, unnecessary: 2 },
  UpdateFrequency: { immediate: 1, hourly: 2, daily: 3, weekly: 4 },
  isHealthDataAvailable: jest.fn(() => false),
  // Apple Health can't be read while the phone is locked; in tests it's unlocked.
  isProtectedDataAvailable: jest.fn(() => true),
  getRequestStatusForAuthorization: jest.fn().mockResolvedValue(1),
  requestAuthorization: jest.fn().mockResolvedValue(true),
  queryStatisticsForQuantity: jest.fn().mockResolvedValue({ sources: [] }),
  queryStatisticsCollectionForQuantity: jest.fn().mockResolvedValue([]),
  queryCategorySamples: jest.fn().mockResolvedValue([]),
  // iPhone-only Health's walking steadiness (health/iphone).
  queryQuantitySamples: jest.fn().mockResolvedValue([]),
  // Apple Health sync (health/sync): HealthKit's change observers and background delivery.
  subscribeToChanges: jest.fn(() => ({ remove: jest.fn() })),
  configureBackgroundTypes: jest.fn().mockResolvedValue(true),
  clearBackgroundTypes: jest.fn().mockResolvedValue(true),
}));

// The phone's contacts (Find People > Suggested): none, and not asked about yet, unless a test
// says otherwise. As in the real package since SDK 58, the old functions imported from
// 'expo-contacts' only throw -- so a test fails on one, not just the phone (builds up to 43
// shipped getContactsAsync, and finding friends from contacts never worked).
jest.mock('expo-contacts', () => {
  const removed = (name) =>
    jest.fn(async () => {
      throw new Error(`expo-contacts' ${name} only throws since SDK 58 -- use the Contact class`);
    });
  return {
    getPermissionsAsync: jest
      .fn()
      .mockResolvedValue({ status: 'undetermined', accessPrivileges: 'none' }),
    requestPermissionsAsync: jest
      .fn()
      .mockResolvedValue({ status: 'granted', accessPrivileges: 'all' }),
    Contact: { getAllDetails: jest.fn().mockResolvedValue([]) },
    ContactField: { EMAILS: 'emails', PHONES: 'phones' },
    getContactsAsync: removed('getContactsAsync'),
    getPagedContactsAsync: removed('getPagedContactsAsync'),
    presentAccessPickerAsync: removed('presentAccessPickerAsync'),
  };
});

// expo-location (onboarding's Find your country): no native module in Jest. Permission defaults to
// not granted, so nothing reads a position unless a test says so.
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
  getLastKnownPositionAsync: jest.fn().mockResolvedValue(null),
  getCurrentPositionAsync: jest.fn().mockResolvedValue(null),
  reverseGeocodeAsync: jest.fn().mockResolvedValue([]),
  Accuracy: { Lowest: 1 },
}));

// Gesture Handler and Reanimated (a live set swiped away, design/SwipeToRemove.tsx): no native
// side in Jest. Gesture Handler's own stand-ins, and Reanimated's and Worklets' mocks -- animations
// land at once, and a callback scheduled back onto JS runs a microtask later, as on a phone.
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useState } = require('react');
  // The mock makes a new shared value on every render; a real one lasts as long as its component.
  const useSharedValue = (init) => useState(() => mock.useSharedValue(init))[0];
  // And its makeMutable hands back the bare value, where a real one is a shared value.
  const makeMutable = (init) => mock.useSharedValue(init);
  return {
    ...mock,
    useSharedValue,
    makeMutable,
    default: { ...mock.default, useSharedValue, makeMutable },
  };
});
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
// Every test renders as if inside the app's GestureHandlerRootView (App.tsx), which a gesture
// otherwise insists on.
for (const root of ['src', 'lib/module']) {
  jest.mock(`react-native-gesture-handler/${root}/GestureHandlerRootViewContext`, () => ({
    __esModule: true,
    default: require('react').createContext(true),
  }));
}
