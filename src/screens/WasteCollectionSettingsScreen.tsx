import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import _isEmpty from 'lodash/isEmpty';
import React, {
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState
} from 'react';
import {
  Alert,
  DeviceEventEmitter,
  FlatList,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View
} from 'react-native';
import Collapsible from 'react-native-collapsible';
import { Divider, ListItem, Tooltip } from 'react-native-elements';

import {
  BoldText,
  Button,
  Dot,
  LoadingSpinner,
  RegularText,
  SafeAreaViewFlex,
  Switch,
  WasteHeader,
  Wrapper,
  WrapperHorizontal,
  WrapperRow,
  WrapperVertical
} from '../components';
import { consts, device, Icon, normalize, texts } from '../config';
import { formatTime, saveWasteReminderSettings, storageHelper } from '../helpers';
import {
  buildDefaultReminderSettingsByType,
  buildReminderServerSyncRegistrations
} from '../helpers/wasteReminderRegistrationHelper';
import { formatWasteReminderTime } from '../helpers/wasteReminderTimeHelper';
import {
  requestWasteReminderManualRetry,
  useFilterStreets,
  useRenderSuggestions,
  useStreetString,
  useWasteAddresses,
  useWasteStreet,
  useWasteTypes,
  useWasteUsedTypes,
  WASTE_REMINDER_SCHEDULING_STATUS_CHANGED_EVENT
} from '../hooks';
import { areValidReminderSettings } from '../jsonValidation';
import {
  buildWasteReminderSchedule,
  filterPushReminderNotificationSettings,
  getInAppPermission,
  getLocalNotificationPermission,
  getReminderSettings,
  getScheduledWasteReminderNotificationCount,
  getWasteReminderUiMode,
  markWasteReminderServerSyncSynced,
  normalizePushReminderSlots,
  readWasteReminderLocalState,
  requestLocalNotificationPermission,
  scheduleWasteReminderNotifications,
  setInAppPermission,
  showSystemPermissionMissingDialog,
  storeWasteReminderSettingsWithoutScheduling,
  syncWasteReminderSettingsWithServer,
  WASTE_REMINDER_NOTIFICATION_INVENTORY_CHANGED_EVENT,
  WasteReminderRegistration,
  WasteReminderCoverage,
  WasteReminderSchedulingStatus,
  WasteReminderServerSyncPayload,
  WasteReminderServerSyncRegistration,
  withCurrentWasteReminderServerSync
} from '../pushNotifications';
import {
  WasteReminderSettingsByType,
  WasteSettingsActions,
  wasteSettingsReducer,
  WasteSettingsState
} from '../reducers';
import { getLocationData, getPositionStyleByNavigation } from '../screens';
import { SettingsContext } from '../SettingsProvider';
import { ScreenName, WasteReminderSettingJson, WasteTypeData } from '../types';
import { useThemeStyles } from '../hooks/useThemeStyles';
import { useTheme } from '../hooks/useTheme';

type WasteLocationData = {
  city?: string | null;
  street?: string | null;
  zip?: string | null;
};

const findMatchingLocationDisruption = (
  disruptionSettings: WasteReminderSettingJson[],
  locationData?: WasteLocationData
) => {
  if (!locationData) return undefined;

  const locationFields: Array<keyof WasteLocationData> = ['street', 'zip', 'city'];

  return disruptionSettings.find(
    (setting) =>
      setting.notify_for_waste_type === 'disruption_location' &&
      locationFields.every(
        (field) =>
          setting[field].trim().toLowerCase() === (locationData[field] ?? '').trim().toLowerCase()
      )
  );
};

const keyExtractor = (item: string, index: number) => `index${index}-${item}`;
const compareAlphabetically = (left: string, right: string) => left.localeCompare(right);
const renderWasteTypeLabel = (wasteType: WasteTypeData[string]) => (
  <WrapperRow itemsCenter>
    <Dot color={wasteType.color} />
    {wasteType.color !== wasteType.selected_color && <Dot color={wasteType.selected_color} />}
    <BoldText small> {wasteType.label}</BoldText>
  </WrapperRow>
);
const getFlexibleLeadDaysTooltipScrollY = (
  leadDays: number,
  maxLeadDays: number,
  tooltipHeight: number
) => {
  const optionHeight = normalize(34);
  const contentPadding = normalize(10);
  const contentHeight = (maxLeadDays + 1) * optionHeight + 2 * contentPadding;
  const maxScrollY = Math.max(0, contentHeight - tooltipHeight);
  const centeredSelectionY =
    leadDays * optionHeight - (tooltipHeight - optionHeight) / 2 + contentPadding;

  return Math.min(maxScrollY, Math.max(0, centeredSelectionY));
};

type TooltipRef = {
  toggleTooltip: () => void;
};

type WasteCollectionSettingsViewState =
  | 'loading'
  | 'suggestions'
  | 'settings'
  | 'disruption-settings'
  | 'empty';

type DisruptionNotificationSettings = {
  disruption_all_locations: boolean;
  disruption_location: boolean;
};

export const getDisruptionSettingsFromSyncPayload = (
  registrations?: WasteReminderServerSyncPayload['disruptionRegistrations']
) => ({
  notificationSettings: {
    disruption_all_locations: !!registrations?.disruption_all_locations?.active,
    disruption_location: !!registrations?.disruption_location?.active
  },
  storeIds: {
    ...(registrations?.disruption_all_locations?.storeId
      ? { disruption_all_locations: registrations.disruption_all_locations.storeId }
      : {}),
    ...(registrations?.disruption_location?.storeId
      ? { disruption_location: registrations.disruption_location.storeId }
      : {})
  }
});

type WasteCollectionSettingsViewStateParams = {
  hasSelectedStreet: boolean;
  hasDisruptionTypes?: boolean;
  hasStreetSuggestions: boolean;
  isLoading: boolean;
  isStreetSelected: boolean;
};

const initialWasteSettingsState: WasteSettingsState = {
  activeTypes: {},
  typeSettings: {},
  selectedTypeKeys: [],
  notificationSettings: {},
  showNotificationSettings: false,
  onDayBefore: true,
  reminderTime: new Date('2000-01-01T09:00:00.000+01:00'),
  reminderSettingsByType: {}
};

export const getWasteCollectionSettingsViewState = ({
  hasSelectedStreet,
  hasDisruptionTypes,
  hasStreetSuggestions,
  isLoading,
  isStreetSelected
}: WasteCollectionSettingsViewStateParams): WasteCollectionSettingsViewState => {
  if (isLoading) {
    return 'loading';
  }

  if (hasStreetSuggestions && !isStreetSelected) {
    return 'suggestions';
  }

  if (hasSelectedStreet) {
    return 'settings';
  }

  if (hasDisruptionTypes) {
    return 'disruption-settings';
  }

  return 'empty';
};

