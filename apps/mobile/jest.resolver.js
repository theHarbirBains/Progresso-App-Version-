const path = require('path');

// Jest's resolver: React Native's (the one jest-expo's preset uses) with Reanimated's on top.
// Reanimated 4 has no native side under Jest, so its resolver swaps its native-only files for its
// web ones -- which its mock (jest.setup.js) needs to load at all.
const reactNative = require(
  require.resolve('@react-native/jest-preset/jest/resolver', {
    paths: [path.dirname(require.resolve('jest-expo/package.json'))],
  }),
);
const reanimated = require('react-native-reanimated/jest/resolver');

module.exports = (request, options) =>
  reanimated(request, {
    ...options,
    defaultResolver: (next, nextOptions) =>
      reactNative(next, { ...nextOptions, defaultResolver: options.defaultResolver }),
  });
