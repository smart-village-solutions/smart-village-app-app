import isEmpty from 'lodash/isEmpty';
import isEqual from 'lodash/isEqual';
import isPlainObject from 'lodash/isPlainObject';

import {
  GlobalSettings,
  inspectGlobalSettings,
  refreshPolicy,
  resolveGlobalSettings
} from '../jsonValidation/globalSettings';

type Fields = Record<string, unknown>;

// A missing policy keeps the legacy startup merge. Opted-in instances also validate
// the first response and never restore personal waste selections from the server.
export const mergeStartupSettings = (current: GlobalSettings, content: unknown): GlobalSettings => {
  if (content === undefined) return current;
  const candidate = content as GlobalSettings;
  const managed = refreshPolicy(current) || candidate?.settings?.remoteConfiguration !== undefined;
  if (!managed) {
    if (__DEV__) inspectGlobalSettings(content);
    return isPlainObject(content) && !isEmpty(content) ? { ...current, ...candidate } : current;
  }
  const resolved = resolveGlobalSettings(content, current);
  if (!resolved || resolved === current) return current;
  const next = { ...current, ...resolved, waste: current.waste ?? {} };
  return isEqual(next, current) ? current : next;
};

const liveKeys = [
  'appDesignSystem',
  'filter',
  'hdvt',
  'homeScreenConfig',
  'sections',
  'showImageRights',
  'whistleblow',
  'widgets'
];

const mergeLiveSettings = (current: GlobalSettings, content: GlobalSettings) => {
  const next = { ...current };
  for (const key of liveKeys) {
    if (Object.prototype.hasOwnProperty.call(content, key)) next[key] = content[key];
  }
  if (content.settings) {
    // Location preferences and image sizing are initialized together with the navigator.
    const settings = { ...content.settings };
    delete settings.locationService;
    next.settings = { ...current.settings, ...settings };
  }
  return next;
};

// Both writers share one storage key. Always build the next value after earlier writes
// finish, including when a reminder was being scheduled during a network request.
export const createSettingsWriter = (
  initial: GlobalSettings,
  persist: (value: GlobalSettings) => Promise<unknown>,
  publish: (value: GlobalSettings) => void
) => {
  let current = initial;
  let pending = Promise.resolve();
  const commit = (change: (previous: GlobalSettings) => GlobalSettings) => {
    const write = pending.then(async () => {
      const next = change(current);
      if (isEqual(next, current)) return;
      await persist(next);
      current = next;
      publish(next);
    });
    pending = write.catch(() => undefined);
    return write;
  };

  return {
    // Preserve the existing context setter for callers making an in-memory change.
    setGlobalSettings: (next: GlobalSettings | ((previous: GlobalSettings) => GlobalSettings)) => {
      current = typeof next === 'function' ? next(current) : next;
      publish(current);
    },
    saveWasteSettings: (patch: Fields) =>
      commit((previous) => ({ ...previous, waste: { ...previous.waste, ...patch } })),
    applyRemoteSettings: (content: unknown, isCurrent: () => boolean) =>
      commit((previous) => {
        if (!isCurrent()) return previous;
        const resolved = resolveGlobalSettings(content, previous);
        return resolved && resolved !== previous ? mergeLiveSettings(previous, resolved) : previous;
      })
  };
};
