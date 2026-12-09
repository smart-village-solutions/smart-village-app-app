import { decodeHTMLStrict } from 'entities';
import _isEmpty from 'lodash/isEmpty';
import React, {
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { AppState, DeviceEventEmitter, FlatList } from 'react-native';
import { useQuery } from 'react-query';

import { NetworkContext } from '../../NetworkProvider';
import { ReactQueryClient } from '../../ReactQueryClient';
import { SettingsContext } from '../../SettingsProvider';
import { texts } from '../../config';
import { EVENT_CATEGORY_TAG } from '../../helpers/eventReminderPlan';
import {
  addExcludeNotificationConfigurationOnServer,
  getExcludeNotificationConfigurationFromServer,
  getInAppPermission,
  getLocalNotificationPermission,
  getPushTokenFromStorage,
  loadRegisteredPushPreferences,
  PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT,
  PUSH_NOTIFICATION_PREFERENCES_RESTORED_EVENT,
  PUSH_NOTIFICATION_TOKEN_CHANGED_EVENT
} from '../../pushNotifications';
import {
  mergePushPreferenceBackup,
  PERSONALIZED_PUSH_SETTINGS,
  toCategoryPreferences,
  type CategoryPreference,
  type ExcludeMap
} from '../../pushNotifications/PersonalizedPushPreferences';
import { getQuery, QUERY_TYPES } from '../../queries';
import { onActivatePushNotifications, onDeactivatePushNotifications } from '../../screens';
import { LoadingSpinner } from '../LoadingSpinner';
import { SettingsToggle } from '../SettingsToggle';
import { RegularText } from '../Text';
import { Wrapper, WrapperHorizontal } from '../Wrapper';
import { addToStore, readFromStore, removeFromStore } from '../../helpers';

const DEFAULT_QUERY_VARIABLES = { tagList: ['news_item'] };

type Category = {
  id: string | number | null;
  name: string | null;
  tagList: string[] | string | null;
};

const keyExtractor = ({ key }: { key: string }) => key;

const renderPushFooter = (categories: React.ReactElement | undefined, children: ReactNode) =>
  children ? (
    <>
      {categories}
      <WrapperHorizontal>{children}</WrapperHorizontal>
    </>
  ) : (
    categories
  );

const tagListArray = (tag: unknown): string[] => {
  return Array.isArray(tag)
    ? tag
    : typeof tag === 'string'
    ? tag.split(',').map((x) => x.trim())
    : [];
};

const remoteCategories = (categories: Category[] | undefined, configuredTags: string[]) =>
  (categories ?? [])
    .flatMap((category) => {
      if (!category?.name || category.id == null) return [];
      const tags = tagListArray(category.tagList).filter(
        (tag) =>
          tag !== EVENT_CATEGORY_TAG && (!configuredTags.length || configuredTags.includes(tag))
      );
      return tags.length
        ? [{ id: String(category.id), name: decodeHTMLStrict(category.name), tags }]
        : [];
    })
    .sort((left, right) => left.name.localeCompare(right.name));

const getRemoteCategoryConfiguration = (queryVariables: { tagList?: unknown }) => {
  const tags = tagListArray(queryVariables.tagList);
  const configuredTags = tags.filter((tag) => tag !== EVENT_CATEGORY_TAG);
  return {
    configuredTags,
    hasRemoteTags: !tags.length || !!configuredTags.length,
    remoteQueryVariables: tags.includes(EVENT_CATEGORY_TAG)
      ? { ...queryVariables, tagList: configuredTags }
      : queryVariables
  };
};

const loadLegacyPreferences = async (
  token: string,
  configuredTags: string[],
  isCurrent: () => boolean
) => {
  const preferences = await getExcludeNotificationConfigurationFromServer(token);
  if (!preferences || !isCurrent()) return;
  const backup = await readFromStore(PERSONALIZED_PUSH_SETTINGS);
  if (!isCurrent()) return;

  const restored = mergePushPreferenceBackup(preferences, backup, configuredTags);
  if (!restored) return preferences;
  if (!(await addExcludeNotificationConfigurationOnServer(token, restored)) || !isCurrent()) return;
  await removeFromStore(PERSONALIZED_PUSH_SETTINGS);
  return restored;
};

const usePushPreferencesNetwork = (token: string | null, settledToken: string | null) => {
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const online = Boolean(isConnected && isMainserverUp);
  return { online, loadingPreferences: online && !!token && settledToken !== token };
};

export const PersonalizedPushSettings = ({
  children,
  footer,
  showRemotePush = true
}: {
  children?: ReactNode;
  footer?: (notificationsAllowed: boolean) => React.ReactElement;
  showRemotePush?: boolean;
}) => {
  const { globalSettings } = useContext(SettingsContext);
  const { settings = {} } = globalSettings;
  const { personalizedPush = {}, settingsScreenListItemTitles = {} } = settings;
  const queryVariables = personalizedPush.categories?.queryVariables || DEFAULT_QUERY_VARIABLES;
  const { configuredTags, hasRemoteTags, remoteQueryVariables } = useMemo(
    () => getRemoteCategoryConfiguration(queryVariables),
    [queryVariables]
  );
  const hasRemoteCategories = showRemotePush && !!personalizedPush.categories && hasRemoteTags;
  const hasEventReminders = !!footer || !!children;
  const showPushToggle = showRemotePush || hasEventReminders;

  const [permission, setPermission] = useState<boolean>(false);
  const [systemPermission, setSystemPermission] = useState(false);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [preferencesToken, setPreferencesToken] = useState<string | null>(null);
  const [settledPreferencesToken, setSettledPreferencesToken] = useState<string | null>(null);
  const notificationsAllowed = permission && systemPermission;
  const categoryToken = hasRemoteCategories && permission ? pushToken : null;
  const preferencesLoaded = !!categoryToken && preferencesToken === categoryToken;
  const { online, loadingPreferences } = usePushPreferencesNetwork(
    categoryToken,
    settledPreferencesToken
  );
  const operationInProgress = useRef(false);
  const [excludeCategoryIds, setExcludeCategoryIds] = useState<ExcludeMap>({});

  const { data, isLoading: loading } = useQuery(
    [QUERY_TYPES.CATEGORIES_FILTER, remoteQueryVariables],
    async () => {
      const client = await ReactQueryClient();

      return await client.request(getQuery(QUERY_TYPES.CATEGORIES_FILTER), remoteQueryVariables);
    },
    {
      enabled: hasRemoteCategories
    }
  );

  useEffect(() => {
    if (!showPushToggle) return;
    let revision = 0;

    const refresh = async () => {
      const check = ++revision;
      try {
        const [inAppPermission, storedToken] = await Promise.all([
          getInAppPermission(),
          showRemotePush ? getPushTokenFromStorage().catch(() => undefined) : null
        ]);

        if (check === revision) {
          setPermission(!!inAppPermission);
          if (storedToken !== undefined) setPushToken(storedToken);
        }
      } catch {
        console.warn('Could not load push notification settings.');
      } finally {
        if (check === revision && !operationInProgress.current) setBusy(false);
      }
    };
    const permissionChange = DeviceEventEmitter.addListener(
      PUSH_NOTIFICATION_PERMISSION_CHANGED_EVENT,
      refresh
    );
    const tokenChange = showRemotePush
      ? DeviceEventEmitter.addListener(PUSH_NOTIFICATION_TOKEN_CHANGED_EVENT, refresh)
      : undefined;
    void refresh();

    return () => {
      ++revision;
      permissionChange.remove();
      tokenChange?.remove();
    };
  }, [showPushToggle, showRemotePush]);

  useEffect(() => {
    if (!showPushToggle) return;
    let latestCheck = 0;
    const refresh = async () => {
      const check = ++latestCheck;
      const allowed = await getLocalNotificationPermission().catch(() => false);
      if (check === latestCheck) setSystemPermission(allowed);
    };
    const appStateChange = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
      else ++latestCheck;
    });
    void refresh();
    return () => {
      ++latestCheck;
      appStateChange.remove();
    };
  }, [showPushToggle]);

  useEffect(() => {
    if (!categoryToken || !online || preferencesLoaded) return;
    let revision = 0;

    const refresh = async () => {
      const check = ++revision;
      try {
        const categories = hasEventReminders
          ? await loadRegisteredPushPreferences(categoryToken)
          : await loadLegacyPreferences(categoryToken, configuredTags, () => check === revision);
        if (!categories || check !== revision) return;

        setExcludeCategoryIds(categories);
        setPreferencesToken(categoryToken);
      } catch {
        console.warn('Could not load push notification preferences.');
      } finally {
        if (check === revision) setSettledPreferencesToken(categoryToken);
      }
    };
    const subscription = hasEventReminders
      ? DeviceEventEmitter.addListener(PUSH_NOTIFICATION_PREFERENCES_RESTORED_EVENT, refresh)
      : undefined;
    void refresh();

    return () => {
      ++revision;
      subscription?.remove();
    };
  }, [categoryToken, configuredTags, hasEventReminders, online, preferencesLoaded]);

  const selectedCategoryIds = useMemo(
    () => toCategoryPreferences(excludeCategoryIds),
    [excludeCategoryIds]
  );

  const changeCategories = useCallback(
    async ({ id, tags }: CategoryPreference, excluded: boolean, revert: () => void) => {
      if (
        operationInProgress.current ||
        !notificationsAllowed ||
        !pushToken ||
        !preferencesLoaded
      ) {
        revert?.();
        return;
      }

      operationInProgress.current = true;
      setBusy(true);
      try {
        const nextCategories = { ...excludeCategoryIds };
        for (const tag of tags) {
          const entries = { ...nextCategories[tag] };
          if (excluded) entries[id] = {};
          else delete entries[id];
          nextCategories[tag] = entries;
        }
        const success = await addExcludeNotificationConfigurationOnServer(
          pushToken,
          nextCategories
        );
        if (success) setExcludeCategoryIds(nextCategories);
        else revert?.();
      } catch {
        console.warn('Could not save push notification preferences.');
        revert?.();
      } finally {
        operationInProgress.current = false;
        setBusy(false);
      }
    },
    [excludeCategoryIds, notificationsAllowed, preferencesLoaded, pushToken]
  );

  const onActivate = async (revert: () => void) => {
    if (operationInProgress.current) {
      revert?.();
      return;
    }

    operationInProgress.current = true;
    setBusy(true);
    try {
      const success = hasEventReminders
        ? await onActivatePushNotifications(revert, showRemotePush, true)
        : await onActivatePushNotifications(revert);

      if (!success) return;

      if (!hasEventReminders) setPushToken(await getPushTokenFromStorage());
      setPermission(true);
      setSystemPermission(await getLocalNotificationPermission().catch(() => false));
    } catch {
      console.warn('Could not activate personalized push notifications.');
      revert?.();
    } finally {
      operationInProgress.current = false;
      setBusy(false);
    }
  };

  const onDeactivate = async (revert: () => void) => {
    if (operationInProgress.current) {
      revert?.();
      return;
    }

    operationInProgress.current = true;
    setBusy(true);
    try {
      // Event-reminder opt-out is local first. Remote sync backs up the server preferences.
      if (!hasEventReminders && preferencesLoaded) {
        await addToStore(PERSONALIZED_PUSH_SETTINGS, selectedCategoryIds);
      }

      const success = hasEventReminders
        ? await onDeactivatePushNotifications(revert, showRemotePush, true)
        : await onDeactivatePushNotifications(revert);

      if (!success) return;

      setPermission(false);
      setPushToken(null);
      setPreferencesToken(null);
      setSettledPreferencesToken(null);
    } catch {
      console.warn('Could not deactivate personalized push notifications.');
      revert?.();
    } finally {
      operationInProgress.current = false;
      setBusy(false);
    }
  };

  const categories = useMemo(
    () => remoteCategories(hasRemoteCategories ? data?.categories : undefined, configuredTags),
    [configuredTags, data, hasRemoteCategories]
  );

  const listItems = useMemo(() => {
    const toToggle = (category: CategoryPreference & { name: string }) => {
      const { id, tags, name } = category;
      const isExcluded = !tags.some((tag) => {
        const value = excludeCategoryIds?.[tag]?.[id];

        return value !== undefined && _isEmpty(value);
      });

      return {
        key: id,
        item: {
          bottomDivider: true,
          isDisabled: busy || !notificationsAllowed || !preferencesLoaded,
          onActivate: (revert: () => void) => changeCategories(category, false, revert),
          onDeactivate: (revert: () => void) => changeCategories(category, true, revert),
          title: name,
          value: notificationsAllowed && preferencesLoaded && isExcluded
        }
      };
    };

    return categories.map(toToggle);
  }, [
    busy,
    changeCategories,
    categories,
    notificationsAllowed,
    preferencesLoaded,
    excludeCategoryIds
  ]);

  const renderCategoryHeading = () => {
    if (!hasRemoteCategories) return null;
    return loading ? (
      <LoadingSpinner loading />
    ) : (
      <Wrapper noPaddingBottom>
        <RegularText small placeholder>
          {personalizedPush.categories?.sectionTitle ||
            texts.settingsContents.personalizedPush.sectionTitle}
        </RegularText>
      </Wrapper>
    );
  };

  const renderRemoteToggle = () =>
    showPushToggle && (
      <SettingsToggle
        needsConnection={!hasEventReminders}
        item={{
          isDisabled: busy || (!hasEventReminders && loadingPreferences),
          onActivate,
          onDeactivate,
          title:
            settingsScreenListItemTitles.pushNotifications ||
            texts.settingsTitles.pushNotifications,
          topDivider: false,
          value: permission
        }}
      />
    );

  return (
    <>
      <WrapperHorizontal>{renderRemoteToggle()}</WrapperHorizontal>
      <FlatList
        data={listItems}
        keyExtractor={keyExtractor}
        ListFooterComponent={renderPushFooter(footer?.(notificationsAllowed), children)}
        ListHeaderComponent={renderCategoryHeading()}
        renderItem={({ item: row }) => (
          <WrapperHorizontal>
            <SettingsToggle item={row.item} />
          </WrapperHorizontal>
        )}
      />
    </>
  );
};