/* eslint-disable complexity */
export const WasteCollectionSettingsScreen = () => {
  const { colors: colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const navigation = useNavigation();
  const routeParams = useRoute().params;
  const { globalSettings, setGlobalSettings } = useContext(SettingsContext);
  const { navigation: navigationType, settings = {}, waste = {} } = globalSettings;
  const { wasteAddresses = {} } = settings;
  const { streetInputInfoText, texts: wasteAddressesTexts = {} } = wasteAddresses;
  const wasteTexts = { ...texts.wasteCalendar, ...wasteAddressesTexts };
  const isInitial = waste.streetId === undefined;
  const [loadedStoredSettingsInitially, setLoadedStoredSettingsInitially] = useState(false);
  const [loadingStoredSettings, setLoadingStoredSettings] = useState(!isInitial);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [selectedStreetId, setSelectedStreetId] = useState(routeParams?.currentSelectedStreetId);
  const [isStreetSelected, setIsStreetSelected] = useState(true);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [activeFlexibleTimePicker, setActiveFlexibleTimePicker] = useState<{
    slotId: string;
    typeKey: string;
  }>();
  const [isInAppPushEnabled, setIsInAppPushEnabled] = useState(true);
  const [isPushPermissionGranted, setIsPushPermissionGranted] = useState(false);
  const [schedulingStatus, setSchedulingStatus] = useState<WasteReminderSchedulingStatus>();
  const [scheduledWasteReminderCount, setScheduledWasteReminderCount] = useState<number>();
  const [state, dispatch] = useReducer(wasteSettingsReducer, initialWasteSettingsState);
  const {
    activeTypes,
    typeSettings,
    selectedTypeKeys,
    notificationSettings,
    showNotificationSettings,
    onDayBefore,
    reminderTime,
    reminderSettingsByType
  } = state;
  const { inputValue, renderSuggestion } = useRenderSuggestions(() => setIsStreetSelected(true));
  const { data, loading } = useWasteAddresses({ search: inputValue });
  const addressesData = data?.wasteAddresses;
  const { data: typesData, loading: typesLoading } = useWasteTypes();
  const { data: streetData, loading: streetLoading } = useWasteStreet({ selectedStreetId });
  const usedTypes = useWasteUsedTypes({ streetData, typesData });
  const disruptionTypes = useMemo(() => {
    const entries = Object.entries(typesData ?? {}).filter(
      ([key, type]) =>
        type.notification_kind === 'disruption' &&
        ['disruption_location', 'disruption_all_locations'].includes(key)
    );
    entries.forEach(([key, type]) => {
      if (__DEV__ && !type.label?.trim()) {
        console.warn(`[WasteReminder] disruption type ${key} has no label and is omitted`);
      }
    });
    return Object.fromEntries(entries.filter(([, type]) => !!type.label?.trim())) as WasteTypeData;
  }, [typesData]);
  const [disruptionNotificationSettings, setDisruptionNotificationSettings] =
    useState<DisruptionNotificationSettings>(() => ({
      disruption_all_locations: !!(
        waste.disruptionNotificationSettings as Partial<DisruptionNotificationSettings> | undefined
      )?.disruption_all_locations,
      disruption_location: !!(
        waste.disruptionNotificationSettings as Partial<DisruptionNotificationSettings> | undefined
      )?.disruption_location
    }));
  const [disruptionStoreIds, setDisruptionStoreIds] = useState<
    Partial<Record<keyof DisruptionNotificationSettings, number | string>>
  >({});
  const usedTypeKeys: string[] = useMemo(
    () => (usedTypes ? Object.keys(usedTypes) : []),
    [usedTypes]
  );
  const reminderUiMode = useMemo(() => getWasteReminderUiMode(usedTypes), [usedTypes]);
  const pushReminderNotificationSettings = useMemo(
    () => filterPushReminderNotificationSettings(usedTypes, notificationSettings),
    [notificationSettings, usedTypes]
  );
  const locationData = getLocationData(streetData);
  const disruptionRegistrationsForSync = useMemo(
    () => ({
      disruption_all_locations: {
        active: disruptionNotificationSettings.disruption_all_locations,
        storeId: disruptionStoreIds.disruption_all_locations
      },
      disruption_location: {
        active: !!locationData && disruptionNotificationSettings.disruption_location,
        storeId: disruptionStoreIds.disruption_location
      }
    }),
    [disruptionNotificationSettings, disruptionStoreIds, locationData]
  );
  const { getStreetString } = useStreetString();
  const streetName = locationData ? getStreetString(locationData) : undefined;
  const effectiveStreetName =
    streetName || (selectedStreetId === waste.streetId ? waste.streetName : undefined);
  const areWasteReminderControlsDisabled = !isInAppPushEnabled;
  const areDisruptionOnlyControlsDisabled =
    !isInAppPushEnabled || loadingStoredSettings || !loadedStoredSettingsInitially;
  const { filterStreets } = useFilterStreets('', false);
  const tooltipRef = useRef<TooltipRef | null>(null);
  const openNotificationSettings = useCallback(() => {
    navigation.navigate(ScreenName.Settings);
  }, [navigation]);
  const editStreet = useCallback(() => {
    navigation.popTo(ScreenName.WasteCollection, { editStreet: true });
  }, [navigation]);
  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      let latestCountRequest = 0;
      const refreshScheduledWasteReminderCount = async () => {
        const request = ++latestCountRequest;
        const count = await getScheduledWasteReminderNotificationCount();
        if (isActive && request === latestCountRequest) {
          setScheduledWasteReminderCount(count);
        }
      };

      getInAppPermission().then((permission) => {
        if (isActive) {
          setIsInAppPushEnabled(permission);
        }
      });
      const statusSubscription = DeviceEventEmitter.addListener(
        WASTE_REMINDER_SCHEDULING_STATUS_CHANGED_EVENT,
        setSchedulingStatus
      );
      const subscription = DeviceEventEmitter.addListener(
        WASTE_REMINDER_NOTIFICATION_INVENTORY_CHANGED_EVENT,
        refreshScheduledWasteReminderCount
      );
      void refreshScheduledWasteReminderCount();

      return () => {
        isActive = false;
        statusSubscription.remove();
        subscription.remove();
      };
    }, [])
  );

  const applyInitialStoredSettingsFallback = useCallback(async () => {
    dispatch({ type: WasteSettingsActions.setInitialWasteSettings, payload: usedTypeKeys });

    if (usedTypes) {
      dispatch({
        type: WasteSettingsActions.setReminderSettingsByType,
        payload: buildDefaultReminderSettingsByType(usedTypes)
      });
    }

    const permission = await getLocalNotificationPermission();

    if (permission) {
      dispatch({ type: WasteSettingsActions.setNotificationsEnabled, payload: true });
    }
  }, [usedTypeKeys, usedTypes]);

  const loadStoredSettingsFromServer = useCallback(async () => {
    setLoadingStoredSettings(true);

    try {
      const localReminderState = await readWasteReminderLocalState();
      const localServerSyncPayload = localReminderState?.serverSyncPayload;
      const localLocation = localServerSyncPayload?.locationData;
      const localStreetName = localLocation ? getStreetString(localLocation) : undefined;

      if (localServerSyncPayload && localStreetName && localStreetName === effectiveStreetName) {
        setSchedulingStatus(localReminderState?.scheduling?.status);
        const localDisruptions = localServerSyncPayload.disruptionRegistrations;
        if (localDisruptions) {
          const hydratedDisruptions = getDisruptionSettingsFromSyncPayload(localDisruptions);
          setDisruptionNotificationSettings(hydratedDisruptions.notificationSettings);
          setDisruptionStoreIds(hydratedDisruptions.storeIds);
        }
        if (usedTypes && localServerSyncPayload.activeReminderRegistrations?.length) {
          dispatch({
            type: WasteSettingsActions.setReminderSettingsByType,
            payload: buildReminderSettingsFromRegistrations(
              usedTypes,
              localServerSyncPayload.activeReminderRegistrations
            )
          });
        }

        dispatch({
          type: WasteSettingsActions.updateWasteSettings,
          payload: {
            notificationSettings: filterPushReminderNotificationSettings(
              usedTypes,
              localServerSyncPayload.notificationSettings
            ),
            serverSettings: buildStoredSettingsFromLocalPayload(localServerSyncPayload).map(
              (registration) => ({
                city: localLocation?.city ?? '',
                id: Number(registration.storeId ?? 0),
                notify_at: buildReminderTimeDate(registration.time).toISOString(),
                notify_days_before: registration.leadDays,
                notify_for_waste_type: registration.typeKey,
                street: localStreetName,
                zip: localLocation?.zip ?? ''
              })
            ),
            selectedTypeKeys: waste.selectedTypeKeys
          }
        });
        return;
      }

      const fetchResult = await getReminderSettings();

      if (fetchResult.status !== 'ok') {
        if (fetchResult.status === 'invalid') {
          Alert.alert(texts.errors.errorTitle, texts.errors.noData);
        }

        await applyInitialStoredSettingsFallback();
        return;
      }

      const completeSettings = fetchResult.settings;
      const disruptionSettings = completeSettings.filter((setting) =>
        ['disruption_location', 'disruption_all_locations'].includes(setting.notify_for_waste_type)
      );
      const matchingLocalDisruption = findMatchingLocationDisruption(
        disruptionSettings,
        locationData
      );
      const globalDisruption = disruptionSettings.find(
        (setting) => setting.notify_for_waste_type === 'disruption_all_locations'
      );
      setDisruptionNotificationSettings((current) => ({
        disruption_all_locations: !!globalDisruption || current.disruption_all_locations,
        disruption_location: !!matchingLocalDisruption || current.disruption_location
      }));
      setDisruptionStoreIds({
        ...(globalDisruption ? { disruption_all_locations: globalDisruption.id } : {}),
        ...(matchingLocalDisruption ? { disruption_location: matchingLocalDisruption.id } : {})
      });

      const storedSettingsOnServer = completeSettings
        .filter(
          (setting) =>
            !['disruption_location', 'disruption_all_locations'].includes(
              setting.notify_for_waste_type
            )
        )
        .map((setting: WasteReminderSettingJson) => ({
          ...setting,
          street: getStreetString(setting),
          // Replace null values with empty strings for city and zip in storedSettings to prevent
          // validation issues
          city: setting.city ?? '',
          zip: setting.zip ?? ''
        }));

      if (!areValidReminderSettings(storedSettingsOnServer)) {
        Alert.alert(texts.errors.errorTitle, texts.errors.noData);
        await applyInitialStoredSettingsFallback();
        return;
      }

      if (!selectedStreetId || waste.streetId !== selectedStreetId) {
        await applyInitialStoredSettingsFallback();
      } else {
        const streetSettings = storedSettingsOnServer.filter(
          (item) => item.street === effectiveStreetName
        );

        if (usedTypes && reminderUiMode === 'flexible-per-type') {
          dispatch({
            type: WasteSettingsActions.setReminderSettingsByType,
            payload: buildReminderSettingsFromServerSettings(usedTypes, streetSettings)
          });
        }

        dispatch({
          type: WasteSettingsActions.updateWasteSettings,
          payload: {
            serverSettings: streetSettings,
            selectedTypeKeys: waste.selectedTypeKeys
          }
        });
      }
    } finally {
      setLoadingStoredSettings(false);
    }
  }, [
    getStreetString,
    isInitial,
    waste.streetId,
    waste.selectedTypeKeys,
    reminderUiMode,
    effectiveStreetName,
    selectedStreetId,
    usedTypes,
    applyInitialStoredSettingsFallback,
    locationData
  ]);

  const updateSettings = useCallback(
    async (
      localCoverageUntil?: WasteReminderCoverage,
      reminderSyncRegistrations?: WasteReminderServerSyncRegistration[]
    ) => {
      if (!isInAppPushEnabled) {
        return;
      }

      const payload = {
        activeReminderRegistrations: reminderSyncRegistrations,
        activeTypes,
        disruptionRegistrations: disruptionRegistrationsForSync,
        locationData,
        notificationSettings: pushReminderNotificationSettings,
        onDayBefore,
        reminderTime,
        usedTypeKeys
      };
      const ownerKey = (await readWasteReminderLocalState())?.ownerKey;
      await withCurrentWasteReminderServerSync(
        { payload, ownerKey, coverage: localCoverageUntil },
        async (mode, currentPayload = payload) => {
          const result = await syncWasteReminderSettingsWithServer(
            currentPayload,
            localCoverageUntil,
            mode
          );
          const { activeTypes: resettedActiveTypes, serverSyncPayload, success } = result;

          if (!_isEmpty(resettedActiveTypes)) {
            dispatch({
              type: WasteSettingsActions.resetActiveTypes,
              payload: resettedActiveTypes
            });
          }

          if (success) {
            await markWasteReminderServerSyncSynced(serverSyncPayload, currentPayload, ownerKey, {
              value: localCoverageUntil
            });
          }
          return result;
        }
      );
    },
    [
      usedTypeKeys,
      activeTypes,
      pushReminderNotificationSettings,
      locationData,
      onDayBefore,
      reminderTime,
      isInAppPushEnabled,
      disruptionNotificationSettings,
      disruptionRegistrationsForSync
    ]
  );

  const scheduleLocalReminderSettings = useCallback(async () => {
    const reminderSyncRegistrations =
      reminderUiMode === 'flexible-per-type'
        ? buildReminderServerSyncRegistrations(
            reminderSettingsByType,
            usedTypes,
            selectedTypeKeys,
            pushReminderNotificationSettings
          )
        : undefined;

    if (!isInAppPushEnabled) {
      await storeWasteReminderSettingsWithoutScheduling({
        activeReminderRegistrations: reminderSyncRegistrations,
        activeTypes,
        disruptionRegistrations: disruptionRegistrationsForSync,
        locationData,
        notificationSettings: pushReminderNotificationSettings,
        onDayBefore,
        reminderTime,
        usedTypeKeys
      });

      return {
        reminderSyncRegistrations,
        localCoverageUntil: undefined
      };
    }

    const activeReminderTypeKeys = usedTypeKeys.filter(
      (typeKey) => !!pushReminderNotificationSettings[typeKey]
    );
    const activeReminderRegistrations = reminderSyncRegistrations
      ?.filter((registration) => registration.active)
      .map((registration) => ({
        leadDays: registration.leadDays,
        slotId: registration.slotId,
        storeId: registration.storeId,
        time: registration.time,
        typeKey: registration.typeKey
      }));
    const schedule = buildWasteReminderSchedule({
      activeReminderRegistrations,
      onDayBefore,
      reminderTime,
      selectedTypeKeys: activeReminderTypeKeys,
      wasteLocationTypes: streetData?.wasteAddresses?.[0]?.wasteLocationTypes
    });

    const scheduling = await scheduleWasteReminderNotifications({
      hasInAppPermission: getInAppPermission,
      hasMoreReminders: schedule.hasMoreReminders,
      localCoverageUntil: schedule.localCoverageUntil,
      reminders: schedule.reminders,
      scheduleReason: schedule.reason,
      serverSyncPayload: {
        activeReminderRegistrations: reminderSyncRegistrations,
        activeTypes,
        disruptionRegistrations: disruptionRegistrationsForSync,
        locationData,
        notificationSettings: pushReminderNotificationSettings,
        onDayBefore,
        reminderTime,
        usedTypeKeys
      },
      streetName,
      wasteTypesData: usedTypes
    });
    setSchedulingStatus(scheduling?.status);
    setScheduledWasteReminderCount(await getScheduledWasteReminderNotificationCount());

    if (scheduling?.status === 'scheduled') {
      return { reminderSyncRegistrations, localCoverageUntil: schedule.localCoverageUntil };
    }

    const localCoverageUntil =
      scheduling && 'localCoverageUntil' in scheduling ? scheduling.localCoverageUntil : undefined;
    return { reminderSyncRegistrations, localCoverageUntil };
  }, [
    activeTypes,
    locationData,
    pushReminderNotificationSettings,
    onDayBefore,
    reminderTime,
    reminderSettingsByType,
    reminderUiMode,
    selectedTypeKeys,
    streetData,
    streetName,
    usedTypeKeys,
    usedTypes,
    isInAppPushEnabled,
    disruptionNotificationSettings,
    disruptionRegistrationsForSync
  ]);

  const saveSettings = useCallback(async () => {
    setIsSavingSettings(true);

    try {
      await saveWasteReminderSettings({
        disruptionNotificationSettings,
        dispatchActiveType: (typeKey, value) =>
          dispatch({
            type: WasteSettingsActions.setActiveType,
            payload: { key: typeKey, value }
          }),
        globalSettings,
        notificationSettings: pushReminderNotificationSettings,
        persistGlobalSettings: storageHelper.setGlobalSettings,
        scheduleLocalReminderSettings,
        selectedStreetId,
        selectedTypeKeys,
        setGlobalSettings,
        streetName,
        updateSettings,
        waste
      });

      navigation.goBack();
    } catch (error) {
      console.warn('An error occurred while saving waste reminder settings:', error);

      Alert.alert(texts.errors.errorTitle, texts.errors.noData);
      setIsSavingSettings(false);
    }
  }, [
    globalSettings,
    waste,
    streetName,
    selectedStreetId,
    selectedTypeKeys,
    pushReminderNotificationSettings,
    scheduleLocalReminderSettings,
    setGlobalSettings,
    updateSettings,
    navigation,
    disruptionNotificationSettings
  ]);

  const saveDisruptionOnlySettings = useCallback(async () => {
    if (loadingStoredSettings || !loadedStoredSettingsInitially) {
      return;
    }

    setIsSavingSettings(true);
    const nextGlobalSettings = {
      ...globalSettings,
      waste: { ...waste, disruptionNotificationSettings }
    };
    const payload: WasteReminderServerSyncPayload = {
      activeTypes: {},
      disruptionRegistrations: disruptionRegistrationsForSync,
      notificationSettings: {},
      reminderTime: new Date('2000-01-01T00:00:00.000+01:00'),
      usedTypeKeys: []
    };

    try {
      await storageHelper.setGlobalSettings(nextGlobalSettings);
      setGlobalSettings(nextGlobalSettings);
      await storeWasteReminderSettingsWithoutScheduling(payload);
      if (isInAppPushEnabled) {
        const ownerKey = (await readWasteReminderLocalState())?.ownerKey;
        await withCurrentWasteReminderServerSync(
          { payload, ownerKey },
          async (mode, currentPayload = payload) => {
            const result = await syncWasteReminderSettingsWithServer(
              currentPayload,
              undefined,
              mode
            );
            if (result.success) {
              await markWasteReminderServerSyncSynced(
                result.serverSyncPayload,
                currentPayload,
                ownerKey,
                {
                  value: undefined
                }
              );
            }
            return result;
          }
        );
      }
      navigation.goBack();
    } catch (error) {
      console.warn('An error occurred while saving disruption settings:', error);
      setIsSavingSettings(false);
    }
  }, [
    disruptionNotificationSettings,
    disruptionRegistrationsForSync,
    globalSettings,
    isInAppPushEnabled,
    loadedStoredSettingsInitially,
    loadingStoredSettings,
    navigation,
    setGlobalSettings,
    waste
  ]);

  // Set initial waste types used in the selected street
  useEffect(() => {
    if (!usedTypes || loadedStoredSettingsInitially) {
      return;
    }

    dispatch({ type: WasteSettingsActions.setInitialWasteSettings, payload: usedTypeKeys });
    dispatch({
      type: WasteSettingsActions.setReminderSettingsByType,
      payload: buildDefaultReminderSettingsByType(usedTypes)
    });
  }, [loadedStoredSettingsInitially, usedTypes, usedTypeKeys]);

  // Use this ref to prevent the useEffect from running multiple times
  const hasStartedLoadingStoredSettingsFromServer = useRef(false);

  useEffect(() => {
    const asyncLoadStoredSettingsFromServer = async () => {
      if (
        !hasStartedLoadingStoredSettingsFromServer.current &&
        !loadedStoredSettingsInitially &&
        !typesLoading &&
        !streetLoading &&
        ((usedTypes &&
          (usedTypeKeys.length === 0 || !_isEmpty(typeSettings)) &&
          (!!effectiveStreetName || waste.streetId !== selectedStreetId)) ||
          (!selectedStreetId && !_isEmpty(disruptionTypes)))
      ) {
        hasStartedLoadingStoredSettingsFromServer.current = true;
        await loadStoredSettingsFromServer();
        setLoadedStoredSettingsInitially(true);
      }
    };

    asyncLoadStoredSettingsFromServer();
  }, [
    effectiveStreetName,
    loadStoredSettingsFromServer,
    loadedStoredSettingsInitially,
    selectedStreetId,
    streetLoading,
    typeSettings,
    typesLoading,
    usedTypeKeys,
    usedTypes,
    disruptionTypes,
    waste.streetId
  ]);

  useEffect(() => {
    if (!addressesData || !inputValue) {
      return;
    }

    const item = addressesData.find(
      (address: { city?: string; street?: string; zip?: string }) =>
        getStreetString(address).toLowerCase() === inputValue.toLowerCase()
    );

    if (!!item && selectedStreetId !== item.id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedStreetId(item.id);
    }
  }, [addressesData, inputValue, getStreetString, selectedStreetId]);

  const onPressUpdateOnDayBefore = useCallback((value: boolean) => {
    tooltipRef?.current?.toggleTooltip();
    dispatch({ type: WasteSettingsActions.setOnDayBefore, payload: value });
  }, []);

  const onDatePickerChange = useCallback((_: unknown, newTime?: Date) => {
    if (!newTime) return;

    newTime.setMilliseconds(0);
    newTime.setSeconds(0);

    if (device.platform === 'android') {
      setShowDatePicker(false);
    }

    dispatch({ type: WasteSettingsActions.setReminderTime, payload: newTime });
  }, []);

  const onFlexibleDatePickerChange = useCallback(
    (_: unknown, newTime?: Date) => {
      if (!newTime || !activeFlexibleTimePicker) return;

      newTime.setMilliseconds(0);
      newTime.setSeconds(0);

      if (device.platform === 'android') {
        setActiveFlexibleTimePicker(undefined);
      }

      dispatch({
        type: WasteSettingsActions.setReminderSlotTime,
        payload: {
          slotId: activeFlexibleTimePicker.slotId,
          typeKey: activeFlexibleTimePicker.typeKey,
          value: formatWasteReminderTime(newTime)
        }
      });
    },
    [activeFlexibleTimePicker]
  );

  const setFlexibleLeadDays = useCallback((typeKey: string, slotId: string, value: number) => {
    dispatch({
      type: WasteSettingsActions.setReminderSlotLeadDays,
      payload: {
        slotId,
        typeKey,
        value
      }
    });
  }, []);

  const activeFlexibleSlotTime = activeFlexibleTimePicker
    ? reminderSettingsByType[activeFlexibleTimePicker.typeKey]?.reminders[
        activeFlexibleTimePicker.slotId
      ]?.time
    : undefined;

  useEffect(() => {
    const getPermission = async () => {
      const inAppPermission = await getLocalNotificationPermission();

      setIsPushPermissionGranted(inAppPermission);
    };

    getPermission();
  }, [isPushPermissionGranted, showNotificationSettings]);

  const viewState = getWasteCollectionSettingsViewState({
    hasDisruptionTypes: !_isEmpty(disruptionTypes),
    hasSelectedStreet: !!selectedStreetId,
    hasStreetSuggestions: !!inputValue,
    isLoading:
      typesLoading ||
      (!!selectedStreetId && (loading || streetLoading || !loadedStoredSettingsInitially)),
    isStreetSelected
  });

  if (viewState === 'loading') {
    return <LoadingSpinner loading />;
  }

  if (viewState === 'suggestions') {
    const filteredStreets = filterStreets(inputValue, addressesData);

    return (
      <SafeAreaViewFlex>
        <FlatList
          data={filteredStreets}
          keyboardShouldPersistTaps="handled"
          renderItem={renderSuggestion}
          contentContainerStyle={styles.resultsList}
        />
      </SafeAreaViewFlex>
    );
  }

  if (viewState === 'settings') {
    return (
      <SelectedStreetSettingsContent
        activeFlexibleSlotTime={activeFlexibleSlotTime}
        activeFlexibleTimePicker={activeFlexibleTimePicker}
        areWasteReminderControlsDisabled={areWasteReminderControlsDisabled}
        colors={colors}
        disruptionNotificationSettings={disruptionNotificationSettings}
        disruptionTypes={disruptionTypes}
        isSavingSettings={isSavingSettings}
        loadingStoredSettings={loadingStoredSettings}
        locationData={locationData}
        navigationType={navigationType}
        notificationSettings={pushReminderNotificationSettings}
        onDatePickerChange={onDatePickerChange}
        onEditStreet={editStreet}
        onToggleDisruption={(typeKey, value) =>
          setDisruptionNotificationSettings((current) => ({ ...current, [typeKey]: value }))
        }
        onFlexibleDatePickerChange={onFlexibleDatePickerChange}
        onPressUpdateOnDayBefore={onPressUpdateOnDayBefore}
        onSaveSettings={saveSettings}
        onToggleNotifications={async () => {
          if (areWasteReminderControlsDisabled) {
            return;
          }

          if (!isPushPermissionGranted) {
            const hasPermission = await requestLocalNotificationPermission();

            if (!hasPermission) {
              showSystemPermissionMissingDialog();
              return;
            }

            setIsPushPermissionGranted(true);
          }

          if (!showNotificationSettings) {
            let hasPushToken = false;

            try {
              hasPushToken = await setInAppPermission(true);
            } catch (error) {
              console.warn('Failed to enable in-app waste reminder permission:', error);
            }

            if (!hasPushToken) {
              showSystemPermissionMissingDialog();
              return;
            }
          }

          dispatch({ type: WasteSettingsActions.toggleNotifications });
        }}
        openNotificationSettings={openNotificationSettings}
        reminderSettingsByType={reminderSettingsByType}
        reminderTime={reminderTime}
        reminderUiMode={reminderUiMode}
        scheduledWasteReminderCount={scheduledWasteReminderCount}
        schedulingStatus={schedulingStatus}
        selectedTypeKeys={selectedTypeKeys}
        setActiveFlexibleTimePicker={setActiveFlexibleTimePicker}
        setFlexibleLeadDays={setFlexibleLeadDays}
        setShowDatePicker={setShowDatePicker}
        showDatePicker={showDatePicker}
        showNotificationSettings={showNotificationSettings}
        autoSelectedStreetHint={
          routeParams?.isAutoSelectedSingleOption &&
          selectedStreetId === routeParams.currentSelectedStreetId
            ? streetInputInfoText
            : undefined
        }
        streetName={streetName}
        styles={styles}
        tooltipRef={tooltipRef}
        typeSettings={typeSettings}
        usedTypeKeys={usedTypeKeys}
        usedTypes={usedTypes}
        wasteTexts={wasteTexts}
        onRefreshStoredSettings={loadStoredSettingsFromServer}
        onToggleNotificationSetting={(typeKey, value) => {
          dispatch({
            type: WasteSettingsActions.setNotificationSetting,
            payload: { key: typeKey, value }
          });
        }}
        onToggleTypeSetting={(typeKey, value) => {
          dispatch({
            type: WasteSettingsActions.setTypeSetting,
            payload: { key: typeKey, value }
          });
        }}
        onDayBefore={onDayBefore}
      />
    );
  }

  if (viewState === 'disruption-settings') {
    return (
      <SafeAreaViewFlex>
        <ScrollView style={styles.container}>
          <DisruptionNotificationSection
            areControlsDisabled={areDisruptionOnlyControlsDisabled}
            hasLocation={false}
            notificationSettings={disruptionNotificationSettings}
            onToggle={(typeKey, value) =>
              setDisruptionNotificationSettings((current) => ({ ...current, [typeKey]: value }))
            }
            styles={styles}
            types={disruptionTypes}
            wasteTexts={wasteTexts}
          />
        </ScrollView>
        <Wrapper noPaddingBottom>
          <Button
            disabled={isSavingSettings || areDisruptionOnlyControlsDisabled}
            onPress={saveDisruptionOnlySettings}
            title={wasteTexts.save}
          />
        </Wrapper>
      </SafeAreaViewFlex>
    );
  }

  return null;
};
/* eslint-enable complexity */

