import { useEffect, useMemo, useState } from 'react';

import { consts } from '../config';
import { refreshTimeFor } from '../helpers';

export const useRefreshTime = (
  refreshTimeKey: string,
  refreshInterval = consts.REFRESH_INTERVALS.ONCE_A_DAY,
  skip = false
) => {
  const request = useMemo(
    () => (skip ? null : { key: refreshTimeKey, interval: refreshInterval }),
    [refreshTimeKey, refreshInterval, skip]
  );
  const [result, setResult] = useState<{ request: NonNullable<typeof request>; time: number }>();

  useEffect(() => {
    if (!request) return;

    let active = true;
    refreshTimeFor(request.key, request.interval).then((time) => {
      if (active) setResult({ request, time });
    });

    return () => {
      active = false;
    };
  }, [request]);

  return result && result.request === request ? result.time : undefined;
};

// max interval length at which the useInterval hook checks against the input ms
const MAX_INTERVALL = 100;

// updates a timestamp on a set interval
export const useInterval = (ms?: number) => {
  const [timestamp, setTimestamp] = useState(new Date().valueOf());

  useEffect(() => {
    if (!ms) return;

    const id = setInterval(() => {
      const currentTime = new Date().valueOf();

      if (currentTime - timestamp >= ms) {
        setTimestamp(new Date().valueOf());
      }
    }, Math.min(ms, MAX_INTERVALL));

    return () => clearInterval(id);
  }, [ms, setTimestamp, timestamp]);

  return timestamp;
};
