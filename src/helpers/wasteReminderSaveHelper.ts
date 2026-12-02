import {
  WasteReminderCoverage,
  WasteReminderServerSyncRegistration
} from '../pushNotifications/WasteReminderLocalStorage';

type WasteGlobalSettings = Record<string, unknown> & {
  waste?: Record<string, unknown>;
};

type SaveWasteReminderSettingsParams = {
  disruptionNotificationSettings?: {
    disruption_all_locations: boolean;
    disruption_location: boolean;
  };
  dispatchActiveType: (typeKey: string, value: boolean) => void;
  globalSettings: WasteGlobalSettings;
  notificationSettings: Record<string, boolean>;
  persistGlobalSettings: (settings: WasteGlobalSettings) => Promise<unknown>;
  scheduleLocalReminderSettings: () => Promise<{
    localCoverageUntil?: WasteReminderCoverage;
    reminderSyncRegistrations?: WasteReminderServerSyncRegistration[];
  }>;
  selectedStreetId?: number;
  selectedTypeKeys: string[];
  setGlobalSettings: (settings: WasteGlobalSettings) => void;
  streetName?: string;
  updateSettings: (
    localCoverageUntil?: WasteReminderCoverage,
    reminderSyncRegistrations?: WasteReminderServerSyncRegistration[]
  ) => Promise<unknown>;
  waste: Record<string, unknown>;
};

export const saveWasteReminderSettings = async ({
  disruptionNotificationSettings,
  dispatchActiveType,
  globalSettings,
  notificationSettings,
  persistGlobalSettings,
  scheduleLocalReminderSettings,
  selectedStreetId,
  selectedTypeKeys,
  setGlobalSettings,
  streetName,
  updateSettings,
  waste
}: SaveWasteReminderSettingsParams) => {
  const { reminderSyncRegistrations, localCoverageUntil } = await scheduleLocalReminderSettings();
  const nextGlobalSettings = {
    ...globalSettings,
    waste: {
      ...waste,
      streetName,
      streetId: selectedStreetId,
      selectedTypeKeys,
      ...(disruptionNotificationSettings ? { disruptionNotificationSettings } : {})
    }
  };

  await persistGlobalSettings(nextGlobalSettings);
  setGlobalSettings(nextGlobalSettings);

  Object.entries(notificationSettings).forEach(([typeKey, typeValue]) =>
    dispatchActiveType(typeKey, typeValue)
  );

  await updateSettings(localCoverageUntil, reminderSyncRegistrations);
};