type SelectedStreetSettingsContentProps = {
  activeFlexibleSlotTime?: string;
  activeFlexibleTimePicker?: { slotId: string; typeKey: string };
  areWasteReminderControlsDisabled: boolean;
  colors: { [key: string]: string };
  disruptionNotificationSettings: DisruptionNotificationSettings;
  disruptionTypes: WasteTypeData;
  isSavingSettings: boolean;
  loadingStoredSettings: boolean;
  locationData?: { city?: string; street?: string; zip?: string };
  navigationType: string;
  notificationSettings: { [key: string]: boolean };
  onDatePickerChange: (_: unknown, newTime?: Date) => void;
  onDayBefore: boolean;
  onEditStreet: () => void;
  onFlexibleDatePickerChange: (_: unknown, newTime?: Date) => void;
  onPressUpdateOnDayBefore: (value: boolean) => void;
  onRefreshStoredSettings: () => Promise<void>;
  onSaveSettings: () => Promise<void>;
  onToggleDisruption: (typeKey: keyof DisruptionNotificationSettings, value: boolean) => void;
  onToggleNotifications: () => Promise<void>;
  onToggleNotificationSetting: (typeKey: string, value: boolean) => void;
  onToggleTypeSetting: (typeKey: string, value: boolean) => void;
  openNotificationSettings: () => void;
  reminderSettingsByType: WasteReminderSettingsByType;
  reminderTime: Date;
  reminderUiMode: ReturnType<typeof getWasteReminderUiMode>;
  scheduledWasteReminderCount?: number;
  schedulingStatus?: WasteReminderSchedulingStatus;
  selectedTypeKeys: string[];
  setActiveFlexibleTimePicker: React.Dispatch<
    React.SetStateAction<{ slotId: string; typeKey: string } | undefined>
  >;
  setFlexibleLeadDays: (typeKey: string, slotId: string, value: number) => void;
  setShowDatePicker: React.Dispatch<React.SetStateAction<boolean>>;
  showDatePicker: boolean;
  showNotificationSettings: boolean;
  autoSelectedStreetHint?: string;
  streetName?: string;
  styles: ReturnType<typeof createStyles>;
  tooltipRef: React.MutableRefObject<TooltipRef | null>;
  typeSettings: { [key: string]: boolean };
  usedTypeKeys: string[];
  usedTypes?: WasteTypeData;
  wasteTexts: { [key: string]: string };
};

