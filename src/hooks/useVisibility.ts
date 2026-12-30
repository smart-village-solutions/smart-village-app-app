import { use, useMemo, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import appJson from '../../app.json';
import { ProfileContext } from '../ProfileContext';
import { hasSchedule, matchesVisibility, visibilityOf } from '../helpers/visibility';

const MINUTE = 60000;
const subscribers = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let subscription: ReturnType<typeof AppState.addEventListener> | undefined;

const schedule = () => setTimeout(tick, MINUTE - (Date.now() % MINUTE));

const tick = () => {
  clearTimeout(timer);
  subscribers.forEach((notify) => notify());
  if (subscribers.size) timer = schedule();
};

const subscribe = (notify: () => void) => {
  subscribers.add(notify);
  if (subscribers.size === 1) {
    subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
      else clearTimeout(timer);
    });
    timer = schedule();
  }
  return () => {
    subscribers.delete(notify);
    if (!subscribers.size) {
      clearTimeout(timer);
      subscription?.remove();
    }
  };
};

const currentMinute = () => Math.floor(Date.now() / MINUTE);
const noClock = () => 0;
const noSubscription = () => () => {};

// Keep ordinary lists independent of the profile and the shared minute clock.
export const useVisibility = (items?: readonly unknown[]) => {
  const rules = Array.isArray(items) ? items.map(visibilityOf) : [];
  const scheduled = rules.some(hasSchedule);
  const needsSession = rules.some(
    (rule) => rule?.authentication === 'loggedIn' || rule?.authentication === 'loggedOut'
  );
  const profile = needsSession ? use(ProfileContext) : undefined;
  const loggedIn = profile?.isLoading ? undefined : profile?.isLoggedIn;
  const minute = useSyncExternalStore(
    scheduled ? subscribe : noSubscription,
    scheduled ? currentMinute : noClock
  );

  return useMemo(() => {
    const env = {
      now: new Date(minute * MINUTE),
      loggedIn,
      platform: Platform.OS,
      appVersion: appJson.expo.version
    };
    return (item: unknown) => matchesVisibility(visibilityOf(item), env);
  }, [minute, loggedIn]);
};

export const useVisibleItems = <T>(items?: T[]) => {
  const isVisible = useVisibility(items);

  return useMemo(() => {
    if (!Array.isArray(items) || !items.some(visibilityOf)) return items;
    return items.filter((item) => isVisible(item));
  }, [items, isVisible]);
};
