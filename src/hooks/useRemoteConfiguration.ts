import { useEffect, useRef } from 'react';
import { useApolloClient } from 'react-apollo';
import { AppState, DeviceEventEmitter } from 'react-native';

import appJson from '../../app.json';
import { auth } from '../auth';
import type { RefreshPolicy } from '../jsonValidation/globalSettings';
import { GET_PUBLIC_JSON_FILE } from '../queries/publicJsonFiles';

import { HOME_MANUAL_REFRESH_EVENT } from './HomeRefresh';

type Apply = (content: unknown, isCurrent: () => boolean) => Promise<void>;

export const useRemoteConfiguration = (
  policy: RefreshPolicy | undefined,
  online: boolean,
  apply: Apply
) => {
  const client = useApolloClient();
  const connection = useRef<'legacy' | 'online' | 'offline'>('legacy');
  const { refreshOnAppForeground, refreshOnHomeRefresh, refreshIntervalMinutes } = policy ?? {};

  const enabled = !!(refreshOnAppForeground || refreshOnHomeRefresh || refreshIntervalMinutes);

  useEffect(() => {
    // Legacy instances still authenticate in prepare(). Once managed, the session owns
    // reconnect authentication even if a live update later disables settings refresh.
    if (!enabled && connection.current === 'legacy') return;
    if (!online) {
      connection.current = 'offline';
      return;
    }
    if (connection.current === 'legacy') connection.current = 'online';
    if (!enabled && connection.current === 'online') return;

    let active = (AppState.currentState ?? 'active') === 'active';
    let disposed = false;
    let request: AbortController | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;

    const fetchSettings = async (signal: AbortSignal, isCurrent: () => boolean) => {
      if (!enabled) return;
      // Never let an unvalidated response replace the persisted Apollo cache.
      const result = await client.query({
        query: GET_PUBLIC_JSON_FILE,
        variables: { name: 'globalSettings', version: appJson.expo.version },
        fetchPolicy: 'no-cache',
        context: { fetchOptions: { signal } }
      });
      if (isCurrent() && !result.errors?.length) {
        await apply(result.data?.publicJsonFile?.content, isCurrent);
      }
    };

    const refresh = async () => {
      if (!active || disposed || request) return;
      const controller = new AbortController();
      request = controller;
      const isCurrent = () => !disposed && !controller.signal.aborted;
      try {
        if (connection.current === 'offline') {
          await auth();
          if (!isCurrent()) return;
          connection.current = 'online';
        }
        await fetchSettings(controller.signal, isCurrent);
      } catch {
        if (isCurrent())
          console.warn('Could not refresh globalSettings. Keeping previous settings.');
      } finally {
        if (request === controller) request = undefined;
      }
    };

    const pause = () => {
      clearInterval(timer);
      request?.abort();
      request = undefined;
    };
    const resume = (foreground: boolean) => {
      if (refreshIntervalMinutes) timer = setInterval(refresh, refreshIntervalMinutes * 60000);
      if (connection.current === 'offline' || (foreground && refreshOnAppForeground))
        void refresh();
    };

    const state = AppState.addEventListener('change', (nextState) => {
      const nextActive = nextState === 'active';
      if (active === nextActive) return;
      active = nextActive;
      if (active) resume(true);
      else pause();
    });
    const home = refreshOnHomeRefresh
      ? DeviceEventEmitter.addListener(HOME_MANUAL_REFRESH_EVENT, refresh)
      : undefined;

    if (active) resume(false);
    return () => {
      disposed = true;
      pause();
      state.remove();
      home?.remove();
    };
  }, [
    apply,
    client,
    enabled,
    online,
    refreshIntervalMinutes,
    refreshOnAppForeground,
    refreshOnHomeRefresh
  ]);
};
