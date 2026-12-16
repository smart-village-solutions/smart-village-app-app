import React, { useContext, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View
} from 'react-native';

import { AccessibilityContext } from '../../AccessibilityProvider';
import { Icon } from '../../config/icons/Icon';
import { resolveEffectiveTextScale } from '../../helpers/responsiveGridLayout';
import type { SummaryState } from '../../klimaTaler/createSummary';
import type {
  KlimaTalerAction,
  KlimaTalerWidgetConfiguration
} from '../../klimaTaler/widgetConfiguration';
import { Text } from '../Text';

import {
  balanceLineHeight,
  KlimaTalerPairHeader,
  KlimaTalerPairLayout,
  pairedCardPaddingTop
} from './KlimaTalerPairLayout';

type Props = {
  state: SummaryState;
  opening?: boolean;
  config: KlimaTalerWidgetConfiguration;
  onAction: (action: KlimaTalerAction) => void;
};

export const formatWidgetNumber = (number: number, locale: string) => {
  try {
    return number.toLocaleString(locale);
  } catch {
    return number.toLocaleString('de-DE');
  }
};

const cardActions: Record<KlimaTalerWidgetConfiguration['layout'], KlimaTalerAction[]> = {
  standard: ['main', 'wallet', 'map', 'badges'],
  paired: ['map', 'main', 'badges', 'wallet'],
  combined: ['main', 'companion', 'wallet', 'map', 'badges']
};

export const KlimaTalerCard = ({ state, opening = false, config, onAction }: Props) => {
  const pairLayout = useContext(KlimaTalerPairLayout);
  const promo = state.phase === 'noSession' || state.showPromoWhileLoading === true;
  const actions = cardActions[config.layout];
  const visible = (name: KlimaTalerAction) =>
    config.actions[name].enabled &&
    (!promo || config.actions[name].showInPromo) &&
    (name !== 'companion' ||
      (config.companion.enabled &&
        (config.companion.content !== 'service' || !!config.companion.routeName)));
  const action = (name: KlimaTalerAction) =>
    visible(name) && (
      <CardAction
        key={name}
        name={name}
        config={config}
        accessibilityLabel={name === 'companion' ? config.companion.accessibilityLabel : undefined}
        promo={promo}
        opening={opening}
        onAction={onAction}
      />
    );

  return (
    <View
      style={[
        styles.card,
        config.layout === 'paired' && styles.mediumCard,
        { backgroundColor: config.colors.background },
        config.styles.card,
        pairLayout && pairedCardPaddingTop
      ]}
      testID="klimaTalerCard"
    >
      <View style={styles.header}>
        <CardSummary state={state} config={config} promo={promo} />
        {action('settings')}
      </View>
      <View
        style={[
          styles.actions,
          config.layout === 'paired' && styles.mediumActions,
          config.styles.actions
        ]}
      >
        {actions.map(action)}
      </View>
    </View>
  );
};

const CardLogo = ({ config, promo }: { config: KlimaTalerWidgetConfiguration; promo: boolean }) => {
  const [failedUri, setFailedUri] = useState<string>();
  if (!config.show.logo) return null;
  const compact = config.layout === 'paired';
  const size = promo ? config.logo.promoSize : config.logo.size;
  const logoStyle = [
    styles.logo,
    promo && styles.promoLogo,
    compact && styles.mediumLogo,
    config.styles.logo
  ];
  const uri = config.logo.uri;
  return uri && uri !== failedUri && /^https:\/\//i.test(uri) ? (
    <Image
      accessible={false}
      importantForAccessibility="no"
      source={{ uri }}
      style={logoStyle}
      resizeMode="contain"
      onError={() => setFailedUri(uri)}
    />
  ) : (
    <View
      style={[logoStyle, styles.icon]}
      testID="klimaTalerDefaultIcon"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon.NamedIcon
        name={config.logo.icon}
        size={compact ? Math.min(32, size) : size}
        color={config.logo.color || config.colors.text}
      />
    </View>
  );
};

const balanceSize = (config: KlimaTalerWidgetConfiguration) =>
  config.styles.balance.fontSize ?? (config.layout === 'paired' ? 32 : 46);

const CardSummary = ({
  state,
  config,
  promo
}: Pick<Props, 'state' | 'config'> & { promo: boolean }) => {
  const { textScaleMultiplier } = useContext(AccessibilityContext);
  const { fontScale } = useWindowDimensions();
  const effectiveScale = resolveEffectiveTextScale(fontScale, textScaleMultiplier);
  const largeText = effectiveScale > 1.3;
  const compact = config.layout === 'paired';
  const stacked = largeText || compact;
  return (
    <View style={[styles.summary, stacked && styles.stacked, config.styles.summary]}>
      {(!compact || promo) && <CardLogo config={config} promo={promo} />}
      <View style={[styles.copy, stacked && styles.stackedCopy]}>
        <KlimaTalerPairHeader card="climate">
          <CardTitle config={config} promo={promo} />
        </KlimaTalerPairHeader>
        {promo && config.show.description && (
          <Text
            italic={false}
            style={[styles.description, { color: config.colors.text }, config.styles.description]}
          >
            {config.texts.description}
          </Text>
        )}
        {!promo && <CardBalanceRow state={state} config={config} scale={effectiveScale} />}
      </View>
    </View>
  );
};

