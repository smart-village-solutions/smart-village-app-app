import { useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';

import { GIFT_SERIES_REFRESHED } from './GiftSeriesRuntime';
import { refreshGiftSeries } from './reminders';

export const useGiftSeriesState = () => {
  const [state, setState] = useState();
  const [storageError, setStorageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  useEffect(() => {
    let active = true;
    const update = (result) => {
      if (active) {
        if (result) setState(result);
        setStorageError(!result);
      }
    };
    const subscription = DeviceEventEmitter.addListener(GIFT_SERIES_REFRESHED, update);
    void refreshGiftSeries().then(update, () => update(undefined));
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const run = async (operation) => {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    try {
      const result = await operation();
      DeviceEventEmitter.emit(GIFT_SERIES_REFRESHED, result);
      return true;
    } catch {
      setStorageError(true);
      return false;
    } finally {
      setBusy(false);
      working.current = false;
    }
  };

  const retry = () => run(refreshGiftSeries);
  return { state, storageError, busy, run, retry };
};
