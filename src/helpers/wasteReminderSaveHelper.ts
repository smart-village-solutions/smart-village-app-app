import {
  WasteReminderCoverage,
  WasteReminderServerSyncRegistration
} from '../pushNotifications/WasteReminderLocalStorage';

type SaveWasteReminderSettingsParams = {
  disruptionNotificationSettings?: {
    disruption_all_locations: boolean;
    disruption_location: boolean;
  };
  dispatchActiveType: (typeKey: string, value: boolean) => void;
  notificationSettings: Record<string, boolean>;
  saveWasteSettings: (patch: Record<string, unknown>) => Promise<unknown>;
  scheduleLocalReminderSettings: () => Promise<{
    localCoverageUntil?: WasteReminderCoverage;
    reminderSyncRegistrations?: WasteReminderServerSyncRegistration[];
  }>;
  selectedStreetId?: number;
  selectedTypeKeys: string[];
  streetName?: string;
  updateSettings: (
    localCoverageUntil?: WasteReminderCoverage,
    reminderSyncRegistrations?: WasteReminderServerSyncRegistration[]
  ) => Promise<unknown>;
};

export const saveWasteReminderSettings = async ({
  disruptionNotificationSettings,
  dispatchActiveType,
  notificationSettings,
  saveWasteSettings,
  scheduleLocalReminderSettings,
  selectedStreetId,
  selectedTypeKeys,
  streetName,
  updateSettings
}: SaveWasteReminderSettingsParams) => {
  const { reminderSyncRegistrations, localCoverageUntil } = await scheduleLocalReminderSettings();
  await saveWasteSettings({
    streetName,
    streetId: selectedStreetId,
    selectedTypeKeys,
    ...(disruptionNotificationSettings ? { disruptionNotificationSettings } : {})
  });

  Object.entries(notificationSettings).forEach(([typeKey, typeValue]) =>
    dispatchActiveType(typeKey, typeValue)
  );

  await updateSettings(localCoverageUntil, reminderSyncRegistrations);
};
