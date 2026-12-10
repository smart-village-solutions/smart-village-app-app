import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import renderer from 'react-test-renderer';

jest.mock('expo-router/react-navigation', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ReactLocal = require('react');

  return {
    NavigationRouteContext: ReactLocal.createContext(undefined)
  };
});

jest.mock('../../src/AccessibilityProvider', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ReactLocal = require('react');

  return {
    AccessibilityContext: ReactLocal.createContext({ features: { readAloud: true } })
  };
});

const mockUseAudioPlayerPresence = jest.fn(() => false);

jest.mock('../../src/AudioPlayerProvider', () => ({
  useAudioPlayerPresence: () => mockUseAudioPlayerPresence()
}));

import {
  ReadAloudAvailabilityProvider,
  useReadAloudAvailability,
  useReadAloudPlayerBottomSpacing,
  useReadAloudScrollContentContainerStyle,
  useRegisterReadAloudContent
} from '../../src/ReadAloudAvailabilityProvider';

const Probe = () => {
  const bottomSpacing = useReadAloudPlayerBottomSpacing();
  useRegisterReadAloudContent('standalone-html', [{ id: 'title', text: 'Datenschutz' }], true);

  return React.createElement('read-aloud-probe', { bottomSpacing });
};

const SpacingProbe = () => {
  const { setPlayerBottomSpacing } = useReadAloudAvailability();
  const style = useReadAloudScrollContentContainerStyle({ paddingBottom: 20 });

  useEffect(() => setPlayerBottomSpacing(128), [setPlayerBottomSpacing]);

  return React.createElement('read-aloud-probe', { style });
};

describe('ReadAloudAvailabilityProvider', () => {
  afterEach(() => mockUseAudioPlayerPresence.mockReturnValue(false));

  it('stays inactive when content is rendered outside a navigation route', () => {
    let tree: renderer.ReactTestRenderer;

    expect(() => {
      renderer.act(() => {
        tree = renderer.create(
          <ReadAloudAvailabilityProvider>
            <Probe />
          </ReadAloudAvailabilityProvider>
        );
      });
    }).not.toThrow();

    expect(tree!.root.findByType('read-aloud-probe').props.bottomSpacing).toBe(0);
  });

  it('adds the active audio player spacing to existing form padding', () => {
    mockUseAudioPlayerPresence.mockReturnValue(true);
    let tree: renderer.ReactTestRenderer;

    renderer.act(() => {
      tree = renderer.create(
        <ReadAloudAvailabilityProvider>
          <SpacingProbe />
        </ReadAloudAvailabilityProvider>
      );
    });

    expect(StyleSheet.flatten(tree!.root.findByType('read-aloud-probe').props.style)).toEqual({
      paddingBottom: 148
    });
    renderer.act(() => tree!.unmount());
  });
});
