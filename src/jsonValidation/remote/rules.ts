import isPlainObject from 'lodash/isPlainObject';
import { processColor } from 'react-native';

import type { IconLibrary } from '../../IconProvider';
import { validVisibility } from '../../helpers/visibility';

export type JsonObject = Record<string, unknown>;
export type Rule = (value: unknown) => boolean;
export type Fields = Record<string, Rule>;

export const object = (value: unknown): value is JsonObject => isPlainObject(value);
export const text = (value: unknown): value is string => typeof value === 'string';
export const name = (value: unknown) => text(value) && !!value.trim();
export const bool: Rule = (value) => typeof value === 'boolean';
export const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
export const positive = (value: unknown) => finite(value) && value > 0;
export const integer =
  (min = 0, max = Number.MAX_SAFE_INTEGER): Rule =>
  (value) =>
    finite(value) && Number.isSafeInteger(value) && value >= min && value <= max;
export const count = integer();
export const limit = integer(1);
export const id: Rule = (value) => name(value) || count(value);
export const oneOf =
  (...values: string[]): Rule =>
  (value) =>
    text(value) && values.includes(value);
export const either =
  (...rules: Rule[]): Rule =>
  (value) =>
    rules.some((rule) => rule(value));
export const nullable =
  (rule: Rule): Rule =>
  (value) =>
    value === null || rule(value);
export const list =
  (rule: Rule): Rule =>
  (value) =>
    Array.isArray(value) && value.every(rule);
export const strings = list(text);
export const ids = list(id);
export const record =
  (rule: Rule): Rule =>
  (value) =>
    object(value) && Object.values(value).every(rule);

// A municipality may supply just one override. Check known keys without stripping extensions.
export const shape =
  (fields: Fields, required: string[] = []): Rule =>
  (value) =>
    object(value) &&
    required.every((key) => value[key] !== undefined) &&
    Object.keys(fields).every((key) => value[key] === undefined || fields[key](value[key]));

export const themed = (fields: Fields): Rule => {
  const base = shape(fields);
  return (value) => object(value) && base(value) && (value.dark === undefined || base(value.dark));
};

export const visibility: Rule = (value) => object(value) && validVisibility(value);
export const endpoint: Rule = (value) =>
  text(value) && (!value || /^https?:\/\/[^/?#\s]+[^\s]*$/i.test(value));
export const ratio: Rule = (value) => text(value) && /^[1-9]\d*:[1-9]\d*$/.test(value);
export const color: Rule = (value) => value === '' || (text(value) && processColor(value) != null);
export const iconSet = oneOf(
  ...([
    'tabler',
    'ionicons',
    'fontawesome',
    'fontawesome5',
    'fontawesome6',
    'materialicons',
    'materialcommunityicons',
    'simplelineicons'
  ] satisfies IconLibrary[])
);

export const coordinates = shape({
  latitude: (value) => finite(value) && Math.abs(value) <= 90,
  longitude: (value) => finite(value) && Math.abs(value) <= 180,
  lat: (value) => finite(value) && Math.abs(value) <= 90,
  lng: (value) => finite(value) && Math.abs(value) <= 180
});