const CardTitle = ({ config, promo }: Pick<Props, 'config'> & { promo: boolean }) => {
  if (!config.show.title) return null;
  const balanceVisible = !promo && config.show.balance;
  return (
    <Text
      italic={false}
      accessibilityRole="header"
      accessible={!balanceVisible}
      importantForAccessibility={balanceVisible ? 'no' : 'auto'}
      style={[
        styles.label,
        promo && styles.title,
        { color: config.colors.text },
        config.styles.title
      ]}
    >
      {promo ? config.texts.title : config.texts.balance}
    </Text>
  );
};

const CardBalanceRow = ({
  state,
  config,
  scale
}: Pick<Props, 'state' | 'config'> & { scale: number }) => {
  const [numberWidth, setNumberWidth] = useState(0);
  const pairLayout = useContext(KlimaTalerPairLayout);
  return (
    <View
      style={[
        styles.balanceRow,
        config.layout === 'paired' && styles.mediumBalanceRow,
        pairLayout && styles.pairedBalanceRow
      ]}
    >
      {config.layout === 'paired' && <CardLogo config={config} promo={false} />}
      <View
        style={styles.balanceValue}
        onLayout={({ nativeEvent }) => setNumberWidth(nativeEvent.layout.width)}
      >
        {config.show.balance && (
          <CardBalance
            config={config}
            value={
              state.coins === undefined
                ? config.texts.unavailableBalance
                : formatWidgetNumber(Math.trunc(state.coins), config.texts.locale)
            }
            width={numberWidth}
            scale={scale}
          />
        )}
      </View>
      {config.show.status && <CardStatus state={state} config={config} />}
    </View>
  );
};

const CardStatus = ({ state, config }: Pick<Props, 'state' | 'config'>) => {
  const { isReduceMotionEnabled } = useContext(AccessibilityContext);
  const status = state.stale ? config.statusTexts.stale : config.statusTexts[state.phase];
  const color =
    typeof config.styles.status.color === 'string'
      ? config.styles.status.color
      : config.colors.text;
  // Reserve horizontal space only, keeping the balance width stable during refresh.
  if (!status) return <View style={styles.statusIndicator} />;
  if (state.phase === 'loading') {
    return (
      <View
        style={styles.statusIndicator}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={status}
        accessibilityState={{ busy: true }}
        accessibilityLiveRegion="polite"
      >
        <View
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {isReduceMotionEnabled ? (
            <Icon.NamedIcon name="refresh" size={22} color={color} />
          ) : (
            <ActivityIndicator color={color} size="small" />
          )}
        </View>
      </View>
    );
  }
  return (
    <Pressable
      style={styles.statusIndicator}
      accessibilityRole="button"
      accessibilityLabel={status}
      accessibilityLiveRegion="polite"
      onPress={() => Alert.alert(config.texts.balance, status)}
    >
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon.Info size={22} color={color} />
      </View>
    </Pressable>
  );
};

