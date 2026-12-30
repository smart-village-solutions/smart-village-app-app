import _isEmpty from 'lodash/isEmpty';
import _isObjectLike from 'lodash/isObjectLike';
import { useCallback, useContext, useEffect, useMemo } from 'react';
import { useQuery } from 'react-apollo';

import appJson from '../../app.json';
import { graphqlFetchPolicy } from '../helpers';
import { NetworkContext } from '../NetworkProvider';
import { SettingsContext } from '../SettingsProvider';
import { refreshPolicy } from '../jsonValidation/globalSettings';
import { ConfigurationIssue, reportIssues } from '../jsonValidation/remote/diagnostics';
import { recover } from '../jsonValidation/remote/recovery';
import { ContentKind, contentRule } from '../jsonValidation/remote/publicJson';
import { getQuery, QUERY_TYPES } from '../queries';

import { useRefreshTime } from './TimeHooks';

type StaticContentArgs<T = unknown> = {
  name: string;
  configKind?: ContentKind;
  refreshTimeKey?: string;
  refreshInterval?: string;
  fetchPolicy?: 'cache-first' | 'cache-only' | 'network-only';
  skip?: boolean;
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

const useContentRule = (type: string, name: string, kind?: ContentKind) => {
  const { globalSettings } = useContext(SettingsContext);
  return type === 'json' && refreshPolicy(globalSettings) ? contentRule(kind ?? name) : undefined;
};

/**
 * Gets static content by type and name. Automatically generates refresh interval, refresh time key and fetch policy if not provided.
 * @param options Options for the query.
 * @returns result error: if there is an error for the query or the parsing; loading: if the query is initializing or loading
 */
export const useStaticContent = <T>({
  configKind,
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

  const validate = useContentRule(type, name, configKind);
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

  // Cache hits bypass the Apollo link. Collect diagnostics without publishing during render.
  const raw = data?.publicJsonFile?.content;
  const { json, issues } = useMemo(() => {
    if (!validate || raw === undefined) return { json: raw };
    const batch: ConfigurationIssue[] | undefined = __DEV__ ? [] : undefined;
    return { json: recover(validate, raw, undefined, configKind ?? name, batch), issues: batch };
  }, [validate, raw, configKind, name]);
  useEffect(() => {
    if (__DEV__ && issues) reportIssues(issues);
  }, [issues]);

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
