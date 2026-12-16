import type { ImageStyle, TextStyle, ViewStyle } from 'react-native';

import { texts } from '../config/texts';
import type { IconLibrary } from '../IconProvider';
import type { ResolvedThemeMode, ThemeColorPalette } from '../types/Theme';

const variantShortcutColors = {
  paired: 'rgba(255, 255, 255, 0.2)',
  combined: 'rgba(255, 255, 255, 0.18)'
};

export const configurationObject = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

// Remote JSON only overrides known scalar fields with values of the expected type.
const mergeFields = <T extends Record<string, string | boolean | number>>(
  defaults: T,
  value: unknown
): { [K in keyof T]: T[K] extends boolean ? boolean : T[K] } => {
  const source = configurationObject(value);
  return Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [
      key,
      typeof source[key] === typeof fallback ? source[key] : fallback
    ])
  ) as { [K in keyof T]: T[K] extends boolean ? boolean : T[K] };
};

export const KLIMA_TALER_ACTIONS = [
  'main',
  'wallet',
  'map',
  'badges',
  'settings',
  'companion'
] as const;
export type KlimaTalerAction = (typeof KLIMA_TALER_ACTIONS)[number];
export type KlimaTalerWidgetLayout = 'standard' | 'paired' | 'combined';
const defaultTargets: Record<KlimaTalerAction, string> = {
  main: 'provider',
  map: 'map',
  badges: 'badges',
  wallet: 'comingSoon',
  settings: 'comingSoon',
  companion: 'map'
};
const defaultActions: Record<KlimaTalerWidgetLayout, KlimaTalerAction[]> = {
  standard: ['main'],
  paired: ['main', 'map', 'badges'],
  combined: ['main', 'map', 'badges', 'companion']
};
const promoActions: Record<KlimaTalerWidgetLayout, KlimaTalerAction[]> = {
  standard: ['main', 'map'],
  paired: ['main'],
  combined: ['main', 'map', 'companion']
};
export type CardStyles = {
  card: ViewStyle;
  summary: ViewStyle;
  logo: ImageStyle;
  title: TextStyle;
  description: TextStyle;
  balance: TextStyle;
  status: TextStyle;
  actions: ViewStyle;
  button: ViewStyle;
  buttonText: TextStyle;
  shortcut: ViewStyle;
};

const resolveCompanionOptions = (value: unknown) => {
  const companion = configurationObject(value);
  const marketplace = texts.klimaTaler.marketplace;
  const title = typeof companion.title === 'string' ? companion.title : undefined;
  return {
    ...mergeFields(
      { enabled: true, accessibilityLabel: '', iconName: '', iconSet: '', icon: '', svg: '' },
      companion
    ),
    content: companion.content === 'service' ? 'service' : 'vouchers',
    routeName: typeof companion.routeName === 'string' ? companion.routeName.trim() : '',
    params: configurationObject(companion.params),
    texts: mergeFields(
      {
        ...marketplace,
        title: title ?? marketplace.title,
        description: '',
        action: title ?? marketplace.action
      },
      companion.texts
    ),
    colors: configurationObject(companion.colors),
    styles: configurationObject(companion.styles),
    style: configurationObject(companion.style)
  };
};

