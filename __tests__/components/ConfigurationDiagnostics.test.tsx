import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { ConfigurationDiagnostics } from '../../src/components/ConfigurationDiagnostics';
import { resolveGlobalSettings } from '../../src/jsonValidation/globalSettings';
import { clearIssues, getIssues } from '../../src/jsonValidation/remote/diagnostics';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 })
}));

beforeEach(clearIssues);

it('shows startup failures, updates during refresh and clears the session history', () => {
  resolveGlobalSettings({ settings: { news: { showShare: 'false' } } }, {});
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<ConfigurationDiagnostics />);
  });
  act(() => tree.root.findByProps({ testID: 'open-config-errors' }).props.onPress());
  expect(tree.root.findAllByType(Text).map((node) => node.props.children)).toContain(
    'globalSettings.settings.news.showShare'
  );
  act(() => {
    resolveGlobalSettings({ widgets: [null] }, {});
  });
  expect(tree.root.findAllByType(Text).map((node) => node.props.children)).toContain(
    'globalSettings.widgets[0]'
  );
  act(() => tree.root.findByProps({ testID: 'clear-config-errors' }).props.onPress());
  expect(tree.toJSON()).toBeNull();
  expect(getIssues()).toEqual([]);
  act(() => tree.unmount());
});

it('does not collect or render diagnostics in production', () => {
  const runtime = global as typeof globalThis & { __DEV__: boolean };
  const dev = runtime.__DEV__;
  try {
    runtime.__DEV__ = false;
    expect(resolveGlobalSettings({ widgets: [null], filter: { news: false } }, {})).toEqual({
      filter: { news: false }
    });
    expect(getIssues()).toEqual([]);
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<ConfigurationDiagnostics />);
    });
    expect(tree.toJSON()).toBeNull();
    act(() => tree.unmount());
  } finally {
    runtime.__DEV__ = dev;
  }
});
