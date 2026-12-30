import { useMemo } from 'react';

import appJson from '../../app.json';
import { fileScope } from '../jsonValidation/remote/diagnostics';
import { inspect } from '../jsonValidation/remote/inspect';
import { bool, either, finite, list, nullable, shape, text } from '../jsonValidation/remote/rules';
import { sue } from '../jsonValidation/remote/sue';

import { useConfigurationDiagnostics } from './useConfigurationDiagnostics';

const flag = nullable(bool);
const filter = shape({
  type: text,
  searchable: flag,
  isMultiselect: flag,
  isMultiSelect: flag,
  hasPastDates: flag,
  hasFutureDates: flag,
  where: nullable(text)
});
const toggle = shape({ type: text, default: flag });
const filters = shape({
  active: toggle,
  saveable: toggle,
  onlyCurrentlyOpen: toggle,
  category: filter,
  dataProvider: filter,
  location: filter,
  dateStart: filter,
  dateEnd: filter,
  zipStart: filter,
  zipEnd: filter,
  radiusSearch: shape({ type: text, options: list(either(finite, text)) })
});

// Resource filters arrive together, but a list only uses its own query's configuration.
export const useFilterDiagnostics = (
  entries: { dataResourceType: string; config: unknown }[],
  query?: string
) => {
  const issues = useMemo(() => {
    if (!__DEV__ || !query || !Array.isArray(entries)) return;
    const index = entries.findIndex((entry) => entry?.dataResourceType === query);
    if (index < 0) return;
    return inspect(filters, entries[index].config, `resourceFilters[${index}].config`);
  }, [entries, query]);
  useConfigurationDiagnostics(issues ? 'resourceFilters.' + query : undefined, issues);
};

// The provider loads SUE before navigation mounts. Surface its results on the consuming screens.
export const useSueDiagnostics = (data: unknown) => {
  const issues = useMemo(
    () => (__DEV__ && data ? inspect(sue, data, 'sueConfig') : undefined),
    [data]
  );
  useConfigurationDiagnostics('sueConfig', issues, true);
};

export const useSueScreenDiagnostics = (report = false) => {
  useConfigurationDiagnostics('sueConfig');
  useConfigurationDiagnostics(
    report ? fileScope('sueReportProgress', appJson.expo.version) : undefined
  );
};
