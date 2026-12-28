import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useContext, useEffect } from 'react';
import { Platform } from 'react-native';
import renderer from 'react-test-renderer';

const mockUseColorScheme = jest.fn();
let mockSystemGrayscaleEnabled = false;
let mockSystemOnOffSwitchLabelsEnabled = false;
let mockSetSystemAccessibility;

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockUseColorScheme()
}));

jest.mock('../src/helpers/accessibilityListeners', () => ({
  accessibilityListeners: (setAccessibility) => {
    mockSetSystemAccessibility = setAccessibility;
    setAccessibility((previous) => ({
      ...previous,
      isGrayscaleEnabled: mockSystemGrayscaleEnabled,
      isOnOffSwitchLabelsEnabled: mockSystemOnOffSwitchLabelsEnabled
    }));

    return () => undefined;
  }
}));

import { AccessibilityContext, AccessibilityProvider } from '../src/AccessibilityProvider';
import { lightColors } from '../src/config/colors';
import { SettingsContext } from '../src/SettingsProvider';

let currentAccessibility;

const ContextReader = () => {
  const accessibility = useContext(AccessibilityContext);

  useEffect(() => {
    currentAccessibility = accessibility;
  }, [accessibility]);

  return null;
};

const renderProvider = async (globalSettings) => {
  let tree;

  await renderer.act(async () => {
    tree = renderer.create(
      <SettingsContext.Provider value={{ globalSettings }}>
        <AccessibilityProvider>
          <ContextReader />
        </AccessibilityProvider>
      </SettingsContext.Provider>
    );
  });

  return tree;
};

