import { designSystem } from './remote/design';
import { ConfigurationIssue, reportIssues } from './remote/diagnostics';
import { inspect } from './remote/inspect';
import { recover } from './remote/recovery';
import { homeScreen, navigationMode, sectionFields, widgets } from './remote/home';
import {
  atomic,
  bool,
  count,
  either,
  endpoint,
  id,
  ids,
  JsonObject,
  list,
  name,
  nullable,
  object,
  oneOf,
  ratio,
  refine,
  shape,
  text
} from './remote/rules';
import { policy, settingsFields } from './remote/settings';

export type RefreshPolicy = {
  refreshOnAppForeground?: boolean;
  refreshOnHomeRefresh?: boolean;
  refreshIntervalMinutes?: number;
};
export type GlobalSettings = JsonObject & {
  settings?: JsonObject & { remoteConfiguration?: RefreshPolicy };
  waste?: JsonObject;
};

const validPolicy = (value: unknown): value is RefreshPolicy => policy(value);

export const refreshPolicy = (settings: unknown): RefreshPolicy | undefined => {
  if (!object(settings) || !object(settings.settings)) return;
  const options = settings.settings.remoteConfiguration;
  if (!validPolicy(options)) return;
  if (
    options.refreshOnAppForeground ||
    options.refreshOnHomeRefresh ||
    options.refreshIntervalMinutes
  )
    return options;
};

const answer = shape({ id, reportStatus: either(text, bool, count) });
const whistleblow = shape({
  globaleaks: atomic(
    shape({
      editInfo: text,
      endpoint,
      form: shape({
        answers: shape({ body: answer, email: answer, title: answer }),
        contextId: id,
        identityProvided: bool,
        receivers: ids,
        score: count
      })
    })
  )
});

const globalFields = shape({
  appDesignSystem: designSystem,
  filter: shape({ eventLocations: bool, news: bool }),
  hdvt: shape({ events: bool, reporting: bool }),
  homeScreenConfig: nullable(homeScreen),
  imageAspectRatio: ratio,
  mowas: shape({ regionalKeys: list(shape({ name, rs: name }, ['name', 'rs'])) }),
  navigation: navigationMode,
  sections: shape(sectionFields),
  settings: shape(settingsFields),
  showImageRights: either(
    bool,
    shape({
      newsDetail: shape({ imageRightsPosition: oneOf('inside-bottom-right', 'outside-bottom') })
    })
  ),
  // These are device preferences. The writer always keeps the local copy.
  waste: shape({
    streetId: id,
    streetName: text,
    selectedTypeKeys: ids,
    disruptionNotificationSettings: shape({
      disruption_all_locations: bool,
      disruption_location: bool
    })
  }),
  whistleblow,
  widgets
});

const globalRule = refine(
  globalFields,
  (value) =>
    object(value) &&
    Object.keys(value).length > 0 &&
    // Carousel overrides are keyed by the municipality's public JSON file name.
    Object.values(value).every(
      (entry) =>
        !object(entry) || entry.imageAspectRatio === undefined || ratio(entry.imageAspectRatio)
    )
);
const carousel = either((value) => !object(value), shape({ imageAspectRatio: ratio }));
globalRule.entry = () => carousel;

export const validGlobalSettings = (value: unknown): value is GlobalSettings => globalRule(value);

export const inspectGlobalSettings = (value: unknown) => {
  if (__DEV__ && object(value) && !Object.keys(value).length) return;
  if (__DEV__) reportIssues(inspect(globalRule, value, 'globalSettings'));
};

export const resolveGlobalSettings = (value: unknown, previous: GlobalSettings) => {
  const issues: ConfigurationIssue[] | undefined = __DEV__ ? [] : undefined;
  const result = recover(globalRule, value, previous, 'globalSettings', issues);
  if (__DEV__ && issues) reportIssues(issues);
  return result as GlobalSettings | undefined;
};
