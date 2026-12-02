import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { colors } from './theme';

// The one background behind every screen: the plain ground, with nothing over it -- no photo,
// pattern, glow or gradient, and the same in every theme (a theme is its accent; Harbir's call,
// 2026-12-02).

export function AppBackgroundLayer() {
  const { width, height } = useWindowDimensions();
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        backgroundColor: colors.background,
      }}
      pointerEvents="none"
      testID="app-background-layer"
    />
  );
}

/**
 * Every signed-in screen's backdrop: the same ground as AppBackgroundLayer, painted by the screen
 * itself. Because it is opaque and part of the screen, it moves with the screen during a push/pop,
 * so a page transition never shows the layer behind it (or waits on JS to change it). Applied
 * once, to every route, by the navigator's `screenLayout` in App.tsx.
 */
export function ScreenBackdrop({ children }: { children: ReactNode }) {
  return (
    <View testID="screen-backdrop" style={styles.backdrop}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
