import { createSettingsWriter, mergeStartupSettings } from '../../src/helpers/globalSettings';
import { resolveGlobalSettings } from '../../src/jsonValidation/globalSettings';
import { clearIssues, getIssues } from '../../src/jsonValidation/remote/diagnostics';
import { contentRule } from '../../src/jsonValidation/remote/publicJson';
import { recover } from '../../src/jsonValidation/remote/recovery';
import { wasteTypes } from '../../src/jsonValidation/remote/waste';

const remoteConfiguration = { refreshOnHomeRefresh: true };
const current = {
  settings: { remoteConfiguration, news: { showShare: false, listDateFormat: 'LL' } },
  waste: { streetId: 5 }
};

beforeEach(clearIssues);

it('uses a valid previous leaf, drops invalid overrides and preserves extensions and explicit resets', () => {
  const incoming = {
    settings: {
      remoteConfiguration,
      news: { showShare: 'true', listDateFormat: 'L', detailDateFormat: 42, extra: true }
    },
    homeScreenConfig: null,
    widgets: [],
    waste: { streetId: 99 }
  };
  expect(mergeStartupSettings(current, incoming)).toEqual({
    ...current,
    settings: { remoteConfiguration, news: { showShare: false, listDateFormat: 'L', extra: true } },
    homeScreenConfig: null,
    widgets: []
  });
  expect(incoming.settings.news.showShare).toBe('true');
  expect(getIssues()).toEqual([
    {
      path: 'globalSettings.settings.news.showShare',
      expected: 'boolean',
      received: 'string',
      fallback: 'previous'
    },
    {
      path: 'globalSettings.settings.news.detailDateFormat',
      expected: 'string',
      received: 'number',
      fallback: 'default'
    }
  ]);
});

it('resolves a queued write against the last successful write and ignores stale responses', async () => {
  const persist = jest.fn();
  const writer = createSettingsWriter(current, persist, jest.fn());
  await Promise.all([
    writer.applyRemoteSettings({ settings: { news: { showShare: true } } }, () => true),
    writer.applyRemoteSettings(
      {
        settings: { news: { showShare: 0, listDateFormat: 'L' }, cache: { home: 0 } },
        widgets: ['event']
      },
      () => true
    ),
    writer.applyRemoteSettings({ widgets: [null] }, () => false)
  ]);
  expect(persist).toHaveBeenCalledTimes(2);
  expect(persist).toHaveBeenLastCalledWith({
    ...current,
    settings: {
      remoteConfiguration,
      news: { showShare: true, listDateFormat: 'L' },
      cache: { home: 0 }
    },
    widgets: ['event']
  });
  expect(getIssues()).toHaveLength(1);
});

it('does not reuse a malformed previous value or combine credentials from different responses', () => {
  const profile = { serverUrl: 'https://alt.de', clientSecret: 'alt' };
  const settings = {
    profile,
    news: { showShare: 1 },
    bus: { uri: 'https://alt.de', apiKey: 'alt' }
  };
  const result = resolveGlobalSettings(
    {
      settings: {
        profile: { clientSecret: 'neu', serverUrl: 'invalid' },
        bus: { uri: 'https://neu.de', apiKey: 7, initialFilter: ['Amt'] },
        news: { showShare: 'false', detailDateFormat: 'L' }
      }
    },
    { settings }
  );
  expect(result).toEqual({
    settings: {
      profile,
      bus: { ...settings.bus, initialFilter: ['Amt'] },
      news: { detailDateFormat: 'L' }
    }
  });
  expect(getIssues()).toContainEqual({
    path: 'globalSettings.settings.profile.serverUrl',
    expected: 'HTTP(S) URL',
    received: 'string',
    fallback: 'previous'
  });
  expect(JSON.stringify(getIssues())).not.toMatch(/alt|neu|invalid/);
});

it('matches reordered sections and widgets by unique identity and never by index', () => {
  const before = {
    homeScreenConfig: [
      { type: 'about', title: 'Info' },
      {
        type: 'widgets',
        widgets: [
          { widgetName: 'eins', text: 'Eins' },
          { widgetName: 'zwei', text: 'Zwei' }
        ]
      }
    ]
  };
  const homeScreenConfig = [
    {
      type: 'widgets',
      widgets: [
        { widgetName: 'zwei', text: 2 },
        { widgetName: 'drei', text: 3 }
      ]
    },
    { type: 'about', title: false, show: false },
    null
  ];
  expect(resolveGlobalSettings({ homeScreenConfig }, before)).toEqual({
    homeScreenConfig: [
      { type: 'widgets', widgets: [{ widgetName: 'zwei', text: 'Zwei' }, { widgetName: 'drei' }] },
      { type: 'about', title: 'Info', show: false }
    ]
  });
  expect(
    resolveGlobalSettings(
      {
        widgets: [
          { widgetName: 'eins', text: 3 },
          { widgetName: 'eins', text: 4 }
        ]
      },
      { widgets: [{ widgetName: 'eins', text: 'Eins' }] }
    )
  ).toEqual({ widgets: [{ widgetName: 'eins' }, { widgetName: 'eins' }] });
});

it('repairs slot limits by id and rejects duplicate ids without losing other waste changes', () => {
  const slots = [
    { id: 'früh', max_lead_days: 2 },
    { id: 'spät', max_lead_days: 1 }
  ];
  const waste = (items: unknown[], label = 'Papier') => ({
    paper: { label, reminders: { push: { slots: items } } }
  });
  const updated = (items: unknown[]) =>
    recover(wasteTypes, waste(items, 'Altpapier'), waste(slots), 'wasteTypes');
  expect(updated([{ id: 'spät', max_lead_days: -1, default_lead_days: 0 }])).toEqual(
    waste([{ ...slots[1], default_lead_days: 0 }], 'Altpapier')
  );
  expect(updated([slots[0], slots[0]])).toEqual(waste(slots, 'Altpapier'));
});

it('preserves tab positions if a broken tab cannot be matched', () => {
  const tabConfigs = ['Home', 'Web'];
  expect(
    recover(
      contentRule('tabNavigation')!,
      { tabConfigs: [null, 'Web'], tabBarIconFillOnFocus: false },
      { tabConfigs },
      'tabNavigation'
    )
  ).toEqual({ tabConfigs, tabBarIconFillOnFocus: false });
});

it('ignores an entirely broken patch without resetting the policy, omitted fields or local data', () => {
  expect(mergeStartupSettings(current, { settings: { news: { showShare: 42 } } })).toBe(current);
  expect(
    mergeStartupSettings(current, {
      settings: { remoteConfiguration: { refreshIntervalMinutes: 0 } }
    })
  ).toBe(current);
  expect(
    mergeStartupSettings(current, { settings: { news: { showShare: 42 } }, widgets: ['event'] })
  ).toEqual({ ...current, widgets: ['event'] });
  expect(mergeStartupSettings(current, { settings: { remoteConfiguration: {} } })).toEqual({
    ...current,
    settings: { remoteConfiguration: {} }
  });
});
