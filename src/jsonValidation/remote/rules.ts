import isPlainObject from 'lodash/isPlainObject';
import { processColor } from 'react-native';

import type { IconLibrary } from '../../IconProvider';
import { validVisibility } from '../../helpers/visibility';

export type JsonObject = Record<string, unknown>;
// Keep the strict predicate and its structure together so recovery uses the same contract.
export type Rule = ((value: unknown) => boolean) & {
  fields?: Fields;
  required?: string[];
  entry?: (key: string) => Rule;
  item?: Rule;
  alternatives?: Rule[];
  group?: string[];
  unit?: Rule;
  expected?: string;
  preserveIndices?: boolean;
};
export type Fields = Record<string, Rule>;

export const object = (value: unknown): value is JsonObject => isPlainObject(value);
export const text = (value: unknown): value is string => typeof value === 'string';
export const name = (value: unknown) => text(value) && !!value.trim();
export const bool: Rule = (value) => typeof value === 'boolean';
export const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
export const positive = (value: unknown) => finite(value) && value > 0;
export const integer = (min = 0, max = Number.MAX_SAFE_INTEGER): Rule =>
  Object.assign(
    (value: unknown) =>
      finite(value) && Number.isSafeInteger(value) && value >= min && value <= max,
    { expected: max === Number.MAX_SAFE_INTEGER ? `integer ≥ ${min}` : `integer ${min}–${max}` }
  );
export const count = integer();
export const limit = integer(1);
export const id: Rule = (value) => name(value) || count(value);
export const oneOf = (...values: string[]): Rule =>
  Object.assign((value: unknown) => text(value) && values.includes(value), {
    expected: values.join(' | ')
  });
export const either = (...alternatives: Rule[]): Rule =>
  Object.assign((value: unknown) => alternatives.some((rule) => rule(value)), { alternatives });
const isNull = Object.assign((value: unknown) => value === null, { expected: 'null' });
export const nullable = (rule: Rule): Rule => either(rule, isNull);
export const list = (item: Rule, preserveIndices = false): Rule =>
  Object.assign((value: unknown) => Array.isArray(value) && value.every(item), {
    item,
    preserveIndices
  });
export const strings = list(text);
export const ids = list(id);
export const dictionary = (entry: (key: string) => Rule): Rule =>
  Object.assign(
    (value: unknown) =>
      object(value) && Object.entries(value).every(([key, child]) => entry(key)(child)),
    { entry }
  );
export const record = (rule: Rule): Rule => dictionary(() => rule);

// A municipality may supply just one override. Check known keys without stripping extensions.
export const shape = (fields: Fields, required: string[] = [], group: string[] = []): Rule =>
  Object.assign(
    (value: unknown) =>
      object(value) &&
      required.every((key) => value[key] !== undefined) &&
      Object.keys(fields).every((key) => value[key] === undefined || fields[key](value[key])),
    { fields, required, group }
  );

export const refine = (rule: Rule, check: Rule): Rule =>
  Object.assign((value: unknown) => rule(value) && check(value), rule);

// Never mix credentials, coordinate pairs or other interdependent values across versions.
export const atomic = (unit: Rule): Rule =>
  Object.assign((value: unknown) => unit(value), { unit });

export const themed = (fields: Fields): Rule => shape({ ...fields, dark: shape(fields) });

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

export const coordinates = atomic(
  shape({
    latitude: (value) => finite(value) && Math.abs(value) <= 90,
    longitude: (value) => finite(value) && Math.abs(value) <= 180,
    lat: (value) => finite(value) && Math.abs(value) <= 90,
    lng: (value) => finite(value) && Math.abs(value) <= 180
  })
);
