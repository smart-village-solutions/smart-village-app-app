import {
  blendColorOverBackground,
  getContrastRatio,
  resolveGrayscaleConfiguration
} from '../helpers/themeHelper';
import type { AccessibilityContextValue } from '../types/Accessibility';
import type { ThemeColorPalette } from '../types/Theme';

import type { CardStyles, KlimaTalerWidgetConfiguration } from './widgetConfiguration';

type Preferences = Pick<
  AccessibilityContextValue,
  'isHighContrastEnabled' | 'isReduceTransparencyEnabled' | 'isGrayscaleEnabled'
>;

const colorPairs = [
  ['background', 'text'],
  ['button', 'buttonText'],
  ['shortcut', 'shortcutIcon']
] as const;

const needsColorFallback = (
  ratio: number | undefined,
  layout: KlimaTalerWidgetConfiguration['layout'],
  preferences: Preferences,
  minimumContrast: number
) => {
  if (preferences.isHighContrastEnabled) return true;
  if (layout !== 'standard') return (ratio ?? 0) < minimumContrast;
  return preferences.isReduceTransparencyEnabled && ratio === undefined;
};

const accessibleStyles = (styles: CardStyles, highContrast: boolean) => {
  const result = { ...styles };
  for (const slot of Object.keys(styles) as (keyof CardStyles)[]) {
    const style = { ...styles[slot], opacity: 1 };
    for (const key of Object.keys(style)) {
      if (!key.toLowerCase().endsWith('color')) continue;
      const value = (style as Record<string, unknown>)[key];
      if (
        highContrast ||
        (typeof value === 'string' && getContrastRatio(value, value) === undefined)
      ) {
        delete (style as Record<string, unknown>)[key];
      }
    }
    Object.assign(result, { [slot]: style });
  }
  return result;
};

const accessibleColors = (
  config: KlimaTalerWidgetConfiguration,
  palette: ThemeColorPalette,
  preferences: Preferences
) => {
  const colors = { ...config.colors };
  const fallback = {
    background: palette.surface,
    text: palette.text,
    button: palette.text,
    buttonText: palette.surface,
    shortcut: palette.surface,
    shortcutIcon: palette.text
  };
  for (const [background, foreground] of colorPairs) {
    const variantShortcut = background === 'shortcut' && config.layout !== 'standard';
    const visibleBackground = variantShortcut
      ? blendColorOverBackground(colors.shortcut, colors.background)
      : colors[background];
    const ratio = visibleBackground && getContrastRatio(colors[foreground], visibleBackground);
    if (needsColorFallback(ratio, config.layout, preferences, variantShortcut ? 3 : 4.5)) {
      colors[background] = fallback[background];
      colors[foreground] = fallback[foreground];
    } else if (preferences.isReduceTransparencyEnabled && visibleBackground) {
      colors[background] = visibleBackground;
    }
  }
  return colors;
};

export const accessibleKlimaTalerConfiguration = (
  config: KlimaTalerWidgetConfiguration,
  palette: ThemeColorPalette,
  preferences: Preferences
): KlimaTalerWidgetConfiguration => {
  const { isHighContrastEnabled, isReduceTransparencyEnabled, isGrayscaleEnabled } = preferences;
  const colors = accessibleColors(config, palette, preferences);
  const styles = { ...config.styles };
  if (isHighContrastEnabled || isReduceTransparencyEnabled) {
    Object.assign(styles, accessibleStyles(styles, isHighContrastEnabled));
    styles.card = { ...styles.card, borderWidth: 1, borderColor: colors.text };
    styles.shortcut = { ...styles.shortcut, borderWidth: 1, borderColor: colors.shortcutIcon };
  }
  const result = {
    ...config,
    colors,
    styles,
    logo: { ...config.logo, color: isHighContrastEnabled ? colors.text : config.logo.color }
  };
  // Only appearance is converted; remotely configured copy and URLs remain intact.
  return isGrayscaleEnabled
    ? {
        ...result,
        colors: resolveGrayscaleConfiguration(colors),
        styles: resolveGrayscaleConfiguration(styles),
        logo: { ...result.logo, color: resolveGrayscaleConfiguration(result.logo.color) }
      }
    : result;
};