export const resolveKlimaTalerWidget = (
  additionalProps: unknown,
  colors: ThemeColorPalette,
  title?: string,
  mode: ResolvedThemeMode = 'light'
) => {
  const widget = configurationObject(additionalProps);
  const copy = texts.klimaTaler.card;
  const actions = configurationObject(widget.actions);
  const layout =
    widget.layout === 'paired' || widget.layout === 'combined' ? widget.layout : 'standard';
  const companion = resolveCompanionOptions(widget.companion);
  return {
    layout,
    keepPairedCardsSideBySide: widget.keepPairedCardsSideBySide === true,
    enabled: widget.enabled !== false,
    texts: mergeFields(
      {
        title: title ?? copy.title,
        description: layout === 'paired' ? copy.compactDescription : copy.description,
        balance: title ?? copy.balance,
        opening: texts.klimaTaler.opening,
        unavailableBalance: '–',
        locale: 'de-DE',
        comingSoonTitle: copy.comingSoonTitle,
        comingSoonMessage: copy.comingSoonMessage
      },
      widget.texts
    ),
    statusTexts: mergeFields(texts.klimaTaler.widget, widget.statusTexts),
    companion,
    show: mergeFields(
      { logo: true, title: true, description: true, balance: true, status: true },
      widget.show
    ),
    logo: mergeFields({ uri: '', icon: 'leaf', color: '', size: 64, promoSize: 52 }, widget.logo),
    colors: mergeFields(
      mergeFields(
        {
          background: colors.primary,
          text: colors.onPrimary,
          button: colors.onPrimary,
          buttonText: colors.primary,
          shortcut:
            layout === 'standard' ? colors.lighterPrimaryRgba : variantShortcutColors[layout],
          shortcutIcon: colors.onPrimary
        },
        widget.colors
      ),
      mode === 'dark' ? configurationObject(widget.colors).dark : undefined
    ),
    styles: Object.fromEntries(
      [
        'card',
        'summary',
        'logo',
        'title',
        'description',
        'balance',
        'status',
        'actions',
        'button',
        'buttonText',
        'shortcut'
      ].map((slot) => [slot, configurationObject(configurationObject(widget.styles)[slot])])
    ) as unknown as CardStyles,
    actions: Object.fromEntries(
      KLIMA_TALER_ACTIONS.map((name) => {
        const defaults = {
          main: {
            label: layout === 'standard' ? copy.open : texts.klimaTaler.title,
            promoLabel: copy.discover,
            icon: 'arrow-right'
          },
          wallet: { label: copy.wallet, promoLabel: copy.wallet, icon: 'wallet' },
          map: { label: copy.map, promoLabel: copy.map, icon: 'map-pin' },
          badges: { label: copy.badges, promoLabel: copy.badges, icon: 'medal' },
          settings: { label: copy.settings, promoLabel: copy.settings, icon: 'settings' },
          companion: {
            label: companion.texts.action,
            promoLabel: companion.texts.action,
            icon: ''
          }
        };
        const action = mergeFields(
          {
            ...defaults[name],
            // Preserve explicitly configured shortcuts; unfinished defaults stay hidden.
            enabled:
              defaultActions[layout].includes(name) ||
              actions[name] === true ||
              Object.keys(configurationObject(actions[name])).length > 0,
            showInPromo: promoActions[layout].includes(name),
            target: defaultTargets[name],
            alertTitle: '',
            alertMessage: ''
          },
          actions[name]
        );
        if (actions[name] === false) action.enabled = false;
        return [name, action];
      })
    ) as Record<
      KlimaTalerAction,
      {
        label: string;
        promoLabel: string;
        icon: string;
        enabled: boolean;
        showInPromo: boolean;
        target: string;
        alertTitle: string;
        alertMessage: string;
      }
    >
  };
};
export type KlimaTalerWidgetConfiguration = ReturnType<typeof resolveKlimaTalerWidget>;

type KlimaTalerWidgetColors = Partial<KlimaTalerWidgetConfiguration['colors']> & {
  dark?: Partial<KlimaTalerWidgetConfiguration['colors']>;
};

export type KlimaTalerWidgetOptions = {
  layout?: KlimaTalerWidgetLayout;
  keepPairedCardsSideBySide?: boolean;
  enabled?: boolean;
  companion?: {
    enabled?: boolean;
    content?: 'vouchers' | 'service';
    title?: string;
    accessibilityLabel?: string;
    iconName?: string;
    iconSet?: IconLibrary;
    icon?: string;
    svg?: string;
    routeName?: string;
    params?: Record<string, unknown>;
    texts?: Partial<KlimaTalerWidgetConfiguration['companion']['texts']>;
    colors?: KlimaTalerWidgetColors;
    styles?: Partial<CardStyles>;
    style?: {
      tileStyle?: ViewStyle;
      fontStyle?: TextStyle;
      iconStyle?: ViewStyle & { color?: string; size?: number };
    };
  };
  texts?: Partial<KlimaTalerWidgetConfiguration['texts']>;
  statusTexts?: Partial<KlimaTalerWidgetConfiguration['statusTexts']>;
  show?: Partial<KlimaTalerWidgetConfiguration['show']>;
  logo?: Partial<KlimaTalerWidgetConfiguration['logo']>;
  colors?: KlimaTalerWidgetColors;
  styles?: Partial<CardStyles>;
  actions?: Partial<
    Record<
      KlimaTalerAction,
      boolean | Partial<KlimaTalerWidgetConfiguration['actions'][KlimaTalerAction]>
    >
  >;
};