const SelectedStreetSettingsContent = ({
  activeFlexibleSlotTime,
  activeFlexibleTimePicker,
  areWasteReminderControlsDisabled,
  colors,
  disruptionNotificationSettings,
  disruptionTypes,
  isSavingSettings,
  loadingStoredSettings,
  locationData,
  navigationType,
  notificationSettings,
  onDatePickerChange,
  onDayBefore,
  onEditStreet,
  onFlexibleDatePickerChange,
  onPressUpdateOnDayBefore,
  onRefreshStoredSettings,
  onSaveSettings,
  onToggleDisruption,
  onToggleNotifications,
  onToggleNotificationSetting,
  onToggleTypeSetting,
  openNotificationSettings,
  reminderSettingsByType,
  reminderTime,
  reminderUiMode,
  scheduledWasteReminderCount,
  schedulingStatus,
  selectedTypeKeys,
  setActiveFlexibleTimePicker,
  setFlexibleLeadDays,
  setShowDatePicker,
  showDatePicker,
  showNotificationSettings,
  autoSelectedStreetHint,
  streetName,
  styles,
  tooltipRef,
  typeSettings,
  usedTypeKeys,
  usedTypes,
  wasteTexts
}: SelectedStreetSettingsContentProps) => (
  <SafeAreaViewFlex>
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={loadingStoredSettings}
          onRefresh={() => onRefreshStoredSettings()}
          colors={[colors.refreshControl]}
          tintColor={colors.refreshControl}
        />
      }
    >
      {!!locationData && <WasteHeader locationData={locationData} onPress={onEditStreet} />}
      {!!locationData && !!autoSelectedStreetHint && (
        <Wrapper>
          <RegularText small>{autoSelectedStreetHint}</RegularText>
        </Wrapper>
      )}
      {!!usedTypeKeys?.length && !!usedTypes && !_isEmpty(typeSettings) && (
        <WasteTypeSelectionList
          onToggleTypeSetting={onToggleTypeSetting}
          styles={styles}
          typeSettings={typeSettings}
          usedTypeKeys={usedTypeKeys}
          usedTypes={usedTypes}
          wasteTexts={wasteTexts}
        />
      )}
      <ReminderSettingsPanel
        activeFlexibleSlotTime={activeFlexibleSlotTime}
        activeFlexibleTimePicker={activeFlexibleTimePicker}
        areWasteReminderControlsDisabled={areWasteReminderControlsDisabled}
        colors={colors}
        notificationSettings={notificationSettings}
        onDatePickerChange={onDatePickerChange}
        onDayBefore={onDayBefore}
        onFlexibleDatePickerChange={onFlexibleDatePickerChange}
        onPressUpdateOnDayBefore={onPressUpdateOnDayBefore}
        onToggleNotifications={onToggleNotifications}
        onToggleNotificationSetting={onToggleNotificationSetting}
        openNotificationSettings={openNotificationSettings}
        reminderSettingsByType={reminderSettingsByType}
        reminderTime={reminderTime}
        reminderUiMode={reminderUiMode}
        scheduledWasteReminderCount={scheduledWasteReminderCount}
        schedulingStatus={schedulingStatus}
        selectedTypeKeys={selectedTypeKeys}
        setActiveFlexibleTimePicker={setActiveFlexibleTimePicker}
        setFlexibleLeadDays={setFlexibleLeadDays}
        setShowDatePicker={setShowDatePicker}
        showDatePicker={showDatePicker}
        showNotificationSettings={showNotificationSettings}
        styles={styles}
        tooltipRef={tooltipRef}
        usedTypes={usedTypes}
        wasteTexts={wasteTexts}
      />
      <DisruptionNotificationSection
        areControlsDisabled={areWasteReminderControlsDisabled}
        hasLocation={!!locationData}
        notificationSettings={disruptionNotificationSettings}
        onToggle={onToggleDisruption}
        styles={styles}
        types={disruptionTypes}
        wasteTexts={wasteTexts}
      />

      <View style={styles.spacer} />
    </ScrollView>

    <View
      style={[
        styles.paddingTop,
        styles.saveButtonContainer,
        getPositionStyleByNavigation({ navigationType }).position
      ]}
    >
      <Wrapper noPaddingBottom>
        <Button
          disabled={isSavingSettings}
          notFullWidth
          onPress={isSavingSettings ? undefined : onSaveSettings}
          title={wasteTexts.save}
        />
      </Wrapper>
    </View>
  </SafeAreaViewFlex>
);