describe('AccessibilityProvider', () => {
  const originalPlatform = Platform.OS;

  beforeEach(async () => {
    currentAccessibility = undefined;
    mockUseColorScheme.mockReturnValue('light');
    mockSystemGrayscaleEnabled = false;
    mockSystemOnOffSwitchLabelsEnabled = false;
    mockSetSystemAccessibility = undefined;
    await AsyncStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalPlatform });
  });

  it('enables read aloud from the global feature gate without a user preference', async () => {
    await renderProvider({
      settings: {
        accessibility: {
          defaults: { readAloudEnabled: false },
          enabledFeatures: { readAloud: true }
        }
      }
    });

    expect(currentAccessibility.features.readAloud).toBe(true);
    expect(currentAccessibility.isReadAloudEnabled).toBe(true);
  });

  it('resolves system mode and configured palette overrides after hydration', async () => {
    mockUseColorScheme.mockReturnValue('dark');

    await renderProvider({
      settings: {
        accessibility: {
          defaults: { themeMode: 'system' },
          enabledFeatures: { theming: true },
          themePalettes: {
            dark: { border: '#67676F' }
          }
        }
      }
    });

    expect(currentAccessibility.isHydrated).toBe(true);
    expect(currentAccessibility.themeMode).toBe('system');
    expect(currentAccessibility.resolvedThemeMode).toBe('dark');
    expect(currentAccessibility.themeColors.border).toBe('#67676F');
  });

  it('migrates legacy stored preferences with the configured theme default and persists changes', async () => {
    await AsyncStorage.setItem(
      'accessibilityUserSettings',
      JSON.stringify({ boldTextEnabled: true, textScaleLevel: 3 })
    );

    await renderProvider({
      settings: {
        accessibility: {
          defaults: { themeMode: 'dark' },
          enabledFeatures: { boldText: true, textScaling: true, theming: true }
        }
      }
    });

    expect(currentAccessibility.preferences.boldTextEnabled).toBe(true);
    expect(currentAccessibility.preferences.textScaleLevel).toBe(3);
    expect(currentAccessibility.themeMode).toBe('dark');

    await renderer.act(async () => {
      currentAccessibility.setThemeMode('light');
    });

    const storedSettings = JSON.parse(await AsyncStorage.getItem('accessibilityUserSettings'));
    expect(storedSettings.themeMode).toBe('light');
  });

  it('forces the built-in light palette while theming is disabled', async () => {
    await renderProvider({
      settings: {
        accessibility: {
          defaults: { themeMode: 'dark' },
          enabledFeatures: { theming: false },
          themePalettes: {
            light: { border: '#C5C5CC' }
          }
        }
      }
    });

    expect(currentAccessibility.resolvedThemeMode).toBe('light');
    expect(currentAccessibility.themeColors).toBe(lightColors);

    renderer.act(() => {
      currentAccessibility.setThemeMode('dark');
    });

    expect(currentAccessibility.themeMode).toBe('system');
  });

  it.each(['ios', 'android'])('keeps the default palette on %s', async (os) => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
    mockSystemGrayscaleEnabled = true;

    await renderProvider({ settings: {} });

    expect(currentAccessibility.system.isGrayscaleEnabled).toBe(true);
    expect(currentAccessibility.isGrayscaleEnabled).toBe(false);
    expect(currentAccessibility.themeColors).toBe(lightColors);
  });

  it.each(['ios', 'android'])('resolves app grayscale on %s', async (os) => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });

    await renderProvider({
      settings: {
        accessibility: {
          enabledFeatures: { isGrayscaleEnabled: true, theming: true }
        }
      }
    });
    const colorPalette = currentAccessibility.themeColors;

    await renderer.act(async () => {
      currentAccessibility.setPreference('isGrayscaleEnabled', true);
    });

    expect(currentAccessibility.isGrayscaleEnabled).toBe(true);
    const grayscalePrimary = currentAccessibility.themeColors.primary;
    expect(grayscalePrimary).toMatch(/^rgb\((\d+), \1, \1\)$/);

    await renderer.act(async () => {
      currentAccessibility.setPreference('isGrayscaleEnabled', false);
      mockSetSystemAccessibility((previous) => ({ ...previous, isGrayscaleEnabled: true }));
    });

    expect(currentAccessibility.system.isGrayscaleEnabled).toBe(true);
    expect(currentAccessibility.isGrayscaleEnabled).toBe(false);
    expect(currentAccessibility.themeColors.primary).toBe(colorPalette.primary);
  });

  it('follows the iOS On/Off Labels setting until the user creates an app override', async () => {
    mockSystemOnOffSwitchLabelsEnabled = true;

    await renderProvider({
      settings: {
        accessibility: {
          enabledFeatures: { switchLabels: true }
        }
      }
    });

    expect(currentAccessibility.system.isOnOffSwitchLabelsEnabled).toBe(true);
    expect(currentAccessibility.preferences.switchLabelsEnabled).toBeUndefined();
    expect(currentAccessibility.isSwitchLabelsEnabled).toBe(true);

    await renderer.act(async () => {
      currentAccessibility.setPreference('switchLabelsEnabled', false);
    });

    expect(currentAccessibility.preferences.switchLabelsEnabled).toBe(false);
    expect(currentAccessibility.isSwitchLabelsEnabled).toBe(false);

    const storedSettings = JSON.parse(await AsyncStorage.getItem('accessibilityUserSettings'));
    expect(storedSettings.switchLabelsEnabled).toBe(false);
  });

  it('can enable app switch labels without a matching system setting', async () => {
    await renderProvider({
      settings: {
        accessibility: {
          enabledFeatures: { switchLabels: true }
        }
      }
    });

    expect(currentAccessibility.isSwitchLabelsEnabled).toBe(false);

    await renderer.act(async () => {
      currentAccessibility.setPreference('switchLabelsEnabled', true);
    });

    expect(currentAccessibility.isSwitchLabelsEnabled).toBe(true);
  });

  it('enables switch labels from the switchLabels global default alias', async () => {
    await renderProvider({
      settings: {
        accessibility: {
          defaults: { switchLabels: true },
          enabledFeatures: { switchLabels: true }
        }
      }
    });

    expect(currentAccessibility.defaults.switchLabelsEnabled).toBe(true);
    expect(currentAccessibility.isSwitchLabelsEnabled).toBe(true);
  });

  it('reflects a live iOS On/Off Labels change while there is no app override', async () => {
    await renderProvider({
      settings: {
        accessibility: {
          enabledFeatures: { switchLabels: true }
        }
      }
    });

    expect(currentAccessibility.isSwitchLabelsEnabled).toBe(false);

    renderer.act(() => {
      mockSetSystemAccessibility((previous) => ({
        ...previous,
        isOnOffSwitchLabelsEnabled: true
      }));
    });

    expect(currentAccessibility.system.isOnOffSwitchLabelsEnabled).toBe(true);
    expect(currentAccessibility.preferences.switchLabelsEnabled).toBeUndefined();
    expect(currentAccessibility.isSwitchLabelsEnabled).toBe(true);
  });
});
