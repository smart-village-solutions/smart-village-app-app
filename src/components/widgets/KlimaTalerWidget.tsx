import { useFocusEffect, useNavigation, type NavigationProp } from 'expo-router/react-navigation';
import React, { useCallback, useContext, useState, useSyncExternalStore } from 'react';
import { Alert, AppState, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AccessibilityContext } from '../../AccessibilityProvider';
import { SettingsContext } from '../../SettingsProvider';
import { texts } from '../../config/texts';
import {
  resolveEffectiveTextScale,
  resolveResponsiveGridLayout
} from '../../helpers/responsiveGridLayout';
import { accessibleKlimaTalerConfiguration } from '../../klimaTaler/appearance';
import { useHomeRefresh } from '../../hooks';
import { klimaTalerEntry, openKlimaTaler } from '../../klimaTaler/entry';
import { klimaTalerSummary } from '../../klimaTaler/summary';
import { resolveImportedOffersMap } from '../../klimaTaler/offersConfiguration';
import { QUERY_TYPES } from '../../queries';
import { ScreenName, WidgetProps } from '../../types';
import { useTheme } from '../../hooks/useTheme';
import {
  configurationObject,
  resolveKlimaTalerWidget,
  type KlimaTalerAction
} from '../../klimaTaler/widgetConfiguration';

import { KlimaTalerCard } from './KlimaTalerCard';
import { KlimaTalerPairLayout } from './KlimaTalerPairLayout';
import { CompanionCard } from './CompanionCard';
import { voucherIndexParams } from './VoucherWidget';

export const KlimaTalerWidget = ({ text, additionalProps }: WidgetProps) => {
  const { globalSettings } = useContext(SettingsContext);
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const { colors, mode } = useTheme();
  const accessibility = useContext(AccessibilityContext);
  const config = accessibleKlimaTalerConfiguration(
    resolveKlimaTalerWidget(additionalProps, colors, text, mode),
    colors,
    accessibility
  );
  const openVoucherIndex = () => navigation.navigate(ScreenName.VoucherIndex, voucherIndexParams());
  const openCompanionRoute = () => {
    const { routeName, params } = config.companion;
    if (routeName === ScreenName.KlimaTaler) return void openKlimaTaler();
    navigation.navigate(routeName, params);
  };
  const openLocations = (title: string, initialFilter: 'map' | 'list') => {
    const importedMap = resolveImportedOffersMap(
      configurationObject(globalSettings.settings)['klima-taler']
    );
    if ((importedMap || initialFilter === 'list') && !importedMap?.queryVariables) {
      Alert.alert(texts.klimaTaler.title, texts.klimaTaler.errors.E_CONFIGURATION);
      return;
    }
    navigation.navigate(ScreenName.Index, {
      title,
      query: QUERY_TYPES.POINTS_OF_INTEREST,
      queryVariables: { initialFilter, ...importedMap?.queryVariables },
      skipResourceFilters: true,
      includeKlimaTaler: !importedMap,
      ...(importedMap && { showAllPoiCategories: true })
    });
  };
  const onAction = (name: KlimaTalerAction) => {
    const action = config.actions[name];
    if (!action.enabled) return;
    if (name === 'companion') {
      if (config.companion.routeName) return openCompanionRoute();
      if (action.target === 'vouchers') return openVoucherIndex();
      return openLocations(action.label, action.target === 'list' ? 'list' : 'map');
    }
    if (action.target === 'provider') return void openKlimaTaler();
    if (action.target === 'badges') return void openKlimaTaler('badges');
    if (action.target === 'map') return openLocations(action.label, 'map');
    Alert.alert(
      action.alertTitle || config.texts.comingSoonTitle,
      action.alertMessage || config.texts.comingSoonMessage
    );
  };
  const state = useSyncExternalStore(klimaTalerSummary.subscribe, klimaTalerSummary.getSnapshot);
  const entry = useSyncExternalStore(klimaTalerEntry.subscribe, klimaTalerEntry.getSnapshot);
  const refresh = useCallback((reuse = false) => {
    const phase = klimaTalerEntry.getSnapshot().phase;
    if (AppState.currentState === 'active' && phase !== 'opening' && phase !== 'open')
      return klimaTalerSummary.refresh({ reuse });
    return Promise.resolve();
  }, []);

  useHomeRefresh(useCallback(() => void refresh(), [refresh]));
  useFocusEffect(
    useCallback(() => {
      void refresh(true);
    }, [refresh])
  );

  const card = (
    <KlimaTalerCard
      state={state}
      config={config}
      opening={entry.phase === 'opening'}
      onAction={onAction}
    />
  );
  if (config.layout !== 'paired' || !config.companion.enabled) return card;

  const onVoucherPress = config.companion.content === 'vouchers' ? openVoucherIndex : undefined;
  const onCompanionPress = config.companion.routeName ? openCompanionRoute : onVoucherPress;

  return (
    <KlimaTalerCardPair
      textScaleMultiplier={accessibility.textScaleMultiplier}
      keepSideBySide={config.keepPairedCardsSideBySide}
      alignBalances={
        config.companion.content === 'vouchers' &&
        config.show.balance &&
        state.phase !== 'noSession' &&
        !state.showPromoWhileLoading
      }
      climateCard={card}
      companionCard={<CompanionCard config={config} onPress={onCompanionPress} />}
    />
  );
};

const MEDIUM_CARD_MIN_WIDTH = 144;
const COMPACT_CARD_MIN_WIDTH = 136;
const CARD_GAP = 8;
const MAX_PAIRED_TEXT_SCALE = 1.3;

const KlimaTalerCardPair = ({
  textScaleMultiplier = 1,
  keepSideBySide,
  alignBalances,
  climateCard,
  companionCard
}: {
  textScaleMultiplier?: number;
  keepSideBySide: boolean;
  alignBalances: boolean;
  climateCard: React.ReactNode;
  companionCard: React.ReactNode;
}) => {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [headerHeights, setHeaderHeights] = useState({ climate: 0, marketplace: 0 });
  const scale = resolveEffectiveTextScale(fontScale, textScaleMultiplier);
  const { columns, itemWidth } = resolveResponsiveGridLayout({
    availableWidth: width,
    gap: CARD_GAP,
    itemCount: 2,
    maxColumns: keepSideBySide || scale <= MAX_PAIRED_TEXT_SCALE ? 2 : 1,
    minItemWidth: keepSideBySide ? COMPACT_CARD_MIN_WIDTH : MEDIUM_CARD_MIN_WIDTH,
    textScale: keepSideBySide ? 1 : scale
  });
  const sideBySide = columns === 2;
  // Give both cards the same measured column width when text reflows.
  const columnStyle = sideBySide ? { width: itemWidth } : undefined;
  const pairLayout: React.ContextType<typeof KlimaTalerPairLayout> =
    keepSideBySide && sideBySide && alignBalances
      ? {
          headerHeight: Math.max(headerHeights.climate, headerHeights.marketplace),
          onHeaderLayout: (name, height) => {
            setHeaderHeights((current) =>
              current[name] === height ? current : { ...current, [name]: height }
            );
          }
        }
      : null;

  return (
    <View
      testID="klimaTalerCardPair"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={[styles.pair, sideBySide && styles.sideBySide]}
    >
      <KlimaTalerPairLayout.Provider value={pairLayout}>
        <View style={columnStyle}>{climateCard}</View>
        <View style={columnStyle}>{companionCard}</View>
      </KlimaTalerPairLayout.Provider>
    </View>
  );
};

const styles = StyleSheet.create({
  pair: { gap: CARD_GAP },
  sideBySide: { flexDirection: 'row' }
});
