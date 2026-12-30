import moment from 'moment';

import type { Visibility } from '../types/Visibility';

type Environment = {
  platform: string;
  appVersion: string;
  loggedIn?: boolean;
  now: Date;
};

export const visibilityOf = (item: unknown): Visibility | undefined => {
  if (!item || typeof item !== 'object' || !('visibility' in item)) return;

  const rule = item.visibility;
  if (rule && typeof rule === 'object' && !Array.isArray(rule)) return rule as Visibility;
};

const versionParts = (value: unknown) =>
  typeof value === 'string' && /^\d+(\.\d+){0,2}$/.test(value) ? value.split('.').map(Number) : [];

export const validVisibility = (rule: Visibility) =>
  (rule.enabled === undefined || typeof rule.enabled === 'boolean') &&
  (rule.authentication === undefined ||
    ['all', 'loggedIn', 'loggedOut'].includes(rule.authentication)) &&
  (rule.minAppVersion === undefined || versionParts(rule.minAppVersion).length > 0) &&
  validSchedule(rule) &&
  (rule.platforms === undefined ||
    (Array.isArray(rule.platforms) &&
      rule.platforms.every((value) => value === 'ios' || value === 'android')));

const validSchedule = (rule: Visibility) =>
  [rule.dateStart, rule.dateEnd].every((date) => date === undefined || validDate(date)) &&
  [rule.timeStart, rule.timeEnd].every((time) => time === undefined || validTime(time)) &&
  (rule.weekdays === undefined ||
    (Array.isArray(rule.weekdays) &&
      rule.weekdays.every((value) => Number.isInteger(value) && value >= 1 && value <= 7)));

const meetsMinimum = (version: string, minimum?: string) => {
  const required = versionParts(minimum);
  if (!required.length) return true;
  const actual = versionParts(version);

  for (let index = 0; index < required.length; index++) {
    const part = actual[index] ?? 0;
    if (part !== required[index]) return part > required[index];
  }

  return true;
};

const validTime = (value: unknown) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;

const validDate = (value: unknown) =>
  typeof value === 'string' && moment(value, 'YYYY-MM-DD', true).isValid() ? value : undefined;

export const hasSchedule = (rule?: Visibility) =>
  !!rule &&
  rule.enabled !== false &&
  !!(rule.dateStart || rule.dateEnd || rule.timeStart || rule.timeEnd || rule.weekdays?.length);

const matchesSchedule = (rule: Visibility, now: Date) => {
  const local = moment(now).locale('en');
  const time = local.format('HH:mm');
  const start = validTime(rule.timeStart);
  const end = validTime(rule.timeEnd);
  if (start && end && start > end) {
    // After midnight, the window still belongs to the day it started.
    if (time >= end && time < start) return false;
    if (time < end) local.subtract(1, 'day');
  } else if ((start && time < start) || (end && time >= end)) {
    return false;
  }

  return matchesDay(rule, local);
};

const matchesDay = (rule: Visibility, local: moment.Moment) => {
  const day = local.format('YYYY-MM-DD');
  const start = validDate(rule.dateStart);
  const end = validDate(rule.dateEnd);
  if ((start && day < start) || (end && day > end)) return false;

  const weekdays = Array.isArray(rule.weekdays)
    ? rule.weekdays.filter((value) => Number.isInteger(value) && value >= 1 && value <= 7)
    : [];
  return !weekdays.length || weekdays.includes(local.isoWeekday());
};

const matchesPlatform = (rule: Visibility, platform: string) => {
  const platforms = Array.isArray(rule.platforms)
    ? rule.platforms.filter((value) => value === 'ios' || value === 'android')
    : [];
  return !platforms.length || platforms.some((value) => value === platform);
};

export const matchesVisibility = (rule: Visibility | undefined, env: Environment) => {
  if (!rule) return true;
  if (rule.enabled === false) return false;
  if (rule.authentication === 'loggedIn' && env.loggedIn !== true) return false;
  if (rule.authentication === 'loggedOut' && env.loggedIn !== false) return false;
  if (!meetsMinimum(env.appVersion, rule.minAppVersion)) return false;

  if (!matchesPlatform(rule, env.platform)) return false;

  return !hasSchedule(rule) || matchesSchedule(rule, env.now);
};
