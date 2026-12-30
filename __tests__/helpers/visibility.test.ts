import { matchesVisibility, visibilityOf } from '../../src/helpers/visibility';
import type { Visibility } from '../../src/types/Visibility';

const env = {
  appVersion: '5.10.0',
  platform: 'ios',
  now: new Date(2026, 11, 25, 10, 30)
};

describe('visibility', () => {
  it.each([null, undefined, 'weather', {}, { visibility: true }, { visibility: {} }])(
    'leaves unconfigured items unchanged: %j',
    (item) => expect(matchesVisibility(visibilityOf(item), env)).toBe(true)
  );

  it('ignores invalid restrictions without disabling a valid one', () => {
    const rule = visibilityOf({
      visibility: {
        dateEnd: '2025-02-29',
        timeStart: '25:70',
        weekdays: [9],
        platforms: 'android',
        minAppVersion: '5.99.invalid',
        authentication: 'invalid',
        enabled: 'false'
      }
    });
    expect(matchesVisibility(rule, env)).toBe(true);
    expect(matchesVisibility({ ...rule, enabled: false }, env)).toBe(false);
  });

  it('combines all restrictions and compares versions numerically', () => {
    const rule: Visibility = {
      enabled: true,
      platforms: ['ios'],
      weekdays: [5],
      dateStart: '2026-12-25',
      dateEnd: '2026-12-25',
      timeStart: '10:30',
      timeEnd: '12:00',
      authentication: 'loggedIn',
      minAppVersion: '5.9.9'
    };
    const session = { ...env, loggedIn: true };
    expect(matchesVisibility(rule, session)).toBe(true);
    expect(matchesVisibility(rule, { ...session, platform: 'android' })).toBe(false);
    expect(matchesVisibility(rule, { ...session, loggedIn: false })).toBe(false);
    expect(matchesVisibility(rule, { ...session, appVersion: '5.9.8' })).toBe(false);
    expect(matchesVisibility(rule, { ...session, appVersion: '5.9.9' })).toBe(true);
    expect(matchesVisibility({ ...rule, weekdays: [6] }, session)).toBe(false);
    expect(matchesVisibility({ ...rule, dateStart: '2026-12-26' }, session)).toBe(false);
    expect(matchesVisibility({ ...rule, dateEnd: '2026-12-24' }, session)).toBe(false);
    expect(matchesVisibility({ ...rule, timeEnd: '10:30' }, session)).toBe(false);
  });

  it.each([
    [25, 21, 59, false],
    [25, 22, 0, true],
    [26, 1, 59, true],
    [26, 2, 0, false],
    [26, 22, 0, false]
  ] as const)(
    'anchors overnight hours to the starting day (%i, %i:%i)',
    (date, hour, minute, expected) => {
      expect(
        matchesVisibility(
          {
            dateStart: '2026-12-25',
            dateEnd: '2026-12-25',
            weekdays: [5],
            timeStart: '22:00',
            timeEnd: '02:00'
          },
          { ...env, now: new Date(2026, 11, date, hour, minute) }
        )
      ).toBe(expected);
    }
  );

  it('uses ISO Sundays and supports one-sided windows', () => {
    const sunday = { ...env, now: new Date(2026, 11, 27, 13, 0) };
    expect(matchesVisibility({ weekdays: [7], timeStart: '13:00' }, sunday)).toBe(true);
    expect(matchesVisibility({ timeEnd: '13:00' }, sunday)).toBe(false);
    expect(matchesVisibility({ timeStart: '13:01' }, sunday)).toBe(false);
  });
});
