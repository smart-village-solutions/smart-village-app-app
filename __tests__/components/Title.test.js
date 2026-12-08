import { render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

import { Title } from '../../src/components/Title';
import { SettingsContext } from '../../src/SettingsProvider';

jest.mock('../../src/config', () => ({
  device: { platform: 'ios' },
  normalize: (value) => value
}));

jest.mock('../../src/AccessibilityProvider', () => ({
  AccessibilityContext: jest.requireActual('react').createContext({})
}));

jest.mock('../../app.json', () => {
  const appJson = jest.requireActual('../../app.json');
  return {
    ...appJson,
    expo: { ...appJson.expo, extra: { ...appJson.expo.extra, titleFontFamily: 'regular' } }
  };
});

it('updates the title font from global settings and falls back to the bundled font', () => {
  const content = (titleFontFamily, style) => (
    <SettingsContext.Provider value={{ globalSettings: { settings: { titleFontFamily } } }}>
      <Title style={style}>Municipality</Title>
    </SettingsContext.Provider>
  );
  const tree = render(content(undefined));
  const fontFamily = () =>
    StyleSheet.flatten(tree.getByText('Municipality').props.style).fontFamily;

  expect(fontFamily()).toBe('regular');
  tree.rerender(content('bold'));
  expect(fontFamily()).toBe('bold');
  tree.rerender(content('  '));
  expect(fontFamily()).toBe('regular');
  tree.rerender(content('bold', { fontFamily: 'italic' }));
  expect(fontFamily()).toBe('italic');
});
