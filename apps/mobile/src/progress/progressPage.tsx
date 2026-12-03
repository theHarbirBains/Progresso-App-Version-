import { createContext, useContext, type ReactNode } from 'react';
import {
  Animated,
  ScrollView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { spacing } from '../design/theme';
import { progressStyles } from './progressStyles';

/**
 * Progress's page (Meet Day, Harbir's pick for section 4): its large title and tabs sit over the
 * tab showing, and the tab's own scroll folds the title into the bar while the tabs stay pinned
 * under it. Each tab scrolls in its own view, so this is what each one needs from the page.
 */
export interface ProgressPage {
  /** The tab's scroll, on the native driver: it folds the title. */
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Where the tab's scroll came to rest, so the next tab opens folded or not to match. */
  onScrollEnd: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** The room the title and tabs take at the top. */
  topInset: number;
  /** Where a tab's scroll starts: as far as the title had folded when it was chosen. */
  startY: number;
  /** Tall enough for the title to fold, however short the tab. */
  minHeight: number;
}

const ProgressPageContext = createContext<ProgressPage | null>(null);

export const ProgressPageProvider = ProgressPageContext.Provider;

/**
 * What a tab's own scroll view takes on Progress's page: the room at the top, the screen's one
 * left edge, the scroll that folds the title. Nothing outside Progress's page (a trainer's view of
 * a client), where a tab scrolls as it always has.
 */
export function useSectionScroll(contentStyle?: StyleProp<ViewStyle>) {
  const page = useContext(ProgressPageContext);
  if (!page) return { contentContainerStyle: contentStyle };
  return {
    contentContainerStyle: [
      contentStyle,
      { paddingTop: page.topInset, paddingHorizontal: spacing.lg, minHeight: page.minHeight },
    ],
    scrollIndicatorInsets: { top: page.topInset },
    contentOffset: { x: 0, y: page.startY },
    onScroll: page.onScroll,
    scrollEventThrottle: 16,
    onScrollEndDrag: page.onScrollEnd,
    onMomentumScrollEnd: page.onScrollEnd,
  };
}

/**
 * A Progress tab's scroll view: under the page's title and tabs, folding the title as it scrolls.
 * Its loading, empty and error states use it too, so they sit in the same place.
 */
export function SectionScroll({
  children,
  testID,
  contentContainerStyle,
}: {
  children: ReactNode;
  testID?: string;
  contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const page = useContext(ProgressPageContext);
  const scroll = useSectionScroll(contentContainerStyle);
  const shared = {
    testID,
    style: progressStyles.sectionFill,
    showsVerticalScrollIndicator: false,
  };
  return page ? (
    <Animated.ScrollView keyboardDismissMode="on-drag" {...shared} {...scroll}>
      {children}
    </Animated.ScrollView>
  ) : (
    <ScrollView keyboardDismissMode="on-drag" {...shared} {...scroll}>
      {children}
    </ScrollView>
  );
}
