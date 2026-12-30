import _isEmpty from 'lodash/isEmpty';
import _isObjectLike from 'lodash/isObjectLike';
import { useCallback, useContext, useMemo } from 'react';
import { useQuery } from 'react-apollo';

import appJson from '../../app.json';
import { graphqlFetchPolicy } from '../helpers';
import { NetworkContext } from '../NetworkProvider';
import { SettingsContext } from '../SettingsProvider';
import { refreshPolicy } from '../jsonValidation/globalSettings';
import { ConfigurationIssue, fileLabel, fileScope } from '../jsonValidation/remote/diagnostics';
import { inspect } from '../jsonValidation/remote/inspect';
import { object, Rule, text } from '../jsonValidation/remote/rules';
import { recover } from '../jsonValidation/remote/recovery';
import { ContentKind, contentRule } from '../jsonValidation/remote/publicJson';
import { getQuery, QUERY_TYPES } from '../queries';

import { useRefreshTime } from './TimeHooks';
import { useConfigurationDiagnostics } from './useConfigurationDiagnostics';

type StaticContentArgs<T = unknown> = {
  name: string;
  configKind?: ContentKind;
  refreshTimeKey?: string;
  refreshInterval?: string;
  fetchPolicy?: 'cache-first' | 'cache-only' | 'network-only';
  skip?: boolean;
  deferDiagnostics?: boolean;
} & (
  | {
      type: 'json';
      parseFromJson?: (json: unknown) => T;
    }
  | {
      type: 'html';
      parseFromJson?: undefined;
    }
);

const jsonContainer = (value: unknown) => object(value) || Array.isArray(value);

const useContentRule = (type: string, name: string, kind?: ContentKind) => {
  const { globalSettings } = useContext(SettingsContext);
  const rule = type === 'json' ? contentRule(kind ?? name) : undefined;
  const validate = refreshPolicy(globalSettings) ? rule : undefined;
  const path = fileLabel(name, kind ?? (type === 'html' ? 'publicHtmlFile' : 'publicJsonFile'));
  return { rule, validate, path };
};

const contentSource = (
  name: string,
  type: string,
  refreshTime: number | undefined,
  skip?: boolean
) =>
  __DEV__ && name && refreshTime && !skip ? fileScope(name, appJson.expo.version, type) : undefined;

const inspectJson = (
  path: string,
  raw: unknown,
  parseError: boolean,
  rule?: Rule,
  validate?: Rule
): ConfigurationIssue[] | undefined => {
  if (raw == null) return;
  if (!validate) {
    const issues = inspect(rule ?? jsonContainer, raw, path);
    if (issues.length || !parseError) return issues;
  }
  if (parseError && !_isEmpty(raw)) {
    return [
      {
        path,
        expected: 'parseable JSON',
        received: Array.isArray(raw) ? 'array' : typeof raw,
        fallback: 'default'
      }
    ];
  }
};

/**
 * Gets static content by type and name. Automatically generates refresh interval, refresh time key and fetch policy if not provided.
 * @param options Options for the query.
 * @returns result error: if there is an error for the query or the parsing; loading: if the query is initializing or loading
 */
export const useStaticContent = <T>({
  configKind,
  deferDiagnostics,
  fetchPolicy: overrideFetchPolicy,
  name,
  parseFromJson,
  refreshInterval,
  refreshTimeKey,
  skip,
  type
}: StaticContentArgs<T>): {
  data?: T;
  error: boolean;
  loading: boolean;
  refetch: () => Promise<unknown>;
} => {
  const { isConnected, isMainserverUp } = useContext(NetworkContext);

  const { rule, validate, path } = useContentRule(type, name, configKind);
  const refreshTime = useRefreshTime(refreshTimeKey ?? name, refreshInterval);

  const fetchPolicy =
    overrideFetchPolicy ??
    graphqlFetchPolicy({
      isConnected,
      isMainserverUp,
      refreshTime
    });

  const {
    data,
    error: queryError,
    loading,
    refetch
  } = useQuery(
    getQuery(type === 'json' ? QUERY_TYPES.PUBLIC_JSON_FILE : QUERY_TYPES.PUBLIC_HTML_FILE),
    {
      variables: { name, version: appJson.expo.version },
      ...(validate && { context: { validatePublicJson: validate } }),
      fetchPolicy,
      skip: !refreshTime || skip
    }
  );

  const refetchCallback = useCallback(async () => {
    return await refetch?.();
  }, [refetch]);

  // A repaired Apollo result already has diagnostics from the link. Reading
  // that valid result from the cache must not erase the source error.
  const raw = data?.publicJsonFile?.content;
  const html = data?.publicHtmlFile?.content;
  const { json, issues } = useMemo(() => {
    if (!validate || raw === undefined) return { json: raw };
    const batch: ConfigurationIssue[] | undefined = __DEV__ && raw !== null ? [] : undefined;
    const value = recover(validate, raw, undefined, path, batch);
    return { json: value, issues: batch?.length ? batch : undefined };
  }, [validate, raw, path]);

  const { data: publicFileData, parseError } = useMemo(() => {
    let nextParseError = false;

    if (type === 'html') {
      return {
        data: data?.publicHtmlFile?.content,
        parseError: false
      };
    }

    try {
      if (raw !== undefined && json === undefined) {
        return { data: undefined, parseError: true };
      }
      if (!_isEmpty(json) && _isObjectLike(json)) {
        return {
          data: parseFromJson ? parseFromJson(json) : json,
          parseError: false
        };
      } else if (!loading && data) {
        nextParseError = true;
      }
    } catch (error) {
      nextParseError = true;
    }

    return {
      data: undefined,
      parseError: nextParseError
    };
  }, [type, data, parseFromJson, loading, json, raw]);

  const diagnostics = useMemo(() => {
    if (!__DEV__ || queryError || loading) return;
    if (issues) return issues;
    if (type === 'html') return inspect(text, html, path);
    return inspectJson(path, raw, parseError, rule, validate);
  }, [queryError, loading, issues, type, html, path, raw, parseError, rule, validate]);
  useConfigurationDiagnostics(
    contentSource(name, type, refreshTime, skip),
    diagnostics,
    deferDiagnostics
  );

  return {
    data: publicFileData,
    error: parseError || !!queryError,
    // add the extra condition to avoid weird rendering states, where `loading` is false, but the
    // `publicFileData` is not yet set. this way we can safely manipulate `data` and then update the
    // `publicFileData` with it, after the query has finished loading.
    loading: loading || (publicFileData === undefined && !parseError && !queryError && !skip),
    refetch: refetchCallback
  };
};
