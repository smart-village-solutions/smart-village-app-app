import { createSettingsWriter, mergeStartupSettings } from '../../src/helpers/globalSettings';
import { refreshPolicy, validGlobalSettings } from '../../src/jsonValidation/globalSettings';

const policy = { refreshOnHomeRefresh: true };
const initial = {
  navigation: 'drawer',
  settings: {
    remoteConfiguration: policy,
    locationService: { enabled: true },
    news: { enabled: true }
  },
  sections: { headlineService: 'Rathaus' },
  widgets: ['weather'],
  waste: { streetId: 4, selectedTypeKeys: ['paper'] }
};

describe('globalSettings validation', () => {
  it('retains the existing shallow startup merge when the feature is omitted', () => {
    const legacy = { ...initial, settings: { someCustomSetting: 1 } };
    expect(mergeStartupSettings(legacy, { settings: { other: 'Wert' }, customModule: 1 })).toEqual({
      ...legacy,
      settings: { other: 'Wert' },
      customModule: 1
    });
    expect(mergeStartupSettings(legacy, {})).toBe(legacy);
    expect(refreshPolicy(legacy)).toBeUndefined();
    expect(
      refreshPolicy({ settings: { remoteConfiguration: { refreshOnHomeRefresh: false } } })
    ).toBeUndefined();
  });

  it.each(
    [
      null,
      [],
      {},
      'invalid',
      { settings: [] },
      { navigation: 'other' },
      { homeScreenConfig: [{ type: 'unknown' }] },
      { homeScreenConfig: [{ query: 'unknown' }] },
      { widgets: [null] },
      { sections: { categoriesNews: [null] } },
      { sections: { showNews: 'false' } },
      { settings: { sue: null } },
      { settings: { search: { minSearchLength: '5' } } },
      { settings: { remoteConfiguration: { refreshOnHomeRefresh: 'true' } } },
      { settings: { remoteConfiguration: { refreshIntervalMinutes: 0 } } },
      { settings: { remoteConfiguration: { refreshIntervalMinutes: 1.2 } } },
      { settings: { remoteConfiguration: { refreshIntervalMinutes: 1441 } } }
    ].map((value) => [value])
  )('identifies malformed or empty content %j', (value) => {
    expect(validGlobalSettings(value)).toBe(false);
    expect(mergeStartupSettings(initial, value)).toBe(initial);
  });

  it.each([
    [
      { homeScreenConfig: [{ type: 'about', visibility: { weekdays: [8] } }] },
      { homeScreenConfig: [{ type: 'about' }] }
    ],
    [
      { widgets: [{ widgetName: 'weather', visibility: { dateEnd: '2026-02-30' } }] },
      { widgets: [{ widgetName: 'weather' }] }
    ],
    [
      { homeScreenConfig: [{ type: 'widgets', widgets: [{}] }] },
      { homeScreenConfig: [{ type: 'widgets' }] }
    ],
    [
      { homeScreenConfig: [{ query: 'newsItems', queryVariables: { limit: -1 } }] },
      { homeScreenConfig: [{ query: 'newsItems' }] }
    ]
  ])('retains usable Home content in %j', (value, expected) => {
    expect(validGlobalSettings(value)).toBe(false);
    expect(mergeStartupSettings(initial, value)).toEqual({ ...initial, ...expected });
  });

  it('enables refresh with a valid policy even when another field is invalid', () => {
    const stored = { waste: { streetId: 12 } };
    const settings = { remoteConfiguration: { refreshIntervalMinutes: 1440 } };
    expect(mergeStartupSettings(stored, { settings, widgets: [null] })).toEqual({
      ...stored,
      settings
    });
    const result = mergeStartupSettings(stored, { settings, waste: { streetId: 100 } });
    expect(refreshPolicy(result)).toEqual(settings.remoteConfiguration);
    expect(result.waste).toEqual(stored.waste);
  });

  it('accepts known shapes, partial module data and an explicit reset to the default layout', () => {
    expect(
      validGlobalSettings({
        ...initial,
        extra: { custom: true },
        homeScreenConfig: [
          { type: 'widgets', widgets: ['event', { widgetName: 'custom', text: 'Rathaus' }] },
          { query: 'newsItems', queryVariables: { limit: 3 } }
        ]
      })
    ).toBe(true);
    expect(validGlobalSettings({ homeScreenConfig: [] })).toBe(true);
    expect(validGlobalSettings({ homeScreenConfig: null })).toBe(true);
    expect(mergeStartupSettings(initial, { navigation: 'tab', waste: { streetId: 99 } })).toEqual({
      ...initial,
      navigation: 'tab'
    });
  });
});

describe('globalSettings writes', () => {
  const create = () => {
    const persist = jest.fn<Promise<void>, [unknown]>().mockResolvedValue(undefined);
    const publish = jest.fn();
    return { persist, publish, ...createSettingsWriter(initial, persist, publish) };
  };

  it('applies live values but preserves local, startup and unrelated fields', async () => {
    const { applyRemoteSettings, persist, publish } = create();
    const content = {
      navigation: 'tab',
      imageAspectRatio: '4:3',
      settings: { locationService: false, search: { minSearchLength: 2 } },
      widgets: ['event'],
      waste: { streetId: 7 }
    };
    await applyRemoteSettings(content, () => true);
    const expected = {
      ...initial,
      settings: { ...initial.settings, search: { minSearchLength: 2 } },
      widgets: ['event']
    };
    expect(publish).toHaveBeenCalledWith(expected);
    expect(persist).toHaveBeenCalledWith(expected);
    await applyRemoteSettings(content, () => true);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    'serializes personal and remote writes in either order (remote first %s)',
    async (remoteFirst) => {
      const { applyRemoteSettings, saveWasteSettings, persist, publish } = create();
      const remote = () => applyRemoteSettings({ widgets: ['lunch'], waste: {} }, () => true);
      const local = () => saveWasteSettings({ streetId: 33 });
      await Promise.all(remoteFirst ? [remote(), local()] : [local(), remote()]);
      const expected = {
        ...initial,
        widgets: ['lunch'],
        waste: { ...initial.waste, streetId: 33 }
      };
      expect(persist).toHaveBeenLastCalledWith(expected);
      expect(publish).toHaveBeenLastCalledWith(expected);
    }
  );

  it('does not publish failed writes and allows a later retry', async () => {
    const { applyRemoteSettings, persist, publish } = create();
    persist.mockRejectedValueOnce(new Error('storage'));
    await expect(applyRemoteSettings({ widgets: [] }, () => true)).rejects.toThrow('storage');
    expect(publish).not.toHaveBeenCalled();
    await applyRemoteSettings({ widgets: ['event'] }, () => false);
    expect(persist).toHaveBeenCalledTimes(1);
    await applyRemoteSettings({ widgets: [] }, () => true);
    expect(publish).toHaveBeenCalledWith({ ...initial, widgets: [] });
  });
});
