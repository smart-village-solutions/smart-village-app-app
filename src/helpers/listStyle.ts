import { StyleSheet, TextStyle, ViewStyle } from 'react-native';

import { normalize } from '../config/normalize';
import type { ThemeColorPalette } from '../types/Theme';

import { getContrastRatio, toGrayscaleColor } from './themeHelper';

type ObjectValue = Record<string, unknown>;
export type ListStyleEnvironment = {
  colors: ThemeColorPalette;
  dark: boolean;
  grayscale: boolean;
  highContrast: boolean;
  bold: boolean;
};

export type ListStyle = {
  containerStyle?: ViewStyle;
  contentContainerStyle?: ViewStyle;
  titleStyle?: TextStyle;
  subtitleStyle?: TextStyle;
  overtitleStyle?: TextStyle;
  imageStyle?: { borderRadius: number };
  iconStyle?: { color: string };
  badgeStyle?: { color: string };
  divider?: { visible?: boolean; color?: string; width?: number };
};

const object = (value: unknown): ObjectValue =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as ObjectValue) : {};

const dimension = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? normalize(value)
    : undefined;

const textSlots = ['titleStyle', 'subtitleStyle', 'overtitleStyle'] as const;
const fonts = new Set([
  'regular',
  'bold',
  'italic',
  'bold-italic',
  'condbold',
  'condbold-italic',
  'condbold-regular'
]);

const layersFor = (
  config: unknown,
  key: string,
  query: string,
  withoutImage: boolean,
  dark: boolean
) => {
  const root = object(config);
  const scoped = object(object(root.queries)[query]);
  const scopes = scoped.enabled === false ? [root] : [root, scoped];
  const layers: ObjectValue[] = [];

  for (const scope of scopes) {
    const base = object(scope[key]);
    for (const layer of withoutImage ? [base, object(base.withoutImage)] : [base]) {
      layers.push(layer);
      if (dark) layers.push(object(layer.dark));
    }
  }

  return layers.reverse();
};

// Only read known fields. An invalid override leaves the next valid layer in effect.
const select = <T>(
  layers: ObjectValue[],
  slot: keyof ListStyle,
  key: string,
  parse: (value: unknown) => T | undefined
) => {
  for (const layer of layers) {
    const value = parse(object(layer[slot])[key]);
    if (value !== undefined) return value;
  }
};

const defined = <T extends object>(fields: T): Partial<T> | undefined => {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);

  return entries.length ? (Object.fromEntries(entries) as Partial<T>) : undefined;
};

const colorParser = (env: ListStyleEnvironment, against?: string) => (value: unknown) => {
  if (
    env.highContrast ||
    typeof value !== 'string' ||
    !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)
  ) {
    return undefined;
  }
  const color = env.grayscale ? String(toGrayscaleColor(value)) : value;
  if (against && (getContrastRatio(color, against) ?? 0) < 4.5) return undefined;

  return color;
};

const foregroundStyle = (color?: string) => (color ? { color } : undefined);
const spacing = (value: unknown) => dimension(value, 0, 32);
const weight = (value: unknown) => (value === 'bold' || value === 'normal' ? value : undefined);
const font = (value: unknown) =>
  typeof value === 'string' && fonts.has(value) ? value : undefined;

export const resolveListStyle = (
  config: unknown,
  listType: string,
  query: string,
  withoutImage: boolean,
  env: ListStyleEnvironment
): ListStyle | undefined => {
  const layers = layersFor(config, listType + 'Style', query, withoutImage, env.dark);
  if (!layers.some((layer) => Object.keys(layer).length)) return undefined;

  const backgroundColor = select(
    layers,
    'containerStyle',
    'backgroundColor',
    colorParser(env, env.colors.text)
  );
  const color = colorParser(env, backgroundColor ?? env.colors.surface);
  const box = (slot: 'containerStyle' | 'contentContainerStyle') => ({
    paddingVertical: select(layers, slot, 'paddingVertical', spacing),
    paddingHorizontal: select(layers, slot, 'paddingHorizontal', spacing),
    borderRadius: select(layers, slot, 'borderRadius', spacing)
  });
  const result: ListStyle = {};
  for (const key of textSlots) {
    const style = defined({
      fontSize: select(layers, key, 'fontSize', (value) => dimension(value, 12, 48)),
      lineHeight: select(layers, key, 'lineHeight', (value) => dimension(value, 14, 80)),
      fontFamily: env.bold ? undefined : select(layers, key, 'fontFamily', font),
      fontWeight: env.bold ? undefined : select(layers, key, 'fontWeight', weight),
      color: select(layers, key, 'color', color)
    });
    if (style) result[key] = style;
  }

  const container = box('containerStyle');
  const compact =
    container.paddingVertical !== undefined ||
    textSlots.some((slot) => result[slot]?.fontSize || result[slot]?.lineHeight);
  const borderRadius = select(layers, 'imageStyle', 'borderRadius', (value) =>
    dimension(value, 0, 64)
  );
  const iconColor = select(layers, 'iconStyle', 'color', color);
  const badgeColor = select(layers, 'badgeStyle', 'color', color);

  return defined({
    ...result,
    containerStyle: defined({ ...container, backgroundColor, minHeight: compact ? 48 : undefined }),
    contentContainerStyle: defined(box('contentContainerStyle')),
    imageStyle: borderRadius !== undefined ? { borderRadius } : undefined,
    iconStyle: foregroundStyle(iconColor),
    badgeStyle: foregroundStyle(badgeColor),
    divider: defined({
      visible: select(layers, 'divider', 'visible', (value) =>
        typeof value === 'boolean' ? value : undefined
      ),
      color: select(layers, 'divider', 'color', colorParser(env)),
      width: select(layers, 'divider', 'width', (value) => dimension(value, 1, 4))
    })
  });
};

export const dividerStyle = (divider?: ListStyle['divider']): ViewStyle | undefined => {
  if (!divider) return undefined;
  return {
    borderBottomWidth: divider.width ?? StyleSheet.hairlineWidth,
    ...(divider.color && { borderBottomColor: divider.color })
  };
};
