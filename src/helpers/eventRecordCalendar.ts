import moment from 'moment';
import { Platform } from 'react-native';

import type { Address, SVA_Date } from '../types';

import { formatAddressSingleLine } from './addressHelper';
import { removeHtml } from './htmlViewHelper';

type Appointment = Pick<SVA_Date, 'dateFrom' | 'dateTo' | 'timeFrom' | 'timeTo'>;

const parseDateTime = (date: string, time: string) =>
  moment(
    `${date} ${time}`,
    ['YYYY-MM-DD H:mm', 'YYYY-MM-DD HH:mm', 'YYYY-MM-DD H:mm:ss', 'YYYY-MM-DD HH:mm:ss'],
    true
  );

const normalizeTime = (time?: string) =>
  time
    ?.trim()
    .replace(/\sUhr$/i, '')
    .trimEnd();

const calendarRange = (start: moment.Moment, end: moment.Moment, allDay: boolean) => {
  if (!start.isValid() || !end.isValid() || !end.isAfter(start)) return;

  return { allDay, startDatetime: start.toISOString(), endDatetime: end.toISOString() };
};

export const getEventRecordCalendarDates = ({
  dateFrom,
  dateTo,
  timeFrom,
  timeTo
}: Appointment) => {
  if (!dateFrom) return;

  const startTime = normalizeTime(timeFrom);
  const endTime = normalizeTime(timeTo);
  const endDate = dateTo || dateFrom;
  if (!startTime) {
    if (endTime) return;

    // Android calendar intents expect UTC midnight for all-day dates.
    const parseDay = Platform.OS === 'android' ? moment.utc : moment;
    const start = parseDay(dateFrom, 'YYYY-MM-DD', true);
    // The event's last day is inclusive, the calendar's end is exclusive.
    const end = parseDay(endDate, 'YYYY-MM-DD', true).add(1, 'day');

    return calendarRange(start, end, true);
  }

  const start = parseDateTime(dateFrom, startTime);
  const end = parseDateTime(endDate, endTime || startTime);
  if (!endTime) end.add(1, 'hour');

  return calendarRange(start, end, false);
};

export const getEventRecordCalendarDetails = ({
  addresses,
  description
}: {
  addresses?: Address[];
  description?: string;
}) => ({
  description: removeHtml(
    description?.replace(/<\/?(?:p|div|br|li|h[1-6])\b[^>]*>/gi, ' ')
  )?.trim(),
  location: formatAddressSingleLine(addresses?.[0])
});