const CardBalance = ({
  config,
  value,
  width,
  scale
}: {
  config: KlimaTalerWidgetConfiguration;
  value: string;
  width: number;
  scale: number;
}) => {
  const largeText = scale > 1.3;
  const baseSize = balanceSize(config);
  const numberSize =
    width && !largeText
      ? Math.min(baseSize, width / (Math.max(1, value.length) * 0.65 * scale))
      : baseSize;
  return (
    <Text
      italic={false}
      style={[
        styles.coins,
        { color: config.colors.text },
        config.styles.balance,
        { fontSize: numberSize, lineHeight: balanceLineHeight(numberSize) }
      ]}
      numberOfLines={largeText ? undefined : 1}
      adjustsFontSizeToFit={!largeText}
      minimumFontScale={largeText ? 1 : 0.3}
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${config.texts.balance}: ${value}`}
    >
      {value}
    </Text>
  );
};

export const CardAction = ({
  name,
  config,
  promo,
  opening,
  onAction,
  accessibilityLabel
}: Omit<Props, 'state'> & {
  name: KlimaTalerAction;
  promo: boolean;
  accessibilityLabel?: string;
}) => {
  const { isReduceMotionEnabled, isReduceTransparencyEnabled, isHighContrastEnabled } =
    useContext(AccessibilityContext);
  const main = name === 'main';
  const primary = main || name === 'companion';
  const action = config.actions[name];
  const label = promo ? action.promoLabel : action.label;
  const busy = !!opening && ['provider', 'badges'].includes(action.target);
  const spinning = busy && !isReduceMotionEnabled;
  const color = primary ? config.colors.buttonText : config.colors.shortcutIcon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={busy ? config.texts.opening : accessibilityLabel || label}
      accessibilityHint={cardActionHint(name, config)}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={() => onAction(name)}
      style={({ pressed }) => [
        styles.button,
        primary ? primaryButtonStyles(config.layout, name) : styles.shortcut,
        name === 'settings' && styles.settings,
        { backgroundColor: primary ? config.colors.button : config.colors.shortcut },
        primary ? config.styles.button : config.styles.shortcut,
        styles.touchTarget,
        pressed && !(isReduceTransparencyEnabled || isHighContrastEnabled) && styles.pressed
      ]}
    >
      <CardActionContent
        config={config}
        label={label}
        icon={action.icon}
        color={color}
        main={main}
        primary={primary}
        spinning={spinning}
      />
    </Pressable>
  );
};

const cardActionHint = (name: KlimaTalerAction, config: KlimaTalerWidgetConfiguration) => {
  const action = config.actions[name];
  if (name === 'companion' || ['provider', 'map', 'badges'].includes(action.target)) return;
  return action.alertMessage || config.texts.comingSoonMessage;
};

const primaryButtonStyles = (
  layout: KlimaTalerWidgetConfiguration['layout'],
  name: KlimaTalerAction
) => [
  styles.mainButton,
  layout !== 'standard' && styles.variantButton,
  layout === 'paired' && name === 'main' && styles.mediumMainButton
];

const CardActionContent = ({
  config,
  label,
  icon,
  color,
  main,
  primary,
  spinning
}: {
  config: KlimaTalerWidgetConfiguration;
  label: string;
  icon: string;
  color: string;
  main: boolean;
  primary: boolean;
  spinning: boolean;
}) => {
  const showIcon = !primary || (main && config.layout === 'standard');
  return (
    <>
      {primary && (
        <Text
          italic={false}
          style={[
            styles.buttonText,
            buttonTextAlignment[config.layout],
            { color },
            config.styles.buttonText,
            !showIcon && spinning && styles.hiddenButtonContent
          ]}
        >
          {label}
        </Text>
      )}
      <CardActionIcon
        name={icon}
        color={color}
        size={main ? 20 : 22}
        visible={showIcon}
        spinning={spinning}
      />
    </>
  );
};

const CardActionIcon = ({
  name,
  color,
  size,
  visible,
  spinning
}: {
  name: string;
  color: string;
  size: number;
  visible: boolean;
  spinning: boolean;
}) => {
  if (!visible && !spinning) return null;
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={visible ? undefined : styles.buttonSpinner}
    >
      {visible && (
        <View style={spinning && styles.hiddenButtonContent}>
          <Icon.NamedIcon name={name} size={size} color={color} />
        </View>
      )}
      {spinning && (
        <View style={styles.buttonSpinner}>
          <ActivityIndicator color={color} size="small" />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 20, gap: 14, minHeight: 180 },
  mediumCard: {
    flexGrow: 1,
    width: '100%',
    maxWidth: '100%',
    padding: 12,
    gap: 8,
    justifyContent: 'space-between'
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  summary: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 80 },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  stackedCopy: { flex: 0, width: '100%' },
  logo: { width: 72, height: 80 },
  promoLogo: { width: 60, height: 60 },
  mediumLogo: { width: 32, height: 32 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  label: { fontFamily: 'regular', fontSize: 14, lineHeight: 18 },
  title: { fontFamily: 'condbold', fontSize: 21, lineHeight: 25 },
  description: { fontFamily: 'regular', fontSize: 14, lineHeight: 18 },
  coins: { fontFamily: 'bold', fontSize: 46, lineHeight: 54, fontVariant: ['tabular-nums'] },
  balanceRow: { flexDirection: 'row', alignItems: 'center' },
  mediumBalanceRow: { flexWrap: 'wrap', columnGap: 4 },
  pairedBalanceRow: { alignItems: 'flex-start' },
  balanceValue: { flex: 1, minWidth: 0 },
  statusIndicator: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'stretch' },
  mediumActions: { gap: 4 },
  button: {
    borderRadius: 10,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  mainButton: { flexGrow: 1, flexBasis: 130, paddingHorizontal: 12, paddingVertical: 10 },
  variantButton: { flexBasis: 'auto', paddingHorizontal: 8 },
  // Let the label wrap inside the remaining space before moving a shortcut to another row.
  mediumMainButton: { flexBasis: 0, paddingHorizontal: 4 },
  shortcut: { width: 48, minHeight: 48 },
  touchTarget: { minWidth: 48, minHeight: 48 },
  settings: { borderRadius: 22 },
  buttonText: { fontFamily: 'condbold', fontSize: 15, lineHeight: 20, flexShrink: 1 },
  mediumButtonText: { textAlign: 'center' },
  hiddenButtonContent: { opacity: 0 },
  buttonSpinner: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center'
  },
  pressed: { opacity: 0.8 }
});

const buttonTextAlignment = {
  paired: styles.mediumButtonText,
  standard: undefined,
  combined: undefined
};
