import moment from 'moment';

import { texts } from '../config/texts';

import { giftNotificationPrefix } from './keys';
import { defaultGiftSeriesConfig, GiftSeriesConfig } from './settings';

export type GiftReminderTiming = { leadDays?: number; onBirthday?: boolean };

export type GiftSeries = {
  id: string;
  firstName: string;
  birthDate: string;
  firstGiftAge: number;
  timing?: GiftReminderTiming;
};

const dateFormat = 'YYYY-MM-DD';

export const localDateKey = (date: Date) => moment(date).format(dateFormat);
export const parseBirthDate = (value: string) => moment(value, dateFormat, true);

// Moment's calendar-year arithmetic observes February 29 on February 28 in common years.
// Always add to the original birth date so leap years return to February 29.
const birthdayAt = (birthDate: string, age: number, hour: number) =>
  parseBirthDate(birthDate).add(age, 'years').hour(hour);

export const nextBirthday = (birthDate: string, now: Date, hour = defaultGiftSeriesConfig.hour) => {
  const age = Math.max(1, now.getFullYear() - parseBirthDate(birthDate).year());
  const birthday = birthdayAt(birthDate, age, hour);
  // Like the waste calendar, only a strictly future local delivery time is eligible.
  return birthday.isAfter(now)
    ? { age, date: birthday.toDate() }
    : { age: age + 1, date: birthdayAt(birthDate, age + 1, hour).toDate() };
};

export const nextGiftAge = (firstGiftAge: number, upcomingAge: number, intervalYears: number) =>
  firstGiftAge +
  Math.max(0, Math.ceil((upcomingAge - firstGiftAge) / intervalYears)) * intervalYears;

// A series without an override follows the municipality's configured advance notice.
export const giftReminderDays = (
  timing: GiftReminderTiming | undefined,
  config: GiftSeriesConfig
) => {
  const advance = timing?.leadDays ?? config.leadDays;
  return advance > 0 && timing?.onBirthday !== false ? [advance, 0] : [advance];
};

export const matchesGiftReminderTime = (
  child: GiftSeries,
  { age, leadDays, when }: { age: number; leadDays: number; when: number },
  config: GiftSeriesConfig
) => {
  if (!Number.isInteger(age) || age < child.firstGiftAge || age > config.maxAge) return false;
  if ((age - child.firstGiftAge) % config.intervalYears !== 0) return false;
  if (!giftReminderDays(child.timing, config).includes(leadDays)) return false;
  return (
    birthdayAt(child.birthDate, age, config.hour).subtract(leadDays, 'days').valueOf() === when
  );
};

export const giftNotificationPlan = (
  child: GiftSeries,
  now: Date,
  config: GiftSeriesConfig = defaultGiftSeriesConfig
) => {
  const plan = [];
  const upcoming = nextBirthday(child.birthDate, now, config.hour);
  const firstAge = nextGiftAge(child.firstGiftAge, upcoming.age, config.intervalYears);
  const reminderDays = giftReminderDays(child.timing, config);
  for (let age = firstAge; age <= config.maxAge; age += config.intervalYears) {
    const birthday = birthdayAt(child.birthDate, age, config.hour);
    for (const leadDays of reminderDays) {
      const date = birthday.clone().subtract(leadDays, 'days').toDate();
      if (date <= now) continue;
      // Including the local instant lets maintenance detect a time-zone change.
      plan.push({
        identifier: `${giftNotificationPrefix}${child.id}:${age}:${leadDays}:${date.getTime()}`,
        childId: child.id,
        date,
        title: config.notificationTitle,
        body:
          config.messages.find((message) => age >= message.fromAge)?.body ??
          texts.giftSeries.notificationBody
      });
    }
  }
  return plan;
};