type DisruptionNotificationSectionProps = {
  areControlsDisabled: boolean;
  hasLocation: boolean;
  notificationSettings: DisruptionNotificationSettings;
  onToggle: (typeKey: keyof DisruptionNotificationSettings, value: boolean) => void;
  styles: ReturnType<typeof createStyles>;
  types: WasteTypeData;
  wasteTexts: { [key: string]: string };
};

const DisruptionNotificationSection = ({
  areControlsDisabled,
  hasLocation,
  notificationSettings,
  onToggle,
  styles,
  types,
  wasteTexts
}: DisruptionNotificationSectionProps) => {
  const entries = Object.entries(types) as [
    keyof DisruptionNotificationSettings,
    WasteTypeData[string]
  ][];
  if (!entries.length) return null;

  return (
    <Wrapper style={styles.paddingHorizontal}>
      <WrapperVertical style={styles.mediumPaddingVertical}>
        <RegularText big>{wasteTexts.disruptionNotificationsHeading}</RegularText>
      </WrapperVertical>
      <View style={styles.borderRadius}>
        {entries.map(([typeKey, type], index) => {
          const needsLocation = typeKey === 'disruption_location';
          const disabled = areControlsDisabled || (needsLocation && !hasLocation);
          return (
            <View key={typeKey}>
              <ListItem
                bottomDivider={index < entries.length - 1}
                containerStyle={styles.listItemContainer}
                accessible={false}
              >
                <ListItem.Content>
                  <BoldText small>{type.label}</BoldText>
                </ListItem.Content>
                <Switch
                  accessibilityLabel={type.label}
                  isDisabled={disabled}
                  switchValue={notificationSettings[typeKey]}
                  toggleSwitch={() =>
                    disabled ? undefined : onToggle(typeKey, !notificationSettings[typeKey])
                  }
                />
              </ListItem>
              {needsLocation && !hasLocation && (
                <RegularText small placeholder>
                  {wasteTexts.selectWasteLocationForDisruptionsHint}
                </RegularText>
              )}
            </View>
          );
        })}
      </View>
    </Wrapper>
  );
};

type LegacyGlobalReminderSettingsProps = {
  areWasteReminderControlsDisabled: boolean;
  colors: any;
  notificationSettings: { [key: string]: boolean };
  onDatePickerChange: (_: unknown, newTime?: Date) => void;
  onDayBefore: boolean;
  onPressUpdateOnDayBefore: (value: boolean) => void;
  onToggleNotificationSetting: (typeKey: string, value: boolean) => void;
  reminderTime: Date;
  selectedTypeKeys: string[];
  setShowDatePicker: React.Dispatch<React.SetStateAction<boolean>>;
  showDatePicker: boolean;
  styles: ReturnType<typeof createStyles>;
  tooltipRef: React.MutableRefObject<TooltipRef | null>;
  usedTypes?: WasteTypeData;
  wasteTexts: { [key: string]: string };
};

const LegacyGlobalReminderSettings = ({
  areWasteReminderControlsDisabled,
  colors,
  notificationSettings,
  onDatePickerChange,
  onDayBefore,
  onPressUpdateOnDayBefore,
  onToggleNotificationSetting,
  reminderTime,
  selectedTypeKeys,
  setShowDatePicker,
  showDatePicker,
  styles,
  tooltipRef,
  usedTypes,
  wasteTexts
}: LegacyGlobalReminderSettingsProps) => (
  <>
    <WrapperHorizontal>
      <Divider style={styles.divider} />
      <LegacyDayBeforeSelector
        areWasteReminderControlsDisabled={areWasteReminderControlsDisabled}
        colors={colors}
        onDayBefore={onDayBefore}
        onPressUpdateOnDayBefore={onPressUpdateOnDayBefore}
        styles={styles}
        tooltipRef={tooltipRef}
        wasteTexts={wasteTexts}
      />
      <ListItem
        containerStyle={[
          styles.borderRadiusBottom,
          styles.listItemContainer,
          { paddingVertical: normalize(11.5) }
        ]}
        accessibilityLabel={`(${wasteTexts.timeOfDay}) ${consts.a11yLabel.button}`}
      >
        <ListItem.Content>
          <BoldText small>{wasteTexts.timeOfDay}</BoldText>
        </ListItem.Content>
        <TouchableOpacity
          disabled={areWasteReminderControlsDisabled}
          onPress={areWasteReminderControlsDisabled ? undefined : () => setShowDatePicker(true)}
        >
          <View
            style={[
              styles.smallBorderRadius,
              styles.timeContainer,
              areWasteReminderControlsDisabled && styles.disabledControl
            ]}
          >
            <RegularText small>{formatTime(reminderTime)} Uhr</RegularText>
          </View>
        </TouchableOpacity>
        {device.platform === 'ios' && (
          <Modal
            animationType="none"
            transparent={true}
            visible={showDatePicker}
            supportedOrientations={['landscape', 'portrait']}
          >
            <View style={styles.modalContainer}>
              <View style={styles.dateTimePickerContainerIOS}>
                <SafeAreaView>
                  <WrapperHorizontal style={styles.paddingTop}>
                    <WrapperRow spaceBetween>
                      <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                        <BoldText primary>{texts.dateTimePicker.cancel}</BoldText>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                        <BoldText primary>{texts.dateTimePicker.ok}</BoldText>
                      </TouchableOpacity>
                    </WrapperRow>
                  </WrapperHorizontal>

                  <DateTimePicker
                    display="spinner"
                    mode="time"
                    onChange={onDatePickerChange}
                    style={styles.dateTimePickerIOS}
                    textColor={colors.darkText}
                    value={reminderTime}
                  />
                </SafeAreaView>
              </View>
            </View>
          </Modal>
        )}
        {device.platform === 'android' && showDatePicker && (
          <View style={styles.dateTimePickerContainerAndroid}>
            <DateTimePicker mode="time" onChange={onDatePickerChange} value={reminderTime} />
          </View>
        )}
      </ListItem>
      <Divider style={styles.divider} />
    </WrapperHorizontal>
    {!!selectedTypeKeys?.length && !!usedTypes && !_isEmpty(notificationSettings) && (
      <LegacyNotificationTypeList
        areWasteReminderControlsDisabled={areWasteReminderControlsDisabled}
        notificationSettings={notificationSettings}
        onToggleNotificationSetting={onToggleNotificationSetting}
        selectedTypeKeys={selectedTypeKeys}
        styles={styles}
        usedTypes={usedTypes}
      />
    )}
  </>
);

type WasteTypeSelectionListProps = {
  onToggleTypeSetting: (typeKey: string, value: boolean) => void;
  styles: ReturnType<typeof createStyles>;
  typeSettings: { [key: string]: boolean };
  usedTypeKeys: string[];
  usedTypes: WasteTypeData;
  wasteTexts: { [key: string]: string };
};

const WasteTypeSelectionList = ({
  onToggleTypeSetting,
  typeSettings,
  usedTypeKeys,
  usedTypes,
  wasteTexts,
  styles
}: WasteTypeSelectionListProps) => (
  <WrapperVertical style={[styles.paddingHorizontal]}>
    <WrapperVertical style={styles.mediumPaddingVertical}>
      <RegularText big>{wasteTexts.chooseCategory}</RegularText>
    </WrapperVertical>
    <View style={styles.borderRadius}>
      {[...usedTypeKeys].sort(compareAlphabetically).map((item, index, sortedUsedTypeKeys) => (
        <ListItem
          key={keyExtractor(item, index)}
          bottomDivider={index < sortedUsedTypeKeys.length - 1}
          containerStyle={styles.listItemContainer}
          accessible={false}
        >
          <ListItem.Content>{renderWasteTypeLabel(usedTypes[item])}</ListItem.Content>
          <Switch
            accessibilityLabel={usedTypes[item].label}
            isDisabled={false}
            switchValue={typeSettings[item]}
            toggleSwitch={() => onToggleTypeSetting(item, !typeSettings[item])}
          />
        </ListItem>
      ))}
    </View>
  </WrapperVertical>
);

