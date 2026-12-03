import {
  useCallback,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from './theme';
import { RiseInStack } from './RiseIn';
import { ViewportContext } from './useInView';

interface Props {
  children: ReactNode;
  /** Usually an `<AppHeader />`. AppHeader pads for the top safe area itself, so when a header is given this frame adds no top inset of its own. */
  header?: ReactNode;
  /** Default true: the body scrolls. false renders a plain View -- for a screen that manages its own scrolling (a FlatList) or has none. */
  scroll?: boolean;
  /** Default true. False holds the scrolling body still for a moment -- while a sideways swipe on the page is under way, so the page can't drift (or take the touch) mid-swipe. */
  scrollEnabled?: boolean;
  /** Default false. Wraps the body so the on-screen keyboard pushes content up instead of covering an input. */
  keyboardAvoiding?: boolean;
  /** Default true: the standard horizontal screen padding -- 0, so every widget runs edge-to-edge with no gap to the screen's own left/right edge (see DESIGN.md's Feed section). Set false for content that also wants to skip the vertical/other defaults this applies, such as a full-bleed list managing its own layout. */
  padded?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
  refreshControl?: ReactElement<RefreshControlProps>;
  testID?: string;
  /** testID for the scrolling body itself (when scroll is true), for tests/automation that address the scroll view. */
  scrollTestID?: string;
  /**
   * Default true: the page's widgets roll out when it opens (RiseInStack --
   * each direct child in turn). False for a page that rolls out its own
   * (Feed, Progress) or whose content is one custom block filling the screen
   * (the Exercise Library).
   */
  rollout?: boolean;
  /**
   * The body's scroll position, followed on the native thread -- for what moves with the scroll
   * (a collapsing title, AppHeader's `scrollY`; a pull-to-refresh of its own).
   */
  scrollY?: Animated.Value;
  /** With `scrollY`: handlers that also need the scroll in JS (useLightsRefreshHaptics). */
  scrollHandlers?: {
    onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    onScrollBeginDrag?: () => void;
    onScrollEndDrag?: () => void;
  };
  /** With `scrollY`: drawn in the room a pull opens above the content (LightsRefreshIndicator). */
  pullIndicator?: ReactNode;
  /** Opt-in: the page's own scroll, for a page that scrolls itself (a comment just posted). */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  /** Opt-in: something over the page, fixed to it as it scrolls (an UndoToast at its foot). */
  overlay?: ReactNode;
}

// The one screen frame. Every screen that isn't a special case (Dashboard's
// photo-backed stack, the camera scanner) should compose from this instead of
// hand-rolling its own safe-area/scroll/keyboard handling -- that duplication
// is why headers and top padding drift between screens today.
//
// What it deliberately does NOT do:
//   - Paint a background. The root is transparent so AppBackgroundLayer
//     (mounted once behind the navigator) shows through; a screen never sets
//     its own background colour.
//   - Reserve space for the bottom navigation. BottomNavBar is an in-flow
//     sibling of the navigator (see App.tsx), so the navigator's content area
//     already ends above it.
export function Screen({
  children,
  header,
  scroll = true,
  scrollEnabled = true,
  keyboardAvoiding = false,
  padded = true,
  contentContainerStyle,
  refreshControl,
  testID,
  scrollTestID,
  rollout = true,
  scrollY,
  scrollHandlers,
  pullIndicator,
  scrollRef,
  overlay,
}: Props) {
  const insets = useSafeAreaInsets();
  // The page's scroll, given or its own: what its content shows through (ViewportContext), so
  // something on the page can tell whether it's been scrolled into view (useInView).
  const ownScrollRef = useRef<ScrollViewInstance>(null);
  const pageScrollRef = scrollRef ?? ownScrollRef;
  const measureViewport = useCallback(
    (done: (x: number, y: number, width: number, height: number) => void) => {
      const page = pageScrollRef.current;
      if (page && typeof page.measureInWindow === 'function') page.measureInWindow(done);
      else done(0, 0, 0, 0);
    },
    [pageScrollRef],
  );
  const content = rollout ? <RiseInStack>{children}</RiseInStack> : children;
  const topInset = header ? 0 : insets.top + spacing.lg;
  const horizontal = padded ? styles.padded : null;
  const onScrollListener = scrollHandlers?.onScroll;
  // Made once, not on every render: a native-driven event re-attached each time would stutter.
  const onScroll = useMemo(
    () =>
      scrollY
        ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
            useNativeDriver: true,
            listener: onScrollListener,
          })
        : undefined,
    [scrollY, onScrollListener],
  );
  const scrollProps = {
    testID: scrollTestID,
    style: styles.flex,
    contentContainerStyle: [horizontal, styles.scrollContent, contentContainerStyle],
    keyboardShouldPersistTaps: 'handled' as const,
    scrollEnabled,
    showsVerticalScrollIndicator: false,
    refreshControl,
  };

  const body = !scroll ? null : scrollY ? (
    <Animated.ScrollView
      ref={pageScrollRef}
      keyboardDismissMode="on-drag"
      {...scrollProps}
      onScroll={onScroll}
      scrollEventThrottle={16}
      onScrollBeginDrag={scrollHandlers?.onScrollBeginDrag}
      onScrollEndDrag={scrollHandlers?.onScrollEndDrag}
    >
      {pullIndicator}
      {content}
    </Animated.ScrollView>
  ) : (
    <ScrollView ref={pageScrollRef} keyboardDismissMode="on-drag" {...scrollProps}>
      {content}
    </ScrollView>
  );
  const framedBody = scroll ? (
    body
  ) : (
    <View style={[styles.flex, horizontal, contentContainerStyle]}>{content}</View>
  );

  const framed = keyboardAvoiding ? (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {framedBody}
    </KeyboardAvoidingView>
  ) : (
    framedBody
  );

  return (
    <View testID={testID} style={[styles.root, { paddingTop: topInset }]}>
      {header}
      {scroll ? (
        <ViewportContext.Provider value={measureViewport}>{framed}</ViewportContext.Provider>
      ) : (
        framed
      )}
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    // Transparent on purpose -- see the component comment.
    backgroundColor: 'transparent',
  },
  flex: {
    flex: 1,
  },
  padded: {
    paddingHorizontal: 0,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
});
