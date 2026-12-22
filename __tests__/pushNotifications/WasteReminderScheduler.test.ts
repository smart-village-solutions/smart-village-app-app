import { buildWasteReminderSchedule } from '../../src/pushNotifications/WasteReminderScheduler';

const wasteLocationTypes = [
  {
    wasteType: 'paper',
    pickUpTimes: [{ pickupDate: '2026-06-10' }, { pickupDate: '2026-07-10' }]
  },
  {
    wasteType: 'organic',
    pickUpTimes: [{ pickupDate: '2026-06-10' }, { pickupDate: '2026-08-10' }]
  },
  {
    wasteType: 'residual',
    pickUpTimes: [{ pickupDate: '2026-06-11' }]
  }
];

describe('buildWasteReminderSchedule', () => {
  it.each([
    ['no-active-types', { selectedTypeKeys: [], wasteLocationTypes }],
    ['no-matching-waste-types', { selectedTypeKeys: ['glass'], wasteLocationTypes }],
    [
      'no-pickup-dates',
      {
        selectedTypeKeys: ['paper'],
        wasteLocationTypes: [{ wasteType: 'paper', pickUpTimes: [{}, { pickupDate: 'invalid' }] }]
      }
    ],
    [
      'no-future-reminders',
      {
        selectedTypeKeys: ['paper'],
        wasteLocationTypes: [{ wasteType: 'paper', pickUpTimes: [{ pickupDate: '2026-01-01' }] }]
      }
    ]
  ])('classifies %s when no reminder can be built', (reason, options) => {
    const schedule = buildWasteReminderSchedule({
      now: new Date('2026-06-01T08:00:00.000+02:00'),
      ...options
    });

    expect(schedule.reminders).toEqual([]);
    expect(schedule.reason).toBe(reason);
  });

  it('builds reminders from multiple active reminder registrations per type', () => {
    const schedule = buildWasteReminderSchedule({
      activeReminderRegistrations: [
        { leadDays: 1, slotId: 'first', time: '09:00', typeKey: 'paper' },
        { leadDays: 7, slotId: 'second', time: '18:00', typeKey: 'paper' },
        { leadDays: 1, slotId: 'first', time: '09:00', typeKey: 'organic' }
      ],
      maxNotifications: 50,
      now: new Date('2026-06-01T08:00:00.000+02:00'),
      wasteLocationTypes
    });

    expect(schedule.reminders[0]).toEqual({
      id: 'waste:2026-06-03T16:00:00.000Z:paper:2026-06-10',
      pickupDates: ['2026-06-10'],
      pickupDatesByType: { paper: ['2026-06-10'] },
      reminderAt: new Date('2026-06-03T18:00:00.000+02:00'),
      wasteTypes: ['paper']
    });
    expect(schedule.reminders.slice(1, 3).map(({ id }) => id)).toEqual([
      'waste:2026-06-09T07:00:00.000Z:organic:2026-06-10',
      'waste:2026-06-09T07:00:00.000Z:paper:2026-06-10'
    ]);
    expect(schedule.reason).toBe('has-reminders');
  });

  it('keeps same-time types separate and deduplicates only identical pickups', () => {
    const schedule = buildWasteReminderSchedule({
      now: new Date('2026-06-08T08:00:00'),
      reminderTime: new Date('2000-01-01T09:00:00'),
      selectedTypeKeys: ['organic', 'paper'],
      wasteLocationTypes: [...wasteLocationTypes, wasteLocationTypes[0]]
    });

    expect(schedule.reminders).toHaveLength(4);
    expect(schedule.reminders.slice(0, 2)).toEqual(
      ['organic', 'paper'].map((type) => ({
        id: expect.stringContaining(`:${type}:2026-06-10`),
        reminderAt: new Date('2026-06-09T09:00:00'),
        pickupDates: ['2026-06-10'],
        pickupDatesByType: { [type]: ['2026-06-10'] },
        wasteTypes: [type]
      }))
    );
  });

  it('separates different pickup dates even for the same type and trigger', () => {
    const schedule = buildWasteReminderSchedule({
      activeReminderRegistrations: [
        { leadDays: 1, slotId: 'first', time: '09:00', typeKey: 'paper' },
        { leadDays: 2, slotId: 'second', time: '09:00', typeKey: 'paper' }
      ],
      now: new Date('2026-06-08T00:00:00'),
      wasteLocationTypes: [
        {
          wasteType: 'paper',
          pickUpTimes: [{ pickupDate: '2026-06-10' }, { pickupDate: '2026-06-11' }]
        }
      ]
    });

    expect(
      schedule.reminders
        .filter(
          ({ reminderAt }) => reminderAt.getTime() === new Date('2026-06-09T09:00:00').getTime()
        )
        .map(({ pickupDates }) => pickupDates)
    ).toEqual([['2026-06-10'], ['2026-06-11']]);
  });

  it('leaves the entire simultaneous group to server fallback across the 50-item cutoff', () => {
    const earlier = Array.from({ length: 49 }, (_, index) => ({
      pickupDate: new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10)
    }));
    const last = { pickupDate: '2026-12-21' };
    const schedule = buildWasteReminderSchedule({
      now: new Date('2026-09-01T00:00:00'),
      reminderTime: new Date('2000-01-01T09:00:00'),
      selectedTypeKeys: ['organic', 'paper'],
      wasteLocationTypes: [
        { wasteType: 'paper', pickUpTimes: [...earlier, last] },
        { wasteType: 'organic', pickUpTimes: [last] }
      ]
    });
    expect(schedule.reminders).toHaveLength(49);
    expect(schedule.hasMoreReminders).toBe(true);
    expect(schedule.localCoverageUntil).toEqual(schedule.reminders[48].reminderAt);
    expect(schedule.localCoverageUntil?.getTime()).toBeLessThan(
      new Date('2026-12-20T09:00:00').getTime()
    );
  });

  it('skips reminders that are not in the future', () => {
    const schedule = buildWasteReminderSchedule({
      maxNotifications: 50,
      now: new Date('2026-06-09T10:00:00.000+02:00'),
      onDayBefore: true,
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      selectedTypeKeys: ['organic', 'paper'],
      wasteLocationTypes
    });

    expect(schedule.reminders.map((reminder) => reminder.pickupDates)).toEqual([
      ['2026-07-10'],
      ['2026-08-10']
    ]);
  });

  it('limits scheduled reminders and reports coverage from the last planned reminder', () => {
    const manyPickups = Array.from({ length: 60 }, (_, index) => {
      const pickupDate = new Date('2026-07-01T00:00:00.000+02:00');
      pickupDate.setDate(pickupDate.getDate() + index);

      return { pickupDate: pickupDate.toISOString().slice(0, 10) };
    });

    const schedule = buildWasteReminderSchedule({
      maxNotifications: 50,
      now: new Date('2026-06-08T08:00:00.000+02:00'),
      onDayBefore: false,
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      selectedTypeKeys: ['paper'],
      wasteLocationTypes: [{ wasteType: 'paper', pickUpTimes: manyPickups }]
    });

    expect(schedule.queuedDates).toHaveLength(manyPickups.length);
    expect(schedule.queuedDates[49]).toEqual({
      identifier: schedule.reminders[49].id,
      when: schedule.reminders[49].reminderAt.getTime()
    });
    expect(schedule.reminders).toHaveLength(50);
    expect(schedule.reminders[49].pickupDates).toEqual([manyPickups[49].pickupDate]);
    expect(schedule.localCoverageUntil).toEqual(schedule.reminders[49].reminderAt);
    expect(schedule.hasMoreReminders).toBe(true);
  });

  it('reports when all reminders fit into the local schedule', () => {
    const schedule = buildWasteReminderSchedule({
      maxNotifications: 50,
      now: new Date('2026-06-08T08:00:00.000+02:00'),
      onDayBefore: false,
      reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
      selectedTypeKeys: ['paper'],
      wasteLocationTypes
    });

    expect(schedule.reminders).toHaveLength(2);
    expect(schedule.hasMoreReminders).toBe(false);
  });
});