type ReminderSettingsPanelProps = {
  activeFlexibleSlotTime?: string;
  activeFlexibleTimePicker?: { slotId: string; typeKey: string };
  areWasteReminderControlsDisabled: boolean;
  colors: { [key: string]: string };
  notificationSettings: { [key: string]: boolean };
  onDatePickerChange: (_: unknown, newTime?: Date) => void;
  onDayBefore: boolean;
  onFlexibleDatePickerChange: (_: unknown, newTime?: Date) => void;
  onPressUpdateOnDayBefore: (value: boolean) => void;
  onToggleNotifications: () => Promise<void>;
  onToggleNotificationSetting: (typeKey: string, value: boolean) => void;
  openNotificationSettings: () => void;
  reminderSettingsByType: WasteReminderSettingsByType;
  reminderTime: Date;
  reminderUiMode: ReturnType<typeof getWasteReminderUiMode>;
  scheduledWasteReminderCount?: number;
  schedulingStatus?: WasteReminderSchedulingStatus;
  selectedTypeKeys: string[];
  setActiveFlexibleTimePicker: React.Dispatch<
    React.SetStateAction<{ slotId: string; typeKey: string } | undefined>
  >;
  setFlexibleLeadDays: (typeKey: string, slotId: string, value: number) => void;
  setShowDatePicker: React.Dispatch<React.SetStateAction<boolean>>;
  showDatePicker: boolean;
  showNotificationSettings: boolean;
  styles: ReturnType<typeof createStyles>;
  tooltipRef: React.MutableRefObject<TooltipRef | null>;
  usedTypes?: WasteTypeData;
  wasteTexts: { [key: string]: string };
};

const ReminderSchedulingHint = ({
  schedulingStatus,
  styles,
  wasteTexts
}: Pick<ReminderSettingsPanelProps, 'schedulingStatus' | 'styles' | 'wasteTexts'>) => {
  if (schedulingStatus !== 'permission-required' && schedulingStatus !== 'failed') return null;

  return (
    <WrapperVertical
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={styles.pushDisabledHint}
    >
      <BoldText small>
        {schedulingStatus === 'permission-required'
          ? wasteTexts.wasteReminderPermissionTitle
          : wasteTexts.wasteReminderFailedTitle}
      </BoldText>
      <RegularText small placeholder>
        {schedulingStatus === 'permission-required'
          ? wasteTexts.wasteReminderPermissionBody
          : wasteTexts.wasteReminderFailedBody}
      </RegularText>
      {schedulingStatus === 'failed' && (
        <TouchableOpacity
          accessibilityLabel={wasteTexts.wasteReminderFailedAction}
          accessibilityRole="button"
          onPress={requestWasteReminderManualRetry}
        >
          <RegularText small primary underline>
            {wasteTexts.wasteReminderFailedAction}
          </RegularText>
        </TouchableOpacity>
      )}
      {(schedulingStatus === 'permission-required' || device.platform === 'android') && (
        <TouchableOpacity
          accessibilityLabel={wasteTexts.wasteReminderPermissionAction}
          accessibilityRole="button"
          onPress={() => Linking.openSettings()}
        >
          <RegularText small primary underline>
            {wasteTexts.wasteReminderPermissionAction}
          </RegularText>
        </TouchableOpacity>
      )}
    </WrapperVertical>
  );
};

const ReminderSettingsPanel = ({
  activeFlexibleSlotTime,
  activeFlexibleTimePicker,
  areWasteReminderControlsDisabled,
  colors,
  notificationSettings,
  onDatePickerChange,
  onDayBefore,
  onFlexibleDatePickerChange,
  onPressUpdateOnDayBefore,
  onToggleNotifications,
  onToggleNotificationSetting,
  openNotificationSettings,
  reminderSettingsByType,
  reminderTime,
  reminderUiMode,
  scheduledWasteReminderCount,
  schedulingStatus,
  selectedTypeKeys,
  setActiveFlexibleTimePicker,
  setFlexibleLeadDays,
  setShowDatePicker,
  showDatePicker,
  showNotificationSettings,
  styles,
  tooltipRef,
  usedTypes,
  wasteTexts
}: ReminderSettingsPanelProps) => (
  <>
    <Wrapper style={[styles.noPaddingBottom, styles.paddingHorizontal]}>
      <WrapperVertical style={styles.mediumPaddingVertical}>
        <RegularText big>{wasteTexts.reminders}</RegularText>
        {showNotificationSettings && scheduledWasteReminderCount !== undefined && (
          <WrapperVertical noPaddingBottom>
            <RegularText small placeholder>
              {wasteTexts.scheduledWasteReminderCount(scheduledWasteReminderCount)}
            </RegularText>
          </WrapperVertical>
        )}
      </WrapperVertical>
      {areWasteReminderControlsDisabled && (
        <WrapperVertical style={styles.pushDisabledHint}>
          <RegularText small placeholder>
            {wasteTexts.notificationsDisabledHint}
          </RegularText>
          <TouchableOpacity onPress={openNotificationSettings}>
            <RegularText small primary underline>
              {wasteTexts.notificationSettingsLink}
            </RegularText>
          </TouchableOpacity>
        </WrapperVertical>
      )}
      <ReminderSchedulingHint
        schedulingStatus={schedulingStatus}
        styles={styles}
        wasteTexts={wasteTexts}
      />
      <ListItem containerStyle={[styles.borderRadius, styles.listItemContainer]} accessible={false}>
        <ListItem.Content>
          <BoldText small>{wasteTexts.notificationsOn}</BoldText>
        </ListItem.Content>
        <Switch
          accessibilityLabel={wasteTexts.notificationsOn}
          isDisabled={areWasteReminderControlsDisabled}
          switchValue={showNotificationSettings}
          toggleSwitch={onToggleNotifications}
        />
      </ListItem>
    </Wrapper>
    <Collapsible collapsed={!showNotificationSettings}>
      {reminderUiMode === 'legacy-global' && (
        <LegacyGlobalReminderSettings
          areWasteReminderControlsDisabled={areWasteReminderControlsDisabled}
          colors={colors}
          notificationSettings={notificationSettings}
          onDatePickerChange={onDatePickerChange}
          onDayBefore={onDayBefore}
          onPressUpdateOnDayBefore={onPressUpdateOnDayBefore}
          onToggleNotificationSetting={onToggleNotificationSetting}
          reminderTime={reminderTime}
          selectedTypeKeys={selectedTypeKeys}
          setShowDatePicker={setShowDatePicker}
          showDatePicker={showDatePicker}
          styles={styles}
          tooltipRef={tooltipRef}
          usedTypes={usedTypes}
          wasteTexts={wasteTexts}
        />
      )}
      {reminderUiMode === 'flexible-per-type' && !!usedTypes && !!selectedTypeKeys?.length && (
        <FlexiblePerTypeReminderSettings
          activeFlexibleTimePicker={activeFlexibleTimePicker}
          areWasteReminderControlsDisabled={areWasteReminderControlsDisabled}
          colors={colors}
          notificationSettings={notificationSettings}
          onFlexibleDatePickerChange={onFlexibleDatePickerChange}
          onToggleNotificationSetting={onToggleNotificationSetting}
          reminderSettingsByType={reminderSettingsByType}
          selectedTypeKeys={selectedTypeKeys}
          setActiveFlexibleTimePicker={setActiveFlexibleTimePicker}
          setFlexibleLeadDays={setFlexibleLeadDays}
          styles={styles}
          usedTypes={usedTypes}
          wasteTexts={wasteTexts}
        />
      )}
      {device.platform === 'ios' && activeFlexibleSlotTime && (
        <Modal
          animationType="none"
          transparent={true}
          visible={!!activeFlexibleTimePicker}
          supportedOrientations={['landscape', 'portrait']}
        >
          <View style={styles.modalContainer}>
            <View style={styles.dateTimePickerContainerIOS}>
              <SafeAreaView>
                <WrapperHorizontal style={styles.paddingTop}>
                  <WrapperRow spaceBetween>
                    <TouchableOpacity onPress={() => setActiveFlexibleTimePicker(undefined)}>
                      <BoldText primary>{texts.dateTimePicker.cancel}</BoldText>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setActiveFlexibleTimePicker(undefined)}>
                      <BoldText primary>{texts.dateTimePicker.ok}</BoldText>
                    </TouchableOpacity>
                  </WrapperRow>
                </WrapperHorizontal>

                <DateTimePicker
                  display="spinner"
                  mode="time"
                  onChange={onFlexibleDatePickerChange}
                  style={styles.dateTimePickerIOS}
                  textColor={colors.darkText}
                  value={buildReminderTimeDate(activeFlexibleSlotTime)}
                />
              </SafeAreaView>
            </View>
          </View>
        </Modal>
      )}
    </Collapsible>
  </>
);

type LegacyDayBeforeSelectorProps = {
  areWasteReminderControlsDisabled: boolean;
  colors: { surface: string; shadowRgba: string };
  onDayBefore: boolean;
  onPressUpdateOnDayBefore: (value: boolean) => void;
  styles: ReturnType<typeof createStyles>;
  tooltipRef: React.MutableRefObject<TooltipRef | null>;
  wasteTexts: { [key: string]: string };
};

