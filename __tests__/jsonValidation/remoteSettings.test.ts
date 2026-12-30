import { defaultAppDesignSystemConfig } from '../../src/config/appDesignSystem/default';
import { defaultSueAppConfig } from '../../src/config/sue/default';
import { createSettingsWriter, mergeStartupSettings } from '../../src/helpers/globalSettings';
import { validGlobalSettings } from '../../src/jsonValidation/globalSettings';
import { settingsFields } from '../../src/jsonValidation/remote/settings';

const enabled = { refreshOnHomeRefresh: true };
const current = { settings: { remoteConfiguration: enabled }, widgets: ['weather'] };

// Each registered field needs both a supported override and an invalid counterpart.
const samples: Record<keyof typeof settingsFields, [unknown, unknown]> = {
  accessibility: [
    { defaults: { textScaling: 0, themeMode: 'system' } },
    { defaults: { textScaleLevel: 7 } }
  ],
  ar: [{ tourId: '17' }, { physicalWidthforTargetImage: -1 }],
  bbnavi: ['https://beispiel.de/route/', 2],
  bookmarkIcon: [{ default: 'HeartEmpty', selected: 'HeartFilled' }, { activeIconName: false }],
  bus: [{ areaId: 123, federalState: 'bb' }, { federalState: 'ZZ' }],
  cache: [{ home: 'endDay', sue: 0, apollo: 1.5 }, { general: 'morgen' }],
  calendarToggle: [false, 1],
  chatbotType: ['beratung', true],
  citySelection: [{ cityListName: 'orte' }, { htmlFileName: 0 }],
  conversations: [true, 'true'],
  defectReports: [{ categoryId: 3 }, { withoutLocation: 'false' }],
  encounter: [{ categoryId: 12 }, { categoryId: false }],
  eventCalendar: [
    { genericItemEventSources: [{ genericType: 'Projekt', filterStatuses: ['aktiv'] }] },
    { genericItemEventSources: [{ genericType: 'Projekt', filterTypes: [null] }] }
  ],
  eventDetail: [{ numToRender: 3 }, { showShare: 'true' }],
  feedback: [{ includePermissions: true }, { includeWasteReminderScheduling: 7 }],
  feedbackFooter: [false, {}],
  flat: [false, 'true'],
  iconFamilies: [['tabler', 'fontawesome6'], ['unbekannt']],
  icons: [{ svgFolderUrl: '/bilder' }, { svgFolderUrl: 1 }],
  isIncognitoWebScreens: [false, 0],
  listsWithoutArrows: [true, 1],
  locationService: [
    { defaultAlternativePosition: { lat: 0, lng: 12 } },
    { defaultAlternativePosition: { latitude: 91, longitude: 9 } }
  ],
  matomo: [{ siteId: '5', urlBase: 'https://beispiel.de' }, { siteId: false }],
  news: [{ showShare: false }, { detailDateFormat: [] }],
  oParl: [{ uri: 'https://beispiel.de/rat' }, { uri: 'keine URL' }],
  onboarding: [true, '1'],
  openingTimes: [{ groupByWeekday: false }, { groupByWeekday: 1 }],
  personalizedPush: [
    { categories: { queryVariables: { tagList: ['rat'] } } },
    { categories: { queryVariables: { tagList: 'rat' } } }
  ],
  personalizedTiles: [false, {}],
  profile: [{ scopes: ['profil'], usePKCE: true }, { scopes: [false] }],
  pushNotifications: [false, 'false'],
  remoteConfiguration: [enabled, { refreshIntervalMinutes: 0 }],
  search: [
    { texts: { recordTypes: { newsItem: 'Aktuelles' } } },
    { texts: { recordTypes: { newsItem: 7 } } }
  ],
  settingsScreenListItemTitles: [{ matomo: 'Statistik' }, { pushNotifications: true }],
  showDistanceDirection: [{ tour: true }, { poi: 'false' }],
  showNoticeboardMediaContent: [
    { documentMaxSizes: { file: 1000 } },
    { imageMaxSizes: { total: -1 } }
  ],
  showOpeningTimes: [false, []],
  sliderPauseButton: [{ verticalPosition: 'bottom' }, { horizontalPosition: 'oben' }],
  sliderSettings: [{ showPagination: true }, { autoplayInterval: -1 }],
  sue: [defaultSueAppConfig, { apiConfig: { whichApi: 'stadt', stadt: { serverUrl: false } } }],
  switchBetweenListAndMap: ['top-filter', 'oben'],
  tileSizeFactor: [1.5, 0],
  travelTimesRealtime: [true, 1],
  uppercase: [false, null],
  versionCheckEnabled: [{ enabled: false }, { requiredAlertTitle: false }],
  wallet: [{ title: 'Meine Karten', iconColor: '#123' }, { infoIcon: [] }],
  wasteAddresses: [
    { twoStep: true, texts: { hintStreet: 'Straße wählen' } },
    { texts: { hintStreet: 5 } }
  ],
  waterTemperature: [{ serverUrl: 'https://beispiel.de' }, { authSecret: 5 }],
  weather: [{ showAlerts: true }, { showAlerts: 'false' }],
  webView: [
    { isIncognito: false, mobileUserAgent: { ios: 'Stadt' } },
    { mobileUserAgent: { android: 1 } }
  ]
};

