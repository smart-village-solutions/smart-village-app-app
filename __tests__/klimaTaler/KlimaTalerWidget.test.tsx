import { fireEvent, render, within } from '@testing-library/react-native';
import React from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, View } from 'react-native';

import { darkColors, lightColors } from '../../src/config/colors';
import { ThemeContext } from '../../src/ThemeContext';
import { SettingsContext } from '../../src/SettingsProvider';
import { AccessibilityContext } from '../../src/AccessibilityProvider';
import { KlimaTalerWidget } from '../../src/components/widgets/KlimaTalerWidget';
import { openKlimaTaler } from '../../src/klimaTaler/entry';
import type { KlimaTalerWidgetOptions } from '../../src/klimaTaler/widgetConfiguration';
import { SummaryState } from '../../src/klimaTaler/createSummary';

let mockState: SummaryState = { phase: 'loading' };
let mockOpening = false;
let mockVouchers: { quota?: { availableQuantity: number } }[] | undefined;
const mockUseVoucherWidgetData = jest.fn(() => ({
  data: mockVouchers && { genericItems: mockVouchers },
  loading: false
}));
const mockNavigation = { navigate: jest.fn() };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 400, height: 800, scale: 2, fontScale: 1 })
}));
jest.mock('expo-router/react-navigation', () => ({
  useNavigation: () => mockNavigation,
  useFocusEffect: () => undefined
}));
jest.mock('../../src/queries', () => ({
  QUERY_TYPES: { POINTS_OF_INTEREST: 'pointsOfInterest' }
}));
jest.mock('../../src/hooks', () => ({ useHomeRefresh: () => undefined }));
jest.mock('../../src/klimaTaler/summary', () => ({
  klimaTalerSummary: { subscribe: () => () => undefined, getSnapshot: () => mockState }
}));
const mockIdle = { phase: 'idle' };
const mockPending = { phase: 'opening' };
jest.mock('../../src/klimaTaler/entry', () => ({
  openKlimaTaler: jest.fn(),
  klimaTalerEntry: {
    subscribe: () => () => undefined,
    getSnapshot: () => (mockOpening ? mockPending : mockIdle)
  }
}));
jest.mock('../../src/config', () => ({ normalize: (value: number) => value }));
jest.mock('../../src/components/widgets/VoucherWidget', () => ({
  voucherIndexParams: () => ({ query: 'vouchers' }),
  useVoucherWidgetData: () => mockUseVoucherWidgetData()
}));

beforeEach(() => {
  mockOpening = false;
  mockVouchers = undefined;
  jest.clearAllMocks();
});

test.each(['paired', 'combined'] as const)(
  '%s supports a service tile destination and skips the voucher query',
  (layout) => {
    mockState = { phase: 'ready', coins: 42 };
    const screen = render(
      <KlimaTalerWidget
        additionalProps={{
          layout,
          companion: {
            content: 'service',
            title: 'Stadtleben',
            texts: { description: 'Orte entdecken' },
            accessibilityLabel: 'Stadtleben öffnen',
            routeName: 'Index',
            params: { title: 'Stadtleben', query: 'pointsOfInterest' }
          }
        }}
      />
    );
    if (layout === 'paired') expect(screen.getByText('Orte entdecken')).toBeTruthy();
    expect(mockUseVoucherWidgetData).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Stadtleben öffnen' }));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Index', {
      title: 'Stadtleben',
      query: 'pointsOfInterest'
    });
  }
);