const LegacyDayBeforeSelector = ({
  areWasteReminderControlsDisabled,
  colors,
  onDayBefore,
  onPressUpdateOnDayBefore,
  styles,
  tooltipRef,
  wasteTexts
}: LegacyDayBeforeSelectorProps) => (
  <ListItem
    bottomDivider
    containerStyle={[styles.borderRadiusTop, styles.listItemContainer]}
    accessibilityLabel={`(${wasteTexts.daysBefore}) ${consts.a11yLabel.button}`}
  >
    <ListItem.Content>
      <BoldText small>{wasteTexts.daysBefore}</BoldText>
    </ListItem.Content>
    {areWasteReminderControlsDisabled ? (
      <WrapperRow itemsCenter>
        <RegularText small placeholder style={{ paddingVertical: normalize(4.85) }}>
          {onDayBefore ? wasteTexts.oneDayBefore : wasteTexts.sameDay}{' '}
        </RegularText>
        <Icon.KeyboardArrowUpDown size={normalize(14)} />
      </WrapperRow>
    ) : (
      <Tooltip
        ref={tooltipRef}
        backgroundColor={colors.surface}
        containerStyle={[styles.borderRadius, styles.tooltipContainer]}
        height={normalize(70)}
        popover={
          <TouchableWithoutFeedback onPress={(event) => event.stopPropagation()}>
            <View
              onTouchStart={(event) => event.stopPropagation()}
              style={[styles.tooltipTouchableArea, styles.tooltipContent]}
            >
              <TouchableOpacity onPress={() => onPressUpdateOnDayBefore(false)}>
                <RegularText primary={!onDayBefore} style={styles.tooltipSelection}>
                  {wasteTexts.sameDay}
                </RegularText>
              </TouchableOpacity>
              <Divider style={styles.dividerSmall} />
              <TouchableOpacity onPress={() => onPressUpdateOnDayBefore(true)}>
                <RegularText primary={onDayBefore} style={styles.tooltipSelection}>
                  {wasteTexts.oneDayBefore}
                </RegularText>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        }
        width={normalize(160)}
        withOverlay={device.platform === 'android'}
        overlayColor={colors.shadowRgba}
        withPointer={false}
      >
        <WrapperRow itemsCenter>
          <RegularText small primary style={{ paddingVertical: normalize(4.85) }}>
            {onDayBefore ? wasteTexts.oneDayBefore : wasteTexts.sameDay}{' '}
          </RegularText>
          <Icon.KeyboardArrowUpDown size={normalize(14)} />
        </WrapperRow>
      </Tooltip>
    )}
  </ListItem>
);

type LegacyNotificationTypeListProps = {
  areWasteReminderControlsDisabled: boolean;
  notificationSettings: { [key: string]: boolean };
  onToggleNotificationSetting: (typeKey: string, value: boolean) => void;
  selectedTypeKeys: string[];
  styles: ReturnType<typeof createStyles>;
  usedTypes: WasteTypeData;
};

const LegacyNotificationTypeList = ({
  areWasteReminderControlsDisabled,
  notificationSettings,
  onToggleNotificationSetting,
  selectedTypeKeys,
  styles,
  usedTypes
}: LegacyNotificationTypeListProps) => (
  <WrapperHorizontal>
    <View style={styles.borderRadius}>
      {selectedTypeKeys
        .filter((key) => usedTypes[key])
        .sort(compareAlphabetically)
        .map((item, index, filteredSelectedTypeKeys) => (
          <ListItem
            key={keyExtractor(item, index)}
            bottomDivider={index < filteredSelectedTypeKeys.length - 1}
            containerStyle={styles.listItemContainer}
            accessible={false}
          >
            <ListItem.Content>{renderWasteTypeLabel(usedTypes[item])}</ListItem.Content>
            <Switch
              accessibilityLabel={usedTypes[item].label}
              isDisabled={areWasteReminderControlsDisabled}
              switchValue={notificationSettings[item]}
              toggleSwitch={() =>
                areWasteReminderControlsDisabled
                  ? undefined
                  : onToggleNotificationSetting(item, !notificationSettings[item])
              }
            />
          </ListItem>
        ))}
    </View>
  </WrapperHorizontal>
);

type FlexiblePerTypeReminderSettingsProps = {
  activeFlexibleTimePicker?: { slotId: string; typeKey: string };
  areWasteReminderControlsDisabled: boolean;
  colors: { [key: string]: string };
  notificationSettings: { [key: string]: boolean };
  onFlexibleDatePickerChange: (_: unknown, newTime?: Date) => void;
  onToggleNotificationSetting: (typeKey: string, value: boolean) => void;
  reminderSettingsByType: WasteReminderSettingsByType;
  selectedTypeKeys: string[];
  setActiveFlexibleTimePicker: React.Dispatch<
    React.SetStateAction<{ slotId: string; typeKey: string } | undefined>
  >;
  setFlexibleLeadDays: (typeKey: string, slotId: string, value: number) => void;
  styles: ReturnType<typeof createStyles>;
  usedTypes: WasteTypeData;
  wasteTexts: { [key: string]: string };
};

const FlexiblePerTypeReminderSettings = ({
  activeFlexibleTimePicker,
  areWasteReminderControlsDisabled,
  colors,
  notificationSettings,
  onFlexibleDatePickerChange,
  onToggleNotificationSetting,
  reminderSettingsByType,
  selectedTypeKeys,
  setActiveFlexibleTimePicker,
  setFlexibleLeadDays,
  styles,
  usedTypes,
  wasteTexts
}: FlexiblePerTypeReminderSettingsProps) => (
  <WrapperHorizontal>
    {selectedTypeKeys
      .filter((key) => usedTypes[key])
      .sort(compareAlphabetically)
      .map((typeKey) => {
        const normalizedSlots = normalizePushReminderSlots(usedTypes[typeKey]);
        const isPushReminderEnabled = normalizedSlots.slots.length > 0;
        const isNotificationEnabled = isPushReminderEnabled && !!notificationSettings[typeKey];
        const isTypeReminderDisabled = !isPushReminderEnabled || areWasteReminderControlsDisabled;
        const configuredSlots = normalizedSlots.slots.filter(
          (slot) => !!reminderSettingsByType[typeKey]?.reminders[slot.id]
        );

        return (
          <View key={typeKey}>
            <ListItem containerStyle={styles.listItemContainer} accessible={false} topDivider>
              <ListItem.Content>{renderWasteTypeLabel(usedTypes[typeKey])}</ListItem.Content>
              <Switch
                accessibilityLabel={usedTypes[typeKey].label}
                isDisabled={isTypeReminderDisabled}
                switchValue={isNotificationEnabled}
                toggleSwitch={() =>
                  isTypeReminderDisabled
                    ? undefined
                    : onToggleNotificationSetting(typeKey, !isNotificationEnabled)
                }
              />
            </ListItem>
            <Collapsible collapsed={!isNotificationEnabled || !configuredSlots.length}>
              {configuredSlots.map((slot, slotIndex) => {
                const slotSetting = reminderSettingsByType[typeKey]?.reminders[slot.id];

                if (!slotSetting) {
                  return null;
                }

                const tooltipHeight = normalize(Math.min(260, 34 * (slot.maxLeadDays + 1)));

                return (
                  <View key={`${typeKey}-${slot.id}`}>
                    {configuredSlots.length > 1 && (
                      <View
                        style={[
                          styles.flexibleReminderHeading,
                          slotIndex !== 0 && { paddingTop: normalize(8) }
                        ]}
                      >
                        <RegularText smallest>{`${slotIndex + 1}. ${
                          wasteTexts.reminder
                        }`}</RegularText>
                      </View>
                    )}
                    <ListItem
                      containerStyle={[styles.flexibleReminderListItem, styles.listItemContainer]}
                      accessibilityLabel={`(${wasteTexts.daysBefore}) ${consts.a11yLabel.button}`}
                    >
                      <ListItem.Content>
                        <BoldText small>{wasteTexts.daysBefore}</BoldText>
                      </ListItem.Content>
                      <FlexibleLeadDaysTooltip
                        styles={styles}
                        colors={colors}
                        isDisabled={areWasteReminderControlsDisabled}
                        maxLeadDays={slot.maxLeadDays}
                        onSelectLeadDays={setFlexibleLeadDays}
                        selectedLeadDays={slotSetting.leadDays}
                        slotId={slot.id}
                        tooltipHeight={tooltipHeight}
                        typeKey={typeKey}
                        wasteTexts={wasteTexts}
                      />
                    </ListItem>
                    <ListItem
                      containerStyle={[
                        styles.flexibleReminderListItem,
                        styles.listItemContainer,
                        { paddingBottom: normalize(16), paddingTop: normalize(4) }
                      ]}
                      accessibilityLabel={`(${wasteTexts.timeOfDay}) ${consts.a11yLabel.button}`}
                    >
                      <ListItem.Content>
                        <BoldText small>{wasteTexts.timeOfDay}</BoldText>
                      </ListItem.Content>
                      <TouchableOpacity
                        disabled={areWasteReminderControlsDisabled}
                        onPress={
                          areWasteReminderControlsDisabled
                            ? undefined
                            : () => setActiveFlexibleTimePicker({ slotId: slot.id, typeKey })
                        }
                      >
                        <View
                          style={[
                            styles.smallBorderRadius,
                            styles.timeContainer,
                            styles.flexibleTimeContainer,
                            areWasteReminderControlsDisabled && styles.disabledControl
                          ]}
                        >
                          <RegularText small>
                            {formatReminderTimeString(slotSetting.time)} Uhr
                          </RegularText>
                        </View>
                      </TouchableOpacity>
                    </ListItem>
                    {device.platform === 'android' &&
                      activeFlexibleTimePicker?.typeKey === typeKey &&
                      activeFlexibleTimePicker?.slotId === slot.id && (
                        <View style={styles.dateTimePickerContainerAndroid}>
                          <DateTimePicker
                            mode="time"
                            onChange={onFlexibleDatePickerChange}
                            value={buildReminderTimeDate(slotSetting.time)}
                          />
                        </View>
                      )}
                  </View>
                );
              })}
            </Collapsible>
          </View>
        );
      })}
  </WrapperHorizontal>
);

