import { texts } from '../config/texts';

type Message = { fromAge: number; body: string };

export const defaultGiftSeriesConfig = {
  contentName: 'giftSeriesContent',
  maxAge: 18,
  intervalYears: 2,
  leadDays: 14,
  hour: 9,
  notificationTitle: texts.giftSeries.notificationTitle,
  messages: [] as Message[]
};

export type GiftSeriesConfig = typeof defaultGiftSeriesConfig;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const integerInRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

const textOr = (value: unknown, fallback: string) =>
  typeof value === 'string' && value.trim() ? value.trim() : fallback;

const numberOr = (value: unknown, min: number, max: number, fallback: number) =>
  integerInRange(value, min, max) ? value : fallback;

const readMessages = (value: unknown): Message[] => {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((entry: unknown) => {
      if (!isObject(entry) || !integerInRange(entry.fromAge, 1, 18)) return [];
      const body = textOr(entry.body, '');
      return body ? [{ fromAge: entry.fromAge, body }] : [];
    })
    .sort((a, b) => b.fromAge - a.fromAge);
};

export const getGiftSeriesConfig = (value: unknown): GiftSeriesConfig | null => {
  if (!isObject(value) || value.enabled !== true) return null;
  const defaults = defaultGiftSeriesConfig;
  return {
    contentName: textOr(value.contentName, defaults.contentName),
    maxAge: numberOr(value.maxAge, 1, 18, defaults.maxAge),
    intervalYears: numberOr(value.intervalYears, 1, 18, defaults.intervalYears),
    leadDays: numberOr(value.leadDays, 0, 365, defaults.leadDays),
    hour: numberOr(value.hour, 0, 23, defaults.hour),
    notificationTitle: textOr(value.notificationTitle, defaults.notificationTitle),
    messages: readMessages(value.messages)
  };
};