describe('remote settings contracts', () => {
  it('allows optional HTTP endpoints with paths and rejects missing hosts or whitespace', () => {
    const valid = settingsFields.bbnavi;
    expect(valid('')).toBe(true);
    expect(valid('HTTPS://ort.de/karte?ort=1#ziel')).toBe(true);
    expect(valid('https:///karte')).toBe(false);
    expect(valid('https://?ort=1')).toBe(false);
    expect(valid('https://' + 'a'.repeat(10000) + ' ende')).toBe(false);
  });

  it('exercises every registered setting and accepts the built-in defaults', () => {
    expect(Object.keys(samples).sort()).toEqual(Object.keys(settingsFields).sort());
    expect(validGlobalSettings({ appDesignSystem: defaultAppDesignSystemConfig })).toBe(true);
    expect(
      validGlobalSettings({
        showImageRights: { newsDetail: { imageRightsPosition: 'outside-bottom' } }
      })
    ).toBe(true);
    expect(
      validGlobalSettings({
        settings: { iconFamilies: 'tabler', locationService: false, extra: { custom: 1 } }
      })
    ).toBe(true);
  });

  it.each(Object.entries(samples))(
    'validates %s at startup and during refresh',
    async (key, [good, bad]) => {
      const incoming = { settings: { [key]: bad }, widgets: ['event'] };
      expect(validGlobalSettings({ settings: { [key]: good } })).toBe(true);
      expect(validGlobalSettings(incoming)).toBe(false);
      const startup = mergeStartupSettings(current, incoming);
      expect(startup.widgets).toEqual(['event']);
      expect(validGlobalSettings(startup)).toBe(true);
      const persist = jest.fn();
      const publish = jest.fn();
      const writer = createSettingsWriter(current, persist, publish);
      await writer.applyRemoteSettings(incoming, () => true);
      expect(persist).toHaveBeenCalledWith(expect.objectContaining({ widgets: ['event'] }));
      expect(validGlobalSettings(publish.mock.calls[0][0])).toBe(true);
      await writer.applyRemoteSettings(
        { settings: { [key]: good }, widgets: ['event'] },
        () => true
      );
      if (key === 'locationService') {
        expect(publish.mock.calls[0][0].settings).not.toHaveProperty(key);
        expect(publish).toHaveBeenCalledTimes(1);
      } else {
        expect(publish).toHaveBeenLastCalledWith(
          expect.objectContaining({ settings: expect.objectContaining({ [key]: good }) })
        );
      }
    }
  );

  it('preserves the legacy startup merge without an active configuration', () => {
    const legacy = { settings: { calendarToggle: 'legacy' }, privateExtension: 1 };
    expect(mergeStartupSettings({ widgets: [] }, legacy)).toEqual({ ...legacy, widgets: [] });
  });

  it.each([
    { sections: { categoriesNews: [{ indexCategoryIds: [false] }] } },
    { sections: { staticContentList: { horizontal: 1 } } },
    { homeScreenConfig: [{ query: 'eventRecords', queryVariables: { onlyUniqEvents: 1 } }] },
    { widgets: [{ widgetName: 'custom', additionalProps: { image: { uri: false } } }] },
    { settings: { accessibility: { themePalettes: { dark: { primary: 'ungültig' } } } } },
    { settings: { sue: { geoMap: { areas: [null] } } } },
    { settings: { sue: { sueReportScreen: { reportTerms: { termsOfUse: { link: 1 } } } } } },
    { settings: { wasteAddresses: { texts: { scheduledWasteReminderCount: 'Anzahl' } } } },
    { appDesignSystem: { widgets: { fontStyle: { dark: { fontSize: 'groß' } } } } },
    { appDesignSystem: { sueStatus: { statuses: [{ matchingStatuses: 'offen' }] } } },
    { hdvt: { reporting: 1 } },
    { whistleblow: { globaleaks: { form: { answers: { email: { id: false } } } } } },
    { mowas: { regionalKeys: [{ rs: 45 }] } },
    { filter: { news: 0 } },
    { homeCarousel: { imageAspectRatio: '16:0' } },
    { imageAspectRatio: 'foo' }
  ])('rejects a malformed nested value %j', (value) => {
    expect(validGlobalSettings(value)).toBe(false);
  });
});
