import isPlainObject from 'lodash/isPlainObject';

import { DEFAULT_HOME_SCREEN_SECTIONS } from '../config/homeScreen';
import { validVisibility } from '../helpers/visibility';
import { QUERY_TYPES } from '../queries/types';

type JsonObject = Record<string, unknown>;
export type RefreshPolicy = {
  refreshOnAppForeground?: boolean;
  refreshOnHomeRefresh?: boolean;
  refreshIntervalMinutes?: number;
};
export type GlobalSettings = JsonObject & {
  settings?: JsonObject & { remoteConfiguration?: RefreshPolicy };
  waste?: JsonObject;
};

const isObject = (value: unknown): value is JsonObject => isPlainObject(value);
const optional = (value: unknown, valid: (entry: unknown) => boolean) =>
  value === undefined || valid(value);
const boolean = (value: unknown) => typeof value === 'boolean';
const positiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const text = (value: unknown) => typeof value === 'string';

const validPolicy = (value: unknown): value is RefreshPolicy =>
  isObject(value) &&
  optional(value.refreshOnAppForeground, boolean) &&
  optional(value.refreshOnHomeRefresh, boolean) &&
  optional(value.refreshIntervalMinutes, (minutes) => positiveInteger(minutes) && minutes <= 1440);

export const refreshPolicy = (settings: unknown): RefreshPolicy | undefined => {
  if (!isObject(settings) || !isObject(settings.settings)) return;
  const policy = settings.settings.remoteConfiguration;
  if (!validPolicy(policy)) return;

  if (policy.refreshOnAppForeground || policy.refreshOnHomeRefresh || policy.refreshIntervalMinutes)
    return policy;
};

const visibility = (value: unknown) => isObject(value) && validVisibility(value);

const sectionTypes = Object.values(DEFAULT_HOME_SCREEN_SECTIONS);
const sectionQueries = new Set<string>([
  QUERY_TYPES.NEWS_ITEMS,
  QUERY_TYPES.EVENT_RECORDS,
  QUERY_TYPES.POINTS_OF_INTEREST_AND_TOURS
]);
const knownSection = ({ type, query }: JsonObject) =>
  type === undefined
    ? typeof query === 'string' && sectionQueries.has(query)
    : typeof type === 'string' && sectionTypes.includes(type);

const validWidgets = (value: unknown) =>
  Array.isArray(value) &&
  value.every(
    (item) =>
      typeof item === 'string' ||
      (isObject(item) &&
        text(item.widgetName) &&
        optional(item.text, text) &&
        optional(item.additionalProps, isObject) &&
        optional(item.visibility, visibility))
  );

const validSectionOptions = (section: JsonObject) =>
  ['limitNews', 'limitEvents', 'limitPointsOfInterestAndTours'].every((key) =>
    optional(section[key], positiveInteger)
  ) &&
  ['showNews', 'showEvents', 'showPointsOfInterestAndTours'].every((key) =>
    optional(section[key], boolean)
  ) &&
  optional(section.categoriesNews, (items) => Array.isArray(items) && items.every(isObject));

const validPresentation = (section: JsonObject) =>
  optional(section.title, text) &&
  optional(section.buttonTitle, text) &&
  optional(section.skipLastDivider, boolean) &&
  optional(section.showGradient, boolean) &&
  optional(section.showVersionNumber, boolean) &&
  optional(
    section.navigationTypes,
    (types) => Array.isArray(types) && types.every((type) => type === 'tab' || type === 'drawer')
  );

const validSection = (section: unknown) =>
  isObject(section) &&
  knownSection(section) &&
  validPresentation(section) &&
  optional(section.show, boolean) &&
  optional(section.publicJsonFile, text) &&
  optional(section.widgets, validWidgets) &&
  optional(section.visibility, visibility) &&
  optional(
    section.queryVariables,
    (variables) => isObject(variables) && optional(variables.limit, positiveInteger)
  ) &&
  validSectionOptions(section);

const validSettings = (settings: unknown) =>
  isObject(settings) &&
  optional(settings.remoteConfiguration, validPolicy) &&
  optional(
    settings.search,
    (search) =>
      isObject(search) &&
      optional(search.minSearchLength, positiveInteger) &&
      optional(search.filter, (items) => Array.isArray(items) && items.every(text)) &&
      optional(search.texts, isObject)
  ) &&
  ['sue', 'cache', 'wasteAddresses'].every((key) => optional(settings[key], isObject)) &&
  optional(settings.locationService, (value) => boolean(value) || isObject(value));

// Validate shared boundaries and hot-reloaded lists. Independent module keys remain extensible.
export const validGlobalSettings = (value: unknown): value is GlobalSettings =>
  isObject(value) &&
  Object.keys(value).length > 0 &&
  ['filter', 'hdvt', 'appDesignSystem', 'whistleblow'].every((key) =>
    optional(value[key], isObject)
  ) &&
  optional(value.navigation, (mode) => mode === 'drawer' || mode === 'tab') &&
  optional(value.settings, validSettings) &&
  optional(value.sections, (sections) => isObject(sections) && validSectionOptions(sections)) &&
  optional(value.showImageRights, boolean) &&
  optional(value.widgets, validWidgets) &&
  optional(
    value.homeScreenConfig,
    (sections) => sections === null || (Array.isArray(sections) && sections.every(validSection))
  );
