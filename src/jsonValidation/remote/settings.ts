import { FEDERAL_STATE_CODES, type FederalStateCode } from '../../config/bus';
import { normalizeMomentEndOfUnit } from '../../helpers/cacheHelper';

import { accessibility } from './design';
import {
  atomic,
  bool,
  color,
  coordinates,
  count,
  dictionary,
  either,
  endpoint,
  finite,
  iconSet,
  id,
  ids,
  integer,
  limit,
  list,
  name,
  object,
  oneOf,
  positive,
  record,
  Rule,
  shape,
  strings,
  text
} from './rules';
import { sue } from './sue';

export const policy = shape({
  refreshOnAppForeground: bool,
  refreshOnHomeRefresh: bool,
  refreshIntervalMinutes: integer(1, 1440)
});

const duration: Rule = (value) =>
  (finite(value) && value >= 0) || (text(value) && !!normalizeMomentEndOfUnit(value));
const sizes = shape({ file: count, total: count });
const position: Rule = (value) =>
  object(value) &&
  coordinates(value) &&
  (value.latitude !== undefined || value.lat !== undefined) &&
  (value.longitude !== undefined || value.lng !== undefined);

const feedback = shape({
  htmlContentName: text,
  notifyAndDestroy: bool,
  includeSystemInformation: bool,
  includePermissions: bool,
  includePushInformation: bool,
  includeWasteConfiguration: bool,
  includeWasteDisruptionNotifications: bool,
  includeWasteReminderScheduling: bool,
  includeScheduledNotifications: bool,
  includeWastePushDiagnostics: bool
});

const wasteAddresses = shape({
  cityCount: limit,
  streetCount: limit,
  minSearchLength: count,
  minSearchLengthTwoStep: count,
  hasCalendar: bool,
  hasExport: bool,
  hasHeaderSearchBarOption: bool,
  isInputAutoFocus: bool,
  streetInputInfoText: text,
  twoStep: bool,
  // This key is a formatter function in the app and cannot be overridden by JSON.
  texts: dictionary((key) => (key === 'scheduledWasteReminderCount' ? () => false : text))
});

const search = shape({
  minSearchLength: limit,
  filter: strings,
  texts: dictionary((key) => (key === 'recordTypes' ? record(text) : text))
});

export const settingsFields = {
  accessibility,
  ar: shape({ physicalWidthforTargetImage: positive, tourId: id }),
  bbnavi: endpoint,
  bookmarkIcon: either(
    name,
    shape({ activeIconName: name, default: name, iconName: name, selected: name })
  ),
  bus: shape(
    {
      apiKey: text,
      areaId: id,
      uri: endpoint,
      initialFilter: strings,
      lifeSituationsRootSearchWord: text,
      federalState: (value: unknown) =>
        text(value) && FEDERAL_STATE_CODES.includes(value.trim().toUpperCase() as FederalStateCode)
    },
    [],
    ['uri', 'apiKey', 'areaId']
  ),
  cache: shape({ apollo: duration, general: duration, home: duration, sue: duration }),
  calendarToggle: bool,
  chatbotType: text,
  citySelection: shape({ cityListName: text, htmlFileName: text }),
  conversations: bool,
  defectReports: shape({ categoryId: id, withoutLocation: bool }),
  encounter: shape({ categoryId: id }),
  eventCalendar: shape({
    dotCount: count,
    subList: bool,
    genericItemEventSources: list(
      shape({ genericType: name, filterTypes: strings, filterStatuses: strings }, ['genericType'])
    )
  }),
  eventDetail: shape({ appointmentsShowMoreButton: text, numToRender: count, showShare: bool }),
  feedback,
  feedbackFooter: bool,
  flat: bool,
  iconFamilies: either(iconSet, list(iconSet)),
  icons: shape({ svgFolderUrl: text }),
  isIncognitoWebScreens: bool,
  listsWithoutArrows: bool,
  locationService: either(
    bool,
    shape({
      defaultAlternativePosition: position,
      showAlternativeLocationButton: bool,
      sortByDistance: bool,
      enabled: bool
    })
  ),
  matomo: either(bool, atomic(shape({ siteId: id, urlBase: endpoint }))),
  news: shape({ listDateFormat: text, detailDateFormat: text, showShare: bool }),
  oParl: shape({ uri: endpoint }),
  onboarding: bool,
  openingTimes: shape({ groupByWeekday: bool }),
  personalizedPush: shape({
    categories: shape({
      sectionTitle: text,
      queryVariables: shape({ tagList: strings, ids, excludeIds: ids, location: text })
    })
  }),
  personalizedTiles: bool,
  profile: atomic(
    shape({
      clientId: text,
      clientSecret: text,
      scopes: strings,
      serverUrl: endpoint,
      usePKCE: bool
    })
  ),
  pushNotifications: bool,
  remoteConfiguration: policy,
  search,
  settingsScreenListItemTitles: record(text),
  showDistanceDirection: shape({ poi: bool, tour: bool }),
  showNoticeboardMediaContent: shape({
    document: bool,
    image: bool,
    documentMaxSizes: sizes,
    imageMaxSizes: sizes,
    maxDocumentCount: count,
    maxImageCount: count
  }),
  showOpeningTimes: bool,
  sliderPauseButton: shape({
    horizontalPosition: oneOf('left', 'right'),
    verticalPosition: oneOf('top', 'bottom'),
    show: bool,
    size: positive
  }),
  sliderSettings: shape({
    autoplayInterval: count,
    refreshInterval: count,
    showNavigationButtons: bool,
    showPagination: bool
  }),
  sue,
  switchBetweenListAndMap: oneOf('top-filter', 'bottom-floating-button'),
  tileSizeFactor: positive,
  travelTimesRealtime: bool,
  uppercase: bool,
  versionCheckEnabled: shape({
    enabled: bool,
    isRequired: bool,
    alertMessage: text,
    alertTitle: text,
    requiredAlertMessage: text,
    requiredAlertTitle: text
  }),
  wallet: shape({
    buttonText: text,
    description: text,
    homeIcon: text,
    homeIconBackgroundColor: color,
    iconColor: color,
    infoIcon: text,
    infoText: text,
    title: text
  }),
  wasteAddresses,
  waterTemperature: atomic(shape({ authSecret: text, serverUrl: endpoint })),
  weather: shape({ showAlerts: bool }),
  webView: shape({ isIncognito: bool, mobileUserAgent: record(text) })
};