const buildReminderSettingsFromRegistrations = (
  usedTypes: WasteTypeData,
  registrations: Array<WasteReminderRegistration & { active?: boolean }>
): WasteReminderSettingsByType => {
  const reminderSettingsByType = buildDefaultReminderSettingsByType(usedTypes);

  Object.entries(reminderSettingsByType).forEach(([, typeSetting]) => {
    Object.keys(typeSetting.reminders).forEach((slotId) => {
      typeSetting.reminders[slotId].enabled = false;
    });
    typeSetting.enabled = false;
  });

  registrations.forEach((registration) => {
    const typeSetting = reminderSettingsByType[registration.typeKey];
    const slotSetting = typeSetting?.reminders[registration.slotId];

    if (!typeSetting || !slotSetting || registration.active === false) {
      return;
    }

    typeSetting.enabled = true;
    typeSetting.reminders[registration.slotId] = {
      enabled: true,
      leadDays: registration.leadDays,
      storeId: registration.storeId,
      time: registration.time
    };
  });

  return reminderSettingsByType;
};

const buildReminderSettingsFromServerSettings = (
  usedTypes: WasteTypeData,
  serverSettings: WasteReminderSettingJson[]
): WasteReminderSettingsByType =>
  buildReminderSettingsFromRegistrations(
    usedTypes,
    serverSettings.map((setting) => ({
      active: true,
      leadDays: setting.notify_days_before,
      slotId: setting.reminder_slot_id ?? 'default',
      storeId: setting.id,
      time: formatDateAsReminderTime(new Date(setting.notify_at)),
      typeKey: setting.notify_for_waste_type
    }))
  );

const buildStoredSettingsFromLocalPayload = (
  payload: WasteReminderServerSyncPayload
): WasteReminderRegistration[] => {
  if (payload.activeReminderRegistrations?.length) {
    return payload.activeReminderRegistrations
      .filter((registration) => registration.active)
      .map((registration) => ({
        leadDays: registration.leadDays,
        slotId: registration.slotId,
        storeId: registration.storeId,
        time: registration.time,
        typeKey: registration.typeKey
      }));
  }

  return payload.usedTypeKeys
    .filter((typeKey) => !!payload.notificationSettings[typeKey])
    .map((typeKey) => ({
      leadDays: payload.onDayBefore ? 1 : 0,
      slotId: 'default',
      storeId: payload.activeTypes[typeKey]?.storeId,
      time: formatDateAsReminderTime(
        payload.reminderTime instanceof Date ? payload.reminderTime : new Date(payload.reminderTime)
      ),
      typeKey
    }));
};

const buildReminderTimeDate = (time: string) => {
  const [hours = '0', minutes = '0'] = time.split(':');
  const reminderTime = new Date('2000-01-01T00:00:00.000+01:00');

  reminderTime.setHours(Number(hours) || 0, Number(minutes) || 0, 0, 0);

  return reminderTime;
};

const formatDateAsReminderTime = (date: Date) => formatWasteReminderTime(date);

const formatReminderTimeString = (time: string) => formatTime(buildReminderTimeDate(time));

const getLeadDayOptions = (maxLeadDays: number) =>
  Array.from({ length: maxLeadDays + 1 }, (_, index) => index);

type FlexibleLeadDaysTooltipProps = {
  colors: { [key: string]: string };
  isDisabled?: boolean;
  maxLeadDays: number;
  onSelectLeadDays: (typeKey: string, slotId: string, value: number) => void;
  selectedLeadDays: number;
  slotId: string;
  styles: ReturnType<typeof createStyles>;
  tooltipHeight: number;
  typeKey: string;
  wasteTexts: { [key: string]: string };
};

const FlexibleLeadDaysTooltip = ({
  colors,
  isDisabled = false,
  maxLeadDays,
  onSelectLeadDays,
  selectedLeadDays,
  slotId,
  styles,
  tooltipHeight,
  typeKey,
  wasteTexts
}: FlexibleLeadDaysTooltipProps) => {
  const tooltipRef = useRef<TooltipRef | null>(null);
  const selectLeadDays = useCallback(
    (leadDays: number) => {
      tooltipRef.current?.toggleTooltip();
      onSelectLeadDays(typeKey, slotId, leadDays);
    },
    [onSelectLeadDays, slotId, typeKey]
  );

  if (isDisabled) {
    return (
      <WrapperRow itemsCenter>
        <RegularText small placeholder>
          {getLeadDaysLabel(selectedLeadDays, wasteTexts)}{' '}
        </RegularText>
        <Icon.KeyboardArrowUpDown size={normalize(14)} />
      </WrapperRow>
    );
  }

  return (
    <Tooltip
      ref={tooltipRef}
      backgroundColor={colors.surface}
      containerStyle={[styles.borderRadius, styles.tooltipContainer]}
      height={tooltipHeight}
      popover={
        <TouchableWithoutFeedback onPress={(event) => event.stopPropagation()}>
          <View
            onTouchStart={(event) => event.stopPropagation()}
            style={styles.tooltipTouchableArea}
          >
            <ScrollView
              alwaysBounceHorizontal={false}
              bounces
              contentContainerStyle={styles.tooltipContent}
              contentOffset={{
                x: 0,
                y: getFlexibleLeadDaysTooltipScrollY(selectedLeadDays, maxLeadDays, tooltipHeight)
              }}
              directionalLockEnabled
              horizontal={false}
              showsVerticalScrollIndicator={false}
              style={styles.tooltipScrollView}
            >
              {getLeadDayOptions(maxLeadDays).map((leadDays) => (
                <Fragment key={`${slotId}-${leadDays}`}>
                  <TouchableOpacity onPress={() => selectLeadDays(leadDays)}>
                    <RegularText
                      primary={selectedLeadDays === leadDays}
                      style={styles.tooltipSelection}
                    >
                      {getLeadDaysLabel(leadDays, wasteTexts)}
                    </RegularText>
                  </TouchableOpacity>
                  {leadDays < maxLeadDays && <Divider style={styles.dividerSmall} />}
                </Fragment>
              ))}
            </ScrollView>
          </View>
        </TouchableWithoutFeedback>
      }
      width={normalize(160)}
      withOverlay={device.platform === 'android'}
      overlayColor={colors.shadowRgba}
      withPointer={false}
    >
      <WrapperRow itemsCenter>
        <RegularText small primary>
          {getLeadDaysLabel(selectedLeadDays, wasteTexts)}{' '}
        </RegularText>
        <Icon.KeyboardArrowUpDown size={normalize(14)} />
      </WrapperRow>
    </Tooltip>
  );
};

const getLeadDaysLabel = (leadDays: number, wasteTexts: { [key: string]: string }) => {
  if (leadDays === 0) {
    return wasteTexts.sameDay;
  }

  if (leadDays === 1) {
    return wasteTexts.oneDayBefore;
  }

  return `${leadDays} ${wasteTexts.xDaysBefore}`;
};

const createStyles = (colors) => ({
  borderRadius: {
    borderRadius: normalize(10)
  },

  smallBorderRadius: {
    borderRadius: normalize(6)
  },

  borderRadiusTop: {
    borderTopLeftRadius: normalize(10),
    borderTopRightRadius: normalize(10)
  },

  borderRadiusBottom: {
    borderBottomLeftRadius: normalize(10),
    borderBottomRightRadius: normalize(10)
  },

  container: {
    backgroundColor: colors.surface
  },

  divider: {
    backgroundColor: colors.placeholder
  },

  dividerSmall: {
    backgroundColor: colors.placeholder,
    marginVertical: normalize(4),
    width: normalize(136)
  },
  disabledControl: {
    opacity: 0.45
  },
  flexibleReminderListItem: {
    paddingLeft: normalize(28)
  },
  flexibleReminderHeading: {
    paddingBottom: normalize(4),
    paddingLeft: normalize(28),
    paddingTop: normalize(10)
  },
  flexibleTimeContainer: {
    marginRight: 0
  },

  listItemContainer: {
    backgroundColor: colors.surface,
    paddingHorizontal: 0
  },

  mediumPaddingVertical: {
    paddingBottom: normalize(8),
    paddingTop: normalize(8)
  },

  noPaddingBottom: {
    paddingBottom: 0
  },

  paddingHorizontal: {
    paddingHorizontal: normalize(16)
  },

  paddingTop: {
    paddingTop: normalize(14)
  },
  pushDisabledHint: {
    paddingBottom: normalize(10)
  },
  dateTimePickerContainerAndroid: {
    marginLeft: normalize(-14)
  },

  dateTimePickerContainerIOS: {
    backgroundColor: colors.surface
  },

  dateTimePickerIOS: {
    alignSelf: 'center'
  },

  modalContainer: {
    backgroundColor: colors.overlayRgba,
    flex: 1,
    justifyContent: 'flex-end'
  },

  timeContainer: {
    backgroundColor: colors.shadowRgba,
    paddingVertical: normalize(6),
    paddingHorizontal: normalize(10),
    ...Platform.select({
      ios: {
        marginRight: normalize(-14)
      },
      android: {
        marginRight: 0
      }
    })
  },

  resultsList: {
    padding: normalize(14)
  },

  saveButtonContainer: {
    alignSelf: 'center',
    position: 'absolute',
    width: '100%'
  },

  spacer: {
    height: normalize(70)
  },

  tooltipContainer: {
    borderColor: colors.shadowRgba,
    borderWidth: StyleSheet.hairlineWidth,
    left: 'auto',
    padding: 0,
    right: normalize(20),
    shadowColor: colors.shadowRgba,
    shadowOffset: {
      width: 0,
      height: 6
    },
    shadowOpacity: 1,
    shadowRadius: 8
  },
  tooltipContent: {
    padding: normalize(10)
  },
  tooltipScrollView: {
    maxHeight: normalize(260)
  },
  tooltipSelection: {
    paddingVertical: normalize(2)
  },
  tooltipTouchableArea: {
    alignSelf: 'stretch'
  }
});