test.each(['paired', 'combined'] as const)('%s can hide the companion independently', (layout) => {
  mockState = { phase: 'ready', coins: 42 };
  const screen = render(
    <KlimaTalerWidget additionalProps={{ layout, companion: { enabled: false } }} />
  );
  expect(screen.getByRole('button', { name: 'Klima-Taler' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Marktplatz' })).toBeNull();
  expect(screen.queryByTestId('klimaTalerCompanionCard')).toBeNull();
  expect(mockUseVoucherWidgetData).not.toHaveBeenCalled();
});

test('paired layout adapts onboarding copy and opens the existing voucher index', () => {
  mockState = { phase: 'noSession' };
  mockVouchers = [{}, { quota: { availableQuantity: 0 } }];
  const screen = render(<KlimaTalerWidget additionalProps={{ layout: 'paired' }} />);

  expect(screen.getByText(/Dein Klima-.*Bonus/)).toBeTruthy();
  expect(screen.getByText('Taler sammeln. Vorteile entdecken.')).toBeTruthy();
  expect(screen.getByLabelText('1 aktuelles Angebot')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Abzeichen' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Klima-Taler entdecken' }));
  expect(openKlimaTaler).toHaveBeenCalledWith();
  fireEvent.press(screen.getByRole('button', { name: 'Marktplatz' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('VoucherIndex', { query: 'vouchers' });
});

test('paired cards only sit side by side when space and text scale allow it', () => {
  mockState = { phase: 'ready', coins: 42 };
  const widget = (textScaleMultiplier: number) => (
    <AccessibilityContext.Provider value={{ textScaleMultiplier } as never}>
      <KlimaTalerWidget additionalProps={{ layout: 'paired' }} />
    </AccessibilityContext.Provider>
  );
  const screen = render(widget(1));
  const pair = () => screen.getByTestId('klimaTalerCardPair');
  const columnWidths = () =>
    pair().children.map((column) =>
      typeof column === 'string' ? undefined : StyleSheet.flatten(column.props.style)?.width
    );
  fireEvent(pair(), 'layout', { nativeEvent: { layout: { width: 365 } } });
  expect(pair()).toHaveStyle({ flexDirection: 'row' });
  expect(columnWidths()).toEqual([178.5, 178.5]);
  fireEvent(pair(), 'layout', { nativeEvent: { layout: { width: 270 } } });
  expect(StyleSheet.flatten(pair().props.style).flexDirection).toBeUndefined();
  screen.rerender(widget(1.5));
  fireEvent(pair(), 'layout', { nativeEvent: { layout: { width: 365 } } });
  expect(StyleSheet.flatten(pair().props.style).flexDirection).toBeUndefined();
  expect(columnWidths()).toEqual([undefined, undefined]);

  screen.rerender(widget(0.9));
  expect(pair()).toHaveStyle({ flexDirection: 'row' });
  expect(columnWidths()).toEqual([178.5, 178.5]);
});

test('paired card places the flexible primary action between the two 48-point shortcuts', () => {
  mockState = { phase: 'ready', coins: 42 };
  const screen = render(<KlimaTalerWidget additionalProps={{ layout: 'paired' }} />);
  const actions = screen.getAllByRole('button');
  expect(actions.map(({ props }) => props.accessibilityLabel)).toEqual([
    'Karte',
    'Klima-Taler',
    'Abzeichen',
    'Marktplatz'
  ]);
  expect(actions[1]).toHaveStyle({ flexBasis: 0, flexGrow: 1, minWidth: 48, minHeight: 48 });
  expect(actions[0]).toHaveStyle({ width: 48, minHeight: 48 });
  expect(actions[2]).toHaveStyle({ width: 48, minHeight: 48 });
});

test('compact paired cards share the taller heading and keep two columns at large text sizes', () => {
  mockState = { phase: 'ready', coins: 0 };
  mockVouchers = Array.from({ length: 19 }, () => ({}));
  const screen = render(
    <AccessibilityContext.Provider value={{ textScaleMultiplier: 1.4 } as never}>
      <KlimaTalerWidget additionalProps={{ layout: 'paired', keepPairedCardsSideBySide: true }} />
    </AccessibilityContext.Provider>
  );
  const pair = screen.getByTestId('klimaTalerCardPair');
  fireEvent(pair, 'layout', { nativeEvent: { layout: { width: 294 } } });
  expect(pair).toHaveStyle({ flexDirection: 'row' });

  const climateHeader = screen.getByTestId('climatePairHeader');
  const marketplaceHeader = screen.getByTestId('marketplacePairHeader');
  fireEvent(climateHeader, 'layout', { nativeEvent: { layout: { height: 50 } } });
  fireEvent(marketplaceHeader, 'layout', { nativeEvent: { layout: { height: 29 } } });
  expect(screen.getByTestId('climatePairHeaderSlot')).toHaveStyle({ minHeight: 50 });
  expect(screen.getByTestId('marketplacePairHeaderSlot')).toHaveStyle({ minHeight: 50 });
  fireEvent(climateHeader, 'layout', { nativeEvent: { layout: { height: 22 } } });
  expect(screen.getByTestId('marketplacePairHeaderSlot')).toHaveStyle({ minHeight: 29 });

  const balance = screen.getByLabelText('Deine Klima-Taler: 0');
  const offers = within(screen.getByLabelText('19 aktuelle Angebote')).getByText('19');
  const { lineHeight, fontSize } = StyleSheet.flatten(balance.props.style);
  expect(offers).toHaveStyle({ lineHeight, fontSize });

  fireEvent(pair, 'layout', { nativeEvent: { layout: { width: 270 } } });
  expect(pair).not.toHaveStyle({ flexDirection: 'row' });
  expect(screen.queryByTestId('marketplacePairHeader')).toBeNull();
});

test('combined layout opens the map by default and exposes the provider shortcuts directly', () => {
  mockState = { phase: 'ready', coins: 42 };
  const screen = render(<KlimaTalerWidget additionalProps={{ layout: 'combined' }} />);
  expect(screen.queryByTestId('klimaTalerCompanionCard')).toBeNull();
  expect(screen.getByRole('button', { name: 'Klima-Taler' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Karte' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Abzeichen' })).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Marktplatz' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith(
    'Index',
    expect.objectContaining({ queryVariables: { initialFilter: 'map' }, includeKlimaTaler: true })
  );
});

test('combined layout can open the configured Mainserver places list', () => {
  mockState = { phase: 'ready', coins: 42 };
  const globalSettings = {
    settings: {
      'klima-taler': {
        offers: { source: 'mainserver', categoryId: 42, dataProviderId: 7 }
      }
    }
  };
  const screen = render(
    <SettingsContext.Provider
      value={{ globalSettings } as unknown as React.ContextType<typeof SettingsContext>}
    >
      <KlimaTalerWidget
        additionalProps={{ layout: 'combined', actions: { companion: { target: 'list' } } }}
      />
    </SettingsContext.Provider>
  );
  fireEvent.press(screen.getByRole('button', { name: 'Marktplatz' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith(
    'Index',
    expect.objectContaining({
      queryVariables: { initialFilter: 'list', categoryIds: ['42'] },
      includeKlimaTaler: false
    })
  );
});

test('real zero is prominent, with direct modal entry and no diagnostic labels', () => {
  mockState = { phase: 'ready', coins: 0 };
  const screen = render(<KlimaTalerWidget />);
  expect(screen.getByLabelText('Deine Klima-Taler: 0')).toBeTruthy();
  expect(screen.queryByText(/Anbieterstatistik|Abzeichen/)).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Mein Bereich' }));
  expect(openKlimaTaler).toHaveBeenCalledWith();
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
});

test.each([
  [0.001, '0'],
  [0.999, '0'],
  [1, '1'],
  [1.999, '1'],
  [10.999, '10'],
  [11, '11'],
  [11.001, '11'],
  [12345.999, '12.345']
] as const)('balance %s displays %s without rounding up', (coins, expected) => {
  mockState = { phase: 'ready', coins };
  const screen = render(<KlimaTalerWidget />);
  expect(screen.getByText(expected)).toBeTruthy();
  expect(screen.getByLabelText(`Deine Klima-Taler: ${expected}`)).toBeTruthy();
});

test.each([
  ['en-US', '12,345'],
  ['invalid_locale', '12.345']
])('whole balances preserve formatting for locale %s', (locale, expected) => {
  mockState = { phase: 'error', coins: 12345.999, stale: true };
  const screen = render(<KlimaTalerWidget additionalProps={{ texts: { locale } }} />);
  expect(screen.getByLabelText(`Deine Klima-Taler: ${expected}`)).toBeTruthy();
});

test('a missing session shows the promotional card', () => {
  mockState = { phase: 'noSession' };
  const screen = render(<KlimaTalerWidget />);
  expect(screen.getByText(/Dein Klima-/)).toBeTruthy();
  expect(screen.getByText('Taler sammeln. Vorteile vor Ort entdecken.')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Klima-Taler entdecken' }));
  expect(openKlimaTaler).toHaveBeenCalledWith();
  expect(screen.queryByText('0')).toBeNull();
});

test.each(['loading', 'empty', 'error', 'unsupported'] as const)(
  '%s is not displayed as zero and remains actionable',
  (phase) => {
    mockState = { phase };
    const screen = render(<KlimaTalerWidget />);
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.getByLabelText('Deine Klima-Taler: –')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mein Bereich' })).toBeTruthy();
  }
);

test('opening keeps the card in place and disables repeated taps', () => {
  mockState = { phase: 'loading' };
  mockOpening = true;
  const screen = render(<KlimaTalerWidget />);
  expect(screen.getByTestId('klimaTalerCard')).toBeTruthy();
  const button = screen.getByRole('button', { name: 'Klima-Taler wird geöffnet …' });
  expect(screen.queryByText('Klima-Taler wird geöffnet …')).toBeNull();
  expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  fireEvent.press(button);
  expect(openKlimaTaler).not.toHaveBeenCalled();
});

test.each(['standard', 'paired', 'combined'] as const)(
  '%s keeps the discovery content and action visibility while opening',
  (layout) => {
    mockState = { phase: 'noSession' };
    const widget = () => (
      <KlimaTalerWidget additionalProps={{ layout, actions: { badges: true } }} />
    );
    const screen = render(widget());
    const discovery = screen.getByText(/Dein Klima-.*Bonus/).props.children;

    mockState = { phase: 'loading', showPromoWhileLoading: true };
    mockOpening = true;
    screen.rerender(widget());
    expect(screen.getByText(/Dein Klima-.*Bonus/).props.children).toEqual(discovery);
    expect(screen.queryByText(/Deine Klima-.*Taler/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Abzeichen' })).toBeNull();
    const button = screen.getByRole('button', { name: 'Klima-Taler wird geöffnet …' });
    const indicator = within(button).UNSAFE_getByType(ActivityIndicator);
    expect(indicator.parent).toHaveStyle({ position: 'absolute' });
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });

    mockState = { phase: 'ready', coins: 0 };
    mockOpening = false;
    screen.rerender(widget());
    expect(screen.getByLabelText('Deine Klima-Taler: 0')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Abzeichen' })).toBeTruthy();
  }
);

test('opening the compact balance card keeps the spinner out of the label layout', () => {
  mockState = { phase: 'loading' };
  mockOpening = true;
  const screen = render(
    <KlimaTalerWidget additionalProps={{ layout: 'paired', actions: { badges: false } }} />
  );
  const button = screen.getByRole('button', { name: 'Klima-Taler wird geöffnet …' });

  expect(within(button).getByText(/^Klima-.*Taler$/, { includeHiddenElements: true })).toHaveStyle({
    opacity: 0
  });
  expect(within(button).UNSAFE_getByType(ActivityIndicator).parent).toHaveStyle({
    position: 'absolute'
  });
});

test('refresh uses an inline busy indicator and removes it when the balance is ready', () => {
  mockState = { phase: 'loading' };
  const screen = render(<KlimaTalerWidget />);
  const indicator = screen.getByRole('progressbar', { name: 'Wird geladen …' });
  expect(indicator.props.accessibilityState).toEqual({ busy: true });
  expect(screen.queryByText('Wird geladen …')).toBeNull();
  expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Mein Bereich' }));
  expect(openKlimaTaler).toHaveBeenCalledTimes(1);

  mockState = { phase: 'ready', coins: 0 };
  screen.rerender(<KlimaTalerWidget />);
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.getByLabelText('Deine Klima-Taler: 0')).toBeTruthy();
});

test('stale and error details open on demand without adding a text row', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockState = { phase: 'error', coins: 0, stale: true };
  const screen = render(<KlimaTalerWidget />);
  const info = screen.getByRole('button', { name: 'Zuletzt bestätigte Punkte' });
  expect(info).toHaveStyle({ width: 48, height: 48 });
  expect(screen.queryByText('Zuletzt bestätigte Punkte')).toBeNull();
  fireEvent.press(info);
  expect(alert).toHaveBeenLastCalledWith('Deine Klima-Taler', 'Zuletzt bestätigte Punkte');
  expect(screen.getByLabelText('Deine Klima-Taler: 0')).toBeTruthy();

  mockState = { phase: 'error' };
  screen.rerender(<KlimaTalerWidget />);
  fireEvent.press(screen.getByRole('button', { name: 'Aktualisierung fehlgeschlagen' }));
  expect(alert).toHaveBeenLastCalledWith('Deine Klima-Taler', 'Aktualisierung fehlgeschlagen');
  expect(screen.getByLabelText('Deine Klima-Taler: –')).toBeTruthy();
  screen.rerender(<KlimaTalerWidget additionalProps={{ show: { status: false } }} />);
  expect(screen.queryByRole('button', { name: 'Aktualisierung fehlgeschlagen' })).toBeNull();
  alert.mockRestore();
});

test('reduced motion keeps loading accessible without animating or showing a text row', () => {
  mockState = { phase: 'loading' };
  const screen = render(
    <AccessibilityContext.Provider value={{ isReduceMotionEnabled: true } as never}>
      <KlimaTalerWidget />
    </AccessibilityContext.Provider>
  );
  expect(screen.getByRole('progressbar', { name: 'Wird geladen …' })).toBeTruthy();
  expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  expect(screen.queryByText('Wird geladen …')).toBeNull();
});

test('large text keeps the complete balance accessible in a separate vertical layout', () => {
  mockState = { phase: 'ready', coins: 12345 };
  const screen = render(
    <AccessibilityContext.Provider value={{ textScaleMultiplier: 2 } as never}>
      <KlimaTalerWidget />
    </AccessibilityContext.Provider>
  );
  expect(screen.getByLabelText('Deine Klima-Taler: 12.345')).toBeTruthy();
  const copy = screen.UNSAFE_getAllByType(View).find((view) => view.props.onLayout);
  fireEvent(copy!, 'layout', { nativeEvent: { layout: { width: 248 } } });
  const balance = screen.getByLabelText('Deine Klima-Taler: 12.345');
  expect(balance.props.numberOfLines).toBeUndefined();
  expect(balance.props.adjustsFontSizeToFit).toBe(false);
  expect(StyleSheet.flatten(balance.props.style).fontSize).toBe(92);
});

const configured = (additionalProps: KlimaTalerWidgetOptions) => (
  <KlimaTalerWidget additionalProps={additionalProps} />
);

test('configured map opens the existing POI map and remote settings can hide each action', () => {
  mockState = { phase: 'ready', coins: 0 };
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const screen = render(
    configured({ actions: { wallet: true, map: true, badges: true, settings: true } })
  );
  ['Wallet', 'Karte', 'Abzeichen', 'Einstellungen'].forEach((name) => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
  expect(alert).toHaveBeenCalledTimes(2);
  expect(mockNavigation.navigate).toHaveBeenCalledWith(
    'Index',
    expect.objectContaining({
      query: 'pointsOfInterest',
      title: 'Karte',
      queryVariables: { initialFilter: 'map' },
      skipResourceFilters: true,
      includeKlimaTaler: true
    })
  );
  expect(alert).toHaveBeenLastCalledWith('Bald verfügbar', 'Diese Funktion wird bald ergänzt.');
  expect(openKlimaTaler).toHaveBeenCalledWith('badges');
  screen.rerender(
    configured({
      actions: {
        wallet: false,
        map: { enabled: false },
        badges: false,
        settings: false,
        main: { label: 'Öffnen' }
      }
    })
  );
  expect(screen.queryByRole('button', { name: 'Wallet' })).toBeNull();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  fireEvent.press(screen.getByRole('button', { name: 'Öffnen' }));
  expect(openKlimaTaler).toHaveBeenCalledTimes(2);
  alert.mockRestore();
});

test('uses a standard icon, customer logo, and the standard fallback on image failure', () => {
  mockState = { phase: 'ready', coins: 0 };
  const screen = render(configured({}));
  expect(screen.getByTestId('klimaTalerDefaultIcon', { includeHiddenElements: true })).toBeTruthy();
  screen.rerender(configured({ logo: { uri: 'https://example.org/logo.png' } }));
  expect(screen.queryByTestId('klimaTalerDefaultIcon', { includeHiddenElements: true })).toBeNull();
  fireEvent(screen.UNSAFE_getByType(Image), 'error');
  expect(screen.getByTestId('klimaTalerDefaultIcon', { includeHiddenElements: true })).toBeTruthy();
  screen.rerender(configured({ logo: { uri: 'https://example.org/new.png' } }));
  expect(screen.queryByTestId('klimaTalerDefaultIcon', { includeHiddenElements: true })).toBeNull();
});

test('remote text, visibility, status and styles override defaults without remounting', () => {
  mockState = { phase: 'ready', coins: 0, stale: true };
  const screen = render(
    configured({
      texts: { balance: 'Mein Guthaben' },
      statusTexts: { stale: 'Offline' },
      colors: { background: '#123456' },
      styles: { card: { borderRadius: 24 } },
      show: { logo: false },
      actions: { main: false }
    })
  );
  expect(screen.getByLabelText('Mein Guthaben: 0')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Offline' })).toBeTruthy();
  expect(screen.queryByTestId('klimaTalerDefaultIcon', { includeHiddenElements: true })).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('klimaTalerCard').props.style)).toMatchObject({
    backgroundColor: '#123456',
    borderRadius: 24
  });
  expect(screen.queryByRole('button', { name: 'Mein Bereich' })).toBeNull();
  screen.rerender(configured({ show: { balance: false, status: false } }));
  expect(screen.queryByText('0')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Offline' })).toBeNull();
});

test('theme switching updates the mounted card and its buttons', () => {
  mockState = { phase: 'ready', coins: 25 };
  const themed = (dark: boolean) => (
    <ThemeContext.Provider
      value={{
        colors: dark ? darkColors : lightColors,
        isDark: dark,
        mode: dark ? 'dark' : 'light'
      }}
    >
      <KlimaTalerWidget />
    </ThemeContext.Provider>
  );
  const screen = render(themed(false));
  expect(screen.getByTestId('klimaTalerCard')).toHaveStyle({
    backgroundColor: lightColors.primary
  });
  screen.rerender(themed(true));
  expect(screen.getByTestId('klimaTalerCard')).toHaveStyle({ backgroundColor: darkColors.primary });
  expect(screen.getByLabelText('Deine Klima-Taler: 25')).toHaveStyle({
    color: darkColors.onPrimary
  });
  expect(screen.getByRole('button', { name: 'Mein Bereich' })).toHaveStyle({
    backgroundColor: darkColors.onPrimary
  });
});

test('high contrast overrides branding colors and keeps all actions separately accessible', () => {
  mockState = { phase: 'ready', coins: 25 };
  const screen = render(
    <AccessibilityContext.Provider value={{ isHighContrastEnabled: true } as never}>
      {configured({
        actions: { wallet: true, map: true, badges: true, settings: true },
        styles: {
          card: { backgroundColor: '#ffff00', opacity: 0.2 },
          balance: { color: '#eeeeee' }
        }
      })}
    </AccessibilityContext.Provider>
  );
  expect(screen.getByTestId('klimaTalerCard')).toHaveStyle({
    backgroundColor: lightColors.surface,
    opacity: 1,
    borderColor: lightColors.text
  });
  expect(screen.getByLabelText('Deine Klima-Taler: 25')).toHaveStyle({ color: lightColors.text });
  expect(screen.getAllByRole('button')).toHaveLength(5);
  const shortcut = screen.getByRole('button', { name: 'Wallet' });
  expect(shortcut.props.accessibilityHint).toBe('Diese Funktion wird bald ergänzt.');
  expect(shortcut).toHaveStyle({ minWidth: 48, minHeight: 48 });
});

test('bold text and reduced motion use shared preferences without hiding the busy state', () => {
  mockState = { phase: 'ready', coins: 25 };
  mockOpening = true;
  const screen = render(
    <AccessibilityContext.Provider
      value={{ isBoldTextEnabled: true, isReduceMotionEnabled: true } as never}
    >
      <KlimaTalerWidget />
    </AccessibilityContext.Provider>
  );
  expect(screen.getByLabelText('Deine Klima-Taler: 25')).toHaveStyle({ fontFamily: 'bold' });
  expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Klima-Taler wird geöffnet …' }).props.accessibilityState
  ).toEqual({ busy: true, disabled: true });
});

test('configured dark colors follow live theme changes without affecting the light variant', () => {
  mockState = { phase: 'ready', coins: 25 };
  const themed = (dark: boolean) => (
    <ThemeContext.Provider
      value={{
        colors: dark ? darkColors : lightColors,
        isDark: dark,
        mode: dark ? 'dark' : 'light'
      }}
    >
      {configured({
        colors: {
          background: '#123456',
          text: '#ffffff',
          dark: { background: '#222222', text: '#eeeeee', button: '#444444' }
        }
      })}
    </ThemeContext.Provider>
  );
  const screen = render(themed(false));
  expect(screen.getByTestId('klimaTalerCard')).toHaveStyle({ backgroundColor: '#123456' });
  screen.rerender(themed(true));
  expect(screen.getByTestId('klimaTalerCard')).toHaveStyle({ backgroundColor: '#222222' });
  expect(screen.getByLabelText('Deine Klima-Taler: 25')).toHaveStyle({ color: '#eeeeee' });
  expect(screen.getByRole('button', { name: 'Mein Bereich' })).toHaveStyle({
    backgroundColor: '#444444'
  });
  screen.rerender(themed(false));
  expect(screen.getByTestId('klimaTalerCard')).toHaveStyle({ backgroundColor: '#123456' });
});

test('unconfigured shortcuts stay hidden without inventing badges or redirecting destinations', () => {
  mockState = { phase: 'ready', coins: 42 };
  const screen = render(<KlimaTalerWidget />);
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Mein Bereich' })).toBeTruthy();
  for (const name of ['Wallet', 'Karte', 'Abzeichen', 'Einstellungen']) {
    expect(screen.queryByRole('button', { name })).toBeNull();
  }
});

test('configured Karte is available before onboarding without opening the SDK', () => {
  mockState = { phase: 'noSession' };
  const screen = render(configured({ actions: { map: true } }));
  const map = screen.getByRole('button', { name: 'Karte' });
  expect(map.props.accessibilityHint).toBeUndefined();
  fireEvent.press(map);
  expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
  expect(openKlimaTaler).not.toHaveBeenCalled();
  screen.rerender(configured({ actions: { map: { showInPromo: false } } }));
  expect(screen.queryByRole('button', { name: 'Karte' })).toBeNull();
});

test('imported offers use the normal filtered POI map, with no public API overlay or SDK entry', () => {
  mockState = { phase: 'noSession' };
  const settings = {
    globalSettings: {
      settings: {
        'klima-taler': {
          offers: {
            source: 'mainserver',
            dataProviderId: '601',
            categoryId: '6013'
          }
        }
      }
    }
  } as unknown as React.ContextType<typeof SettingsContext>;
  const screen = render(
    <SettingsContext.Provider value={settings}>
      <KlimaTalerWidget additionalProps={{ actions: { map: true } }} />
    </SettingsContext.Provider>
  );
  fireEvent.press(screen.getByRole('button', { name: 'Karte' }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith(
    'Index',
    expect.objectContaining({
      includeKlimaTaler: false,
      skipResourceFilters: true,
      queryVariables: { initialFilter: 'map', categoryIds: ['6013'] },
      showAllPoiCategories: true
    })
  );
  expect(openKlimaTaler).not.toHaveBeenCalled();
});

test('incomplete imported-map configuration cannot open an unfiltered map', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const settings = {
    globalSettings: {
      settings: {
        'klima-taler': {
          offers: {
            source: 'mainserver',
            categoryId: '6013'
          }
        }
      }
    }
  } as unknown as React.ContextType<typeof SettingsContext>;
  const screen = render(
    <SettingsContext.Provider value={settings}>
      <KlimaTalerWidget additionalProps={{ actions: { map: true } }} />
    </SettingsContext.Provider>
  );
  fireEvent.press(screen.getByRole('button', { name: 'Karte' }));
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalled();
  alert.mockRestore();
});

test('enabled badges open the SDK badge target without adding an SVA route', () => {
  mockState = { phase: 'ready', coins: 42 };
  const screen = render(<KlimaTalerWidget additionalProps={{ actions: { badges: true } }} />);
  const button = screen.getByRole('button', { name: 'Abzeichen' });
  expect(button.props.accessibilityHint).toBeUndefined();
  fireEvent.press(button);
  expect(openKlimaTaler).toHaveBeenCalledWith('badges');
  expect(mockNavigation.navigate).not.toHaveBeenCalled();
  mockOpening = true;
  screen.rerender(<KlimaTalerWidget additionalProps={{ actions: { badges: true } }} />);
  expect(
    screen.getAllByRole('button').every((item) => item.props.accessibilityState.disabled)
  ).toBe(true);
});
