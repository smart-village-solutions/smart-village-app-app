import { Platform } from 'react-native';

import { getEventRecordCalendarDates } from '../../src/helpers/eventRecordCalendar';

describe('event record calendar dates', () => {
  const dateFrom = '2030-03-30';
  const platform = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: platform });
  });

  it.each(['ios', 'android'])('includes the last day of an all-day range on %s', (os) => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
    const midnight = (day: number) =>
      (os === 'ios' ? new Date(2030, 2, day) : new Date(Date.UTC(2030, 2, day))).toISOString();

    expect(getEventRecordCalendarDates({ dateFrom })).toEqual({
      allDay: true,
      startDatetime: midnight(30),
      endDatetime: midnight(31)
    });
    expect(getEventRecordCalendarDates({ dateFrom, dateTo: '2030-03-31' })?.endDatetime).toBe(
      midnight(32)
    );
  });

  it('defaults to one hour when only a start time is available', () => {
    expect(getEventRecordCalendarDates({ dateFrom, timeFrom: '23:30 Uhr' })).toEqual({
      allDay: false,
      startDatetime: new Date(2030, 2, 30, 23, 30).toISOString(),
      endDatetime: new Date(2030, 2, 31, 0, 30).toISOString()
    });
  });

  it('normalizes spacing and case around Uhr without treating a bare suffix as all-day', () => {
    const padding = ' '.repeat(10000);
    expect(
      getEventRecordCalendarDates({ dateFrom, timeFrom: ` 09:00${padding}uHR  ` })?.startDatetime
    ).toBe(new Date(2030, 2, 30, 9).toISOString());
    expect(getEventRecordCalendarDates({ dateFrom, timeFrom: `09:00${padding}x` })).toBeUndefined();
    expect(getEventRecordCalendarDates({ dateFrom, timeFrom: ' Uhr' })).toBeUndefined();
  });

  it('uses an explicit end date for overnight events', () => {
    expect(
      getEventRecordCalendarDates({
        dateFrom,
        dateTo: '2030-03-31',
        timeFrom: '22:00:00',
        timeTo: '1:30'
      })?.endDatetime
    ).toBe(new Date(2030, 2, 31, 1, 30).toISOString());
  });

  it.each([
    {},
    { dateFrom: '2030-02-30' },
    { dateFrom, dateTo: '2030-03-29' },
    { dateFrom, timeTo: '10:00' },
    { dateFrom, timeFrom: '09:61' },
    { dateFrom, timeFrom: '12:00', timeTo: 'invalid' },
    { dateFrom, timeFrom: '12:00', timeTo: '12:00' },
    { dateFrom, timeFrom: '12:00', timeTo: '11:00' }
  ])('rejects incomplete or invalid appointments (%j)', (appointment) => {
    expect(getEventRecordCalendarDates(appointment)).toBeUndefined();
  });
});
