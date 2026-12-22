import { formatWasteReminderTime } from '../helpers/wasteReminderTimeHelper';

export const WASTE_REMINDER_MAX_LOCAL_NOTIFICATIONS = 50;

type WastePickUpTime = {
  pickupDate?: string;
};

export type WasteLocationTypeReminderData = {
  pickUpTimes?: WastePickUpTime[];
  wasteType?: string;
};

export type WasteReminderOccurrence = {
  id: string;
  pickupDates: string[];
  pickupDatesByType?: Record<string, string[]>;
  reminderAt: Date;
  wasteTypes: string[];
};

export type WasteReminderRegistration = {
  leadDays: number;
  slotId: string;
  storeId?: number | string;
  time: string;
  typeKey: string;
};

export const WASTE_REMINDER_SCHEDULE_REASONS = [
  'has-reminders',
  'no-active-types',
  'no-matching-waste-types',
  'no-pickup-dates',
  'no-future-reminders'
] as const;

export type WasteReminderScheduleReason = (typeof WASTE_REMINDER_SCHEDULE_REASONS)[number];

export type WasteReminderSchedule = {
  queuedDates: { identifier: string; when: number }[];
  hasMoreReminders: boolean;
  localCoverageUntil?: Date;
  reason: WasteReminderScheduleReason;
  reminders: WasteReminderOccurrence[];
};

type BuildWasteReminderScheduleParams = {
  activeReminderRegistrations?: WasteReminderRegistration[];
  maxNotifications?: number;
  now?: Date;
  onDayBefore?: boolean;
  reminderTime?: Date;
  selectedTypeKeys?: string[];
  wasteLocationTypes?: WasteLocationTypeReminderData[];
};

export const buildWasteReminderSchedule = ({
  activeReminderRegistrations,
  maxNotifications = WASTE_REMINDER_MAX_LOCAL_NOTIFICATIONS,
  now = new Date(),
  onDayBefore = true,
  reminderTime,
  selectedTypeKeys = [],
  wasteLocationTypes = []
}: BuildWasteReminderScheduleParams): WasteReminderSchedule => {
  const registrations =
    activeReminderRegistrations ??
    selectedTypeKeys.map((typeKey) => ({
      leadDays: onDayBefore ? 1 : 0,
      slotId: 'default',
      time: formatReminderTime(reminderTime ?? new Date()),
      typeKey
    }));
  const registrationsByType = buildRegistrationsByType(registrations);

  if (registrations.length === 0) {
    return emptySchedule('no-active-types');
  }

  const matchingTypes = wasteLocationTypes.filter(
    ({ wasteType }) => !!wasteType && !!registrationsByType[wasteType]?.length
  );

  if (matchingTypes.length === 0) {
    return emptySchedule('no-matching-waste-types');
  }

  const typesWithPickupDates = new Set(
    matchingTypes
      .filter(({ pickUpTimes = [] }) =>
        pickUpTimes.some(
          ({ pickupDate }) => !!pickupDate && !Number.isNaN(new Date(pickupDate).getTime())
        )
      )
      .map(({ wasteType }) => wasteType)
  );

  const pickupDataIncomplete =
    typesWithPickupDates.size !== Object.keys(registrationsByType).length;

  const pickups = new Map<string, WasteReminderOccurrence>();

  matchingTypes.forEach(({ pickUpTimes = [], wasteType }) => {
    if (!wasteType || !registrationsByType[wasteType]?.length) {
      return;
    }

    pickUpTimes.forEach(({ pickupDate }) => {
      if (!pickupDate || Number.isNaN(new Date(pickupDate).getTime())) {
        return;
      }

      registrationsByType[wasteType].forEach((registration) => {
        const reminderAt = buildReminderDate({
          leadDays: registration.leadDays,
          pickupDate,
          time: registration.time
        });

        // Only duplicate records for the same pickup and trigger share a notification.
        const reminder = createWastePickupReminder(reminderAt, wasteType, pickupDate);
        pickups.set(reminder.id, reminder);
      });
    });
  });

  const calendar = Array.from(pickups.values()).sort(
    (left, right) =>
      left.reminderAt.getTime() - right.reminderAt.getTime() || left.id.localeCompare(right.id)
  );
  // Keep past dates for the shared queue to reconcile delayed native deliveries.
  const allReminders = calendar.filter(({ reminderAt }) => reminderAt > now);
  const reminders = allReminders.slice(0, maxNotifications);
  // The server suppresses all pickups through the inclusive cutoff. Leave a whole
  // timestamp to the server if only some of its notifications would fit locally.
  const firstExcluded = allReminders[reminders.length];
  if (firstExcluded) {
    while (
      reminders[reminders.length - 1]?.reminderAt.getTime() === firstExcluded.reminderAt.getTime()
    ) {
      reminders.pop();
    }
  }

  if (pickupDataIncomplete && !reminders.length) {
    return emptySchedule('no-pickup-dates');
  }

  const completeScheduleReason = reminders.length ? 'has-reminders' : 'no-future-reminders';

  return {
    queuedDates: calendar.map(({ id, reminderAt }) => ({
      identifier: id,
      when: reminderAt.getTime()
    })),
    hasMoreReminders: allReminders.length > reminders.length,
    localCoverageUntil: reminders[reminders.length - 1]?.reminderAt,
    reason: pickupDataIncomplete ? 'no-pickup-dates' : completeScheduleReason,
    reminders
  };
};

const emptySchedule = (reason: WasteReminderScheduleReason): WasteReminderSchedule => ({
  queuedDates: [],
  hasMoreReminders: false,
  reason,
  reminders: []
});

const buildReminderDate = ({
  leadDays,
  pickupDate,
  time
}: {
  leadDays: number;
  pickupDate: string;
  time: string;
}) => {
  const reminderAt = new Date(pickupDate);
  const { hours, minutes } = parseReminderTime(time);

  reminderAt.setHours(hours, minutes, 0, 0);
  reminderAt.setDate(reminderAt.getDate() - Math.max(0, leadDays));

  return reminderAt;
};

const createWastePickupReminder = (
  reminderAt: Date,
  wasteType: string,
  pickupDate: string
): WasteReminderOccurrence => {
  const pickupDates = pickupDate ? [pickupDate] : [];
  return {
    id: `waste:${reminderAt.toISOString()}:${wasteType}:${pickupDate}`,
    reminderAt,
    pickupDates,
    pickupDatesByType: { [wasteType]: pickupDates },
    wasteTypes: [wasteType]
  };
};

const buildRegistrationsByType = (registrations: WasteReminderRegistration[]) =>
  registrations.reduce((acc: Record<string, WasteReminderRegistration[]>, registration) => {
    acc[registration.typeKey] = [...(acc[registration.typeKey] ?? []), registration];

    return acc;
  }, {});

const formatReminderTime = (reminderTime: Date) => formatWasteReminderTime(reminderTime);

const parseReminderTime = (time: string) => {
  const [hours = '0', minutes = '0'] = time.split(':');

  return {
    hours: Number(hours) || 0,
    minutes: Number(minutes) || 0
  };
};
