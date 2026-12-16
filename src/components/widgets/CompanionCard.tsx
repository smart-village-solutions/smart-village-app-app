import React, { useContext } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { AccessibilityContext } from '../../AccessibilityProvider';
import { Icon } from '../../config/icons/Icon';
import { IconUrl } from '../../config/icons/IconUrl';
import { resolveServiceTileStyle } from '../../helpers/serviceTileStyle';
import { isVoucherCurrentlyAvailable } from '../../helpers/voucherAvailability';
import { useTheme } from '../../hooks/useTheme';
import type { IconLibrary } from '../../IconProvider';
import { accessibleKlimaTalerConfiguration } from '../../klimaTaler/appearance';
import {
  configurationObject,
  resolveKlimaTalerWidget,
  type KlimaTalerWidgetConfiguration
} from '../../klimaTaler/widgetConfiguration';
import { Text } from '../Text';

import { CardAction, formatWidgetNumber } from './KlimaTalerCard';
import {
  balanceLineHeight,
  KlimaTalerPairHeader,
  KlimaTalerPairLayout,
  pairedCardPaddingTop,
  pairedHeaderGap
} from './KlimaTalerPairLayout';
import { useVoucherWidgetData } from './VoucherWidget';

type Props = {
  config: KlimaTalerWidgetConfiguration;
  onPress?: () => void;
};

export const CompanionCard = ({ config, onPress }: Props) => {
  const { colors, mode } = useTheme();
  const accessibility = useContext(AccessibilityContext);
  const pairLayout = useContext(KlimaTalerPairLayout);
  const companion = config.companion;
  const { texts, style, styles: overrides } = companion;
  const appearance = accessibleKlimaTalerConfiguration(
    resolveKlimaTalerWidget(
      {
        layout: 'paired',
        colors: companion.colors,
        styles: {
          ...overrides,
          card: resolveServiceTileStyle({
            itemStyle: configurationObject(style.tileStyle),
            fallbackStyle: configurationObject(overrides.card)
          }),
          title: resolveServiceTileStyle({
            itemStyle: configurationObject(style.fontStyle),
            fallbackStyle: configurationObject(overrides.title)
          })
        },
        actions: { companion: { label: texts.action } }
      },
      colors,
      undefined,
      mode
    ),
    colors,
    accessibility
  );
  const textColor = { color: appearance.colors.text };
  const descriptionStyle = [styles.description, textColor, appearance.styles.description];

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: appearance.colors.background },
        appearance.styles.card,
        pairLayout && styles.alignedCard
      ]}
      testID="klimaTalerCompanionCard"
    >
      <KlimaTalerPairHeader card="marketplace">
        <CompanionCardIcon companion={companion} color={appearance.colors.text} />
        {!!texts.title && (
          <Text
            italic={false}
            accessibilityRole="header"
            style={[styles.title, textColor, appearance.styles.title]}
          >
            {texts.title}
          </Text>
        )}
        {!!texts.description && (
          <Text italic={false} style={descriptionStyle}>
            {texts.description}
          </Text>
        )}
      </KlimaTalerPairHeader>
      {companion.content === 'vouchers' && <VoucherCount config={config} appearance={appearance} />}
      {onPress && (
        <View style={styles.action}>
          <CardAction
            config={appearance}
            name="companion"
            promo={false}
            onAction={onPress}
            accessibilityLabel={companion.accessibilityLabel}
          />
        </View>
      )}
    </View>
  );
};

const CompanionCardIcon = ({
  companion,
  color
}: {
  companion: KlimaTalerWidgetConfiguration['companion'];
  color: string;
}) => {
  const { isHighContrastEnabled, isGrayscaleEnabled, isReduceTransparencyEnabled } =
    useContext(AccessibilityContext);
  const iconStyle = resolveServiceTileStyle({
    itemStyle: configurationObject(companion.style.iconStyle)
  });
  const size = typeof iconStyle.size === 'number' && iconStyle.size > 0 ? iconStyle.size : 28;
  const useThemeColor = isHighContrastEnabled || isGrayscaleEnabled || isReduceTransparencyEnabled;
  const iconColor = !useThemeColor && typeof iconStyle.color === 'string' ? iconStyle.color : color;

  let icon: React.ReactNode;
  if (companion.iconName) {
    icon = (
      <Icon.NamedIcon
        name={companion.iconName}
        iconSet={(companion.iconSet || undefined) as IconLibrary | undefined}
        color={iconColor}
        size={size}
        hasNoHitSlop
      />
    );
  } else if (companion.svg) {
    icon = <IconUrl iconName={companion.svg} color={iconColor} size={size} />;
  } else if (/^https:\/\//i.test(companion.icon)) {
    icon = (
      <Image
        accessible={false}
        source={{ uri: companion.icon }}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
    );
  } else {
    return null;
  }

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {icon}
    </View>
  );
};

const VoucherCount = ({
  config,
  appearance
}: {
  config: KlimaTalerWidgetConfiguration;
  appearance: KlimaTalerWidgetConfiguration;
}) => {
  const { data, loading } = useVoucherWidgetData();
  const pairLayout = useContext(KlimaTalerPairLayout);
  const { texts } = config.companion;
  const count: number | undefined = data?.genericItems?.filter(isVoucherCurrentlyAvailable).length;
  const label = count === 1 ? texts.singularOffer : texts.pluralOffers;
  const status = loading ? texts.loading : texts.unavailable;
  const textColor = { color: appearance.colors.text };
  const formattedCount =
    count === undefined ? undefined : formatWidgetNumber(count, config.texts.locale);
  const fontSize = config.styles.balance.fontSize ?? 32;

  return (
    <View
      accessible
      accessibilityLabel={count === undefined ? status : `${formattedCount} ${label}`}
      accessibilityLiveRegion="polite"
      accessibilityState={{ busy: loading }}
      style={[styles.offer, pairLayout && styles.alignedOffer]}
    >
      {count !== undefined && (
        <Text
          italic={false}
          style={[
            styles.count,
            textColor,
            appearance.styles.balance,
            pairLayout && { fontSize, lineHeight: balanceLineHeight(fontSize) }
          ]}
        >
          {formattedCount}
        </Text>
      )}
      <Text italic={false} style={[styles.description, textColor, appearance.styles.description]}>
        {count === undefined ? status : label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    width: '100%',
    maxWidth: '100%',
    borderRadius: 16,
    padding: 12,
    minHeight: 180,
    gap: 8
  },
  alignedCard: { ...pairedCardPaddingTop, gap: pairedHeaderGap },
  title: { fontFamily: 'condbold', fontSize: 15 },
  offer: { flex: 1, justifyContent: 'center' },
  alignedOffer: { justifyContent: 'flex-start' },
  count: { fontFamily: 'bold', fontSize: 32, fontVariant: ['tabular-nums'] },
  description: { fontFamily: 'regular', fontSize: 14 },
  action: { flexDirection: 'row', marginTop: 'auto' }
});
