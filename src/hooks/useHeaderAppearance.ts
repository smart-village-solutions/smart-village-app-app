import { useContext } from 'react';

import { AccessibilityContext } from '../AccessibilityProvider';
import { defaultHeaderSettings } from '../config/header';
import { resolveConfiguredHeaderAppearance } from '../helpers/headerAppearance';
import { resolveGrayscaleConfiguration } from '../helpers/themeHelper';
import { SettingsContext } from '../SettingsProvider';
import type { ThemeGlobalSettings } from '../types/Theme';

import { useTheme } from './useTheme';

export const useHeaderAppearance = () => {
  const { globalSettings } = useContext(SettingsContext);
  const { isGrayscaleEnabled } = useContext(AccessibilityContext);
  const { colors, mode } = useTheme();
  const settings = (globalSettings as ThemeGlobalSettings)?.settings;
  const header = settings?.accessibility?.header ?? settings?.header ?? defaultHeaderSettings;
  const appearance = resolveConfiguredHeaderAppearance(colors, header[mode]);

  return isGrayscaleEnabled ? resolveGrayscaleConfiguration(appearance) : appearance;
};
