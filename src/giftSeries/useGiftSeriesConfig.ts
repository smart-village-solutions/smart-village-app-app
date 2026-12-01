import { useContext, useMemo } from 'react';

import { SettingsContext } from '../SettingsProvider';

import { getGiftSeriesConfig } from './settings';

export const useGiftSeriesConfig = () => {
  const { globalSettings } = useContext(SettingsContext);
  const settings = (globalSettings.settings as Record<string, unknown>)?.giftSeries;
  return useMemo(() => getGiftSeriesConfig(settings), [settings]);
};
