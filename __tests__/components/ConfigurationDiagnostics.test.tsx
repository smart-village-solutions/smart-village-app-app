import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { ConfigurationDiagnostics } from '../../src/components/ConfigurationDiagnostics';
import { mergeStartupSettings } from '../../src/helpers/globalSettings';
import {
  useFilterDiagnostics,
  useSueDiagnostics,
  useSueScreenDiagnostics
} from '../../src/hooks/useModuleDiagnostics';
import { resolveGlobalSettings } from '../../src/jsonValidation/globalSettings';
import { clearIssues, getIssues } from '../../src/jsonValidation/remote/diagnostics';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 60, bottom: 34, left: 0, right: 0 })
}));

beforeEach(clearIssues);

it('shows startup failures, updates during refresh and clears the session history', () => {
  resolveGlobalSettings({ settings: { news: { showShare: 'false' } } }, {});
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<ConfigurationDiagnostics />);
  });
  const badge = tree.root.findByProps({ testID: 'open-config-errors' });
  const style = StyleSheet.flatten(badge.props.style);
  expect(style.top).toBeUndefined();
  expect(style.bottom).toBeGreaterThan(34);
  act(() => badge.props.onPress());
  expect(
    tree.root.findByProps({ accessibilityLabel: 'globalSettings.settings.news.showShare' })
  ).toBeTruthy();
  expect(tree.root.findAllByType(Text).map((node) => node.props.children)).toContain('showShare');
  act(() => {
    resolveGlobalSettings({ widgets: [null] }, {});
  });
  expect(tree.root.findByProps({ accessibilityLabel: 'globalSettings.widgets[0]' })).toBeTruthy();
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

it('reports legacy overrides without altering startup settings or exposing supplied values', () => {
  const input = { settings: { news: { showShare: 'secret' } } };
  expect(mergeStartupSettings({}, input)).toEqual(input);
  expect(getIssues()).toEqual([
    {
      path: 'globalSettings.settings.news.showShare',
      expected: 'boolean',
      received: 'string',
      fallback: 'observed'
    }
  ]);
});

it('scopes resource filter warnings to the current list and SUE warnings to their consumers', () => {
  const entries = [
    { dataResourceType: 'eventRecords', config: { category: { searchable: null } } },
    { dataResourceType: 'newsItems', config: { category: { searchable: 'nein' } } }
  ];
  const List = ({ query }: { query: string }) => {
    useFilterDiagnostics(entries, query);
    return null;
  };
  const data = { requiredFields: { email: 1 } };
  const Provider = () => {
    useSueDiagnostics(data);
    return null;
  };
  const Report = () => {
    useSueScreenDiagnostics(true);
    return null;
  };
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <>
        <Provider />
        <List query="eventRecords" />
      </>
    );
  });
  expect(getIssues()).toEqual([]);
  act(() =>
    tree.update(
      <>
        <Provider />
        <List query="newsItems" />
      </>
    )
  );
  expect(getIssues()).toEqual([
    expect.objectContaining({ path: 'resourceFilters[1].config.category.searchable' })
  ]);
  act(() =>
    tree.update(
      <>
        <Provider />
        <Report />
      </>
    )
  );
  expect(getIssues()).toEqual([
    expect.objectContaining({ path: 'sueConfig.requiredFields.email' })
  ]);
  act(() => tree.unmount());
  expect(getIssues()).toEqual([]);
});
