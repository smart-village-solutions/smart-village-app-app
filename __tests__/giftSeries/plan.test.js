import { giftNotificationPlan, nextBirthday } from '../../src/giftSeries/plan';
import { getGiftSeriesConfig } from '../../src/giftSeries/settings';

const detmold = getGiftSeriesConfig({
  enabled: true,
  messages: [
    { fromAge: 1, body: 'F.I.T. in der Schülerstraße' },
    { fromAge: 12, body: 'PuB.IT in der Schülerstraße' }
  ]
});

const enroll = (birthDate, date) => {
  jest.setSystemTime(new Date(date));
  const now = new Date();
  return {
    id: 'child',
    firstName: 'Ada',
    birthDate,
    firstGiftAge: nextBirthday(birthDate, now).age
  };
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it.each([
  ['2026-06-01T08:59:59', 2],
  ['2026-06-01T09:00:00', 1],
  ['2026-06-01T13:00:00', 1],
  ['2026-06-02T08:00:00', 1],
  ['2026-06-14T20:00:00', 1],
  ['2026-06-15T08:59:59', 1],
  ['2026-06-15T09:00:00', 0],
  ['2026-06-16T10:00:00', 0]
])('keeps only strictly future alerts for the eighteenth birthday at %s', (date, count) => {
  const plan = giftNotificationPlan(enroll('2008-06-15', date), new Date());
  expect(plan).toHaveLength(count);
  if (count) expect(plan[count - 1].date).toEqual(new Date(2026, 5, 15, 9));
});

it('anchors to the next birthday even across year boundaries and changes venue at the gift age', () => {
  const child = enroll('2015-01-07', '2025-12-20T14:30:00');
  const plan = giftNotificationPlan(child, new Date(), detmold);
  expect(plan.map((entry) => entry.date.getFullYear())).toEqual([
    2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032
  ]);
  expect(plan[0].body).toContain('F.I.T. in der Schülerstraße');
  expect(plan[2].body).toContain('PuB.IT in der Schülerstraße');
  expect(plan.every((entry) => entry.title === 'Dein neues Geschenk liegt vor.')).toBe(true);
  const nextYear = new Date(2026, 11, 20);
  expect(nextBirthday(child.birthDate, nextYear).age).toBe(12);
  expect(giftNotificationPlan(child, nextYear, detmold)).toEqual(plan.slice(2));
});

it('starts a newborn at age one and never schedules age nineteen', () => {
  const child = enroll('2026-09-04', '2026-09-04T05:00:00');
  expect(child.firstGiftAge).toBe(1);
  const plan = giftNotificationPlan(child, new Date(), detmold);
  expect(plan).toHaveLength(18);
  expect(plan[0].date).toEqual(new Date(2027, 7, 21, 9));
  expect(plan[17].date).toEqual(new Date(2043, 8, 4, 9));
  expect(giftNotificationPlan(enroll('2004-01-01', '2026-09-04T05:00:00'), new Date())).toEqual([]);
});

it('keeps February 29 in leap years and uses February 28 otherwise', () => {
  const child = enroll('2016-02-29', '2025-05-10T12:00:00');
  const plan = giftNotificationPlan(child, new Date(), detmold);
  expect(plan[1].date).toEqual(new Date(2026, 1, 28, 9));
  expect(plan[3].date).toEqual(new Date(2028, 1, 29, 9));
  expect(plan[3].body).toContain('PuB.IT');
});

it('subtracts fourteen local calendar days across the spring clock change', () => {
  const child = enroll('2008-04-04', '2026-03-10T12:00:00');
  const [advance, birthday] = giftNotificationPlan(child, new Date(), detmold);
  expect(advance.date).toEqual(new Date(2026, 2, 21, 9));
  expect(birthday.date).toEqual(new Date(2026, 3, 4, 9));
});

it('uses another campaign’s cadence, local hour, notice and age-specific copy', () => {
  const child = enroll('2016-06-30', '2026-06-15T08:00:00');
  const config = getGiftSeriesConfig({
    enabled: true,
    maxAge: 12,
    intervalYears: 1,
    leadDays: 3,
    hour: 15,
    notificationTitle: 'Geschenk abholen',
    messages: [
      { fromAge: 12, body: 'Bibliothek' },
      { fromAge: 1, body: 'Rathaus' }
    ]
  });
  const plan = giftNotificationPlan(child, new Date(), config);
  expect(plan.map((entry) => entry.body)).toEqual([
    'Rathaus',
    'Rathaus',
    'Rathaus',
    'Rathaus',
    'Bibliothek',
    'Bibliothek'
  ]);
  expect(plan[0]).toMatchObject({ title: 'Geschenk abholen', date: new Date(2026, 5, 27, 15) });
  expect(plan[5].date).toEqual(new Date(2028, 5, 30, 15));
});

it('uses neutral defaults, rejects invalid settings and avoids duplicate same-day notifications', () => {
  expect(getGiftSeriesConfig(undefined)).toBeNull();
  expect(getGiftSeriesConfig({ enabled: false })).toBeNull();
  const config = getGiftSeriesConfig({
    enabled: true,
    leadDays: 0,
    hour: 24,
    intervalYears: 0,
    maxAge: 19,
    messages: [null, { fromAge: 1, body: ' ' }]
  });
  expect(config).toMatchObject({ hour: 9, intervalYears: 2, maxAge: 18, messages: [] });
  const child = enroll('2008-06-30', '2026-06-01T12:00:00');
  const plan = giftNotificationPlan(child, new Date(), config);
  expect(plan).toHaveLength(1);
  expect(plan[0].body).toContain('Ausgabestelle');
});
