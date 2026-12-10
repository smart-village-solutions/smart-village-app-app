import { isARSupportedOnDevice } from '@reactvision/react-viro';
import PropTypes from 'prop-types';
import React, { useContext, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, SectionList, TouchableOpacity } from 'react-native';

import {
  AugmentedReality,
  LoadingContainer,
  RegularText,
  SafeAreaViewFlex,
  SettingsToggle,
  TextListItem,
  Wrapper
} from '../components';
import {
  AccessibilitySettings,
  ListSettings,
  LocationSettings,
  MowasRegionSettings,
  PermanentFilterSettings,
  PersonalizedPushSettings
} from '../components/settings';
import {
  EventCategoryReminderSettings,
  EventReminderSettings
} from '../components/EventReminderControls';
import { consts, normalize, texts } from '../config';
import { SETTINGS_SCREENS } from '../config/settingsScreens';
import {
  addToStore,
  getAccessibilitySettingsEntryEnabled,
  createMatomoUserId,
  matomoSettings,
  readFromStore,
  removeMatomoUserId
} from '../helpers';
import { useMatomoTrackScreenView } from '../hooks';
import {
  HAS_TERMS_AND_CONDITIONS_STORE_KEY,
  ONBOARDING_STORE_KEY,
  TERMS_AND_CONDITIONS_STORE_KEY
} from '../OnboardingManager';
import {
  handleSystemPermissions,
  PushNotificationStorageKeys,
  setInAppPermission,
  setInAppPermissionForEventReminders,
  showSystemPermissionMissingDialog
} from '../pushNotifications';
import { getEventReminderModes } from '../pushNotifications/EventReminderLocalNotifications';
import { clearPersistentCaches } from '../ReactQueryProvider';
import { SettingsContext } from '../SettingsProvider';
import { ScreenName } from '../types';
import { useThemeStyles } from '../hooks/useThemeStyles';
import { useTheme } from '../hooks/useTheme';

const { MATOMO_TRACKING } = consts;

const keyExtractor = (item, index) => `index${index}-item${item.title || item}`;

export { SETTINGS_SCREENS };

/* eslint-disable complexity */
const renderItem = ({ item, navigation, listsWithoutArrows, settingsScreenListItemTitles }) => {
  let component;
  const title = settingsScreenListItemTitles[item];

  if (item === SETTINGS_SCREENS.LOCATION) {
    component = (
      <TextListItem
        item={{
          isHeadlineTitle: false,
          params: { setting: item, title: title || texts.settingsContents.locationService.setting },
          routeName: ScreenName.Settings,
          title: title || texts.settingsContents.locationService.setting,
          topDivider: true
        }}
        listsWithoutArrows={listsWithoutArrows}
        navigation={navigation}
      />
    );
  } else if (item === SETTINGS_SCREENS.PERMANENT_FILTER) {
    component = (
      <TextListItem
        item={{
          isHeadlineTitle: false,
          params: { setting: item, title: title || texts.settingsContents.permanentFilter.setting },
          routeName: ScreenName.Settings,
          title: title || texts.settingsContents.permanentFilter.setting
        }}
        listsWithoutArrows={listsWithoutArrows}
        navigation={navigation}
      />
    );
  } else if (item === SETTINGS_SCREENS.MOWAS_REGION) {
    component = (
      <TextListItem
        item={{
          isHeadlineTitle: false,
          params: { setting: item, title: title || texts.settingsContents.mowasRegion.setting },
          routeName: ScreenName.Settings,
          title: title || texts.settingsContents.mowasRegion.setting
        }}
        listsWithoutArrows={listsWithoutArrows}
        navigation={navigation}
      />
    );
  } else if (item === SETTINGS_SCREENS.LIST) {
    component = (
      <TextListItem
        item={{
          isHeadlineTitle: false,
          params: { setting: item, title: title || texts.settingsContents.list.setting },
          routeName: ScreenName.Settings,
          title: title || texts.settingsContents.list.setting
        }}
        listsWithoutArrows={listsWithoutArrows}
        navigation={navigation}
      />
    );
  } else if (item === SETTINGS_SCREENS.AR) {
    component = (
      <TextListItem
        item={{
          isHeadlineTitle: false,
          params: { setting: item, title: title || texts.settingsContents.ar.setting },
          routeName: ScreenName.Settings,
          title: title || texts.settingsContents.ar.setting
        }}
        listsWithoutArrows={listsWithoutArrows}
        navigation={navigation}
      />
    );
  } else if (item === SETTINGS_SCREENS.EVENT_REMINDERS) {
    const entryTitle = title || texts.eventReminders.title;
    component = (
      <TextListItem
        item={{
          bottomDivider: false,
          isHeadlineTitle: false,
          params: { setting: item, title: entryTitle },
          routeName: ScreenName.Settings,
          title: entryTitle
        }}
        listsWithoutArrows={listsWithoutArrows}
        navigation={navigation}
      />
    );
  } else if (item === SETTINGS_SCREENS.PERSONALIZED_PUSH) {
    component = (
      <TextListItem
        item={{
          bottomDivider: false,
          isHeadlineTitle: false,
          params: {
            setting: item,
            title: title || texts.settingsContents.personalizedPush.setting
          },
          routeName: ScreenName.Settings,
          title: title || texts.settingsContents.personalizedPush.setting
        }}
        listsWithoutArrows={listsWithoutArrows}
        navigation={navigation}
      />
    );
  } else if (item === SETTINGS_SCREENS.ACCESSIBILITY) {
    component = (
      <TextListItem
        item={{
          isHeadlineTitle: false,
          params: {
            setting: item,
            title: title || texts.settingsContents.accessibility.setting
          },
          routeName: ScreenName.Settings,
          title: title || texts.settingsContents.accessibility.setting
        }}
        listsWithoutArrows={listsWithoutArrows}
        navigation={navigation}
      />
    );
  } else {
    component = <SettingsToggle needsConnection={false} item={item} />;
  }

  return component;
};
/* eslint-enable complexity */

renderItem.propTypes = {
  item: PropTypes.object.isRequired,
  index: PropTypes.number.isRequired,
  section: PropTypes.object.isRequired,
  orientation: PropTypes.string.isRequired,
  dimensions: PropTypes.object.isRequired
};

export const onActivatePushNotifications = async (
  revert,
  registerRemote = true,
  eventReminders = false
) => {
  try {
    const hasPermission = await handleSystemPermissions(false, true);

    if (!hasPermission) {
      showSystemPermissionMissingDialog();
      revert();
      return false;
    }

    if (eventReminders) return await setInAppPermissionForEventReminders(true, registerRemote);
    const success = registerRemote
      ? await setInAppPermission(true)
      : await setInAppPermission(true, false);

    if (!success) revert();
    return success;
  } catch {
    console.warn('An error occurred while activating push notifications.');
    Alert.alert(texts.errors.errorTitle, texts.pushNotifications.activationFailed);
    revert();
    return false;
  }
};

export const onDeactivatePushNotifications = async (
  revert,
  registerRemote = true,
  eventReminders = false
) => {
  try {
    if (eventReminders) return await setInAppPermissionForEventReminders(false, registerRemote);
    const success = await setInAppPermission(false);

    if (!success) revert();
    return success;
  } catch {
    console.warn('An error occurred while deactivating push notifications.');
    revert();
    return false;
  }
};

export const confirmResetPersistentCaches = () => {
  Alert.alert(
    texts.settingsScreen.resetPersistentCaches,
    texts.settingsScreen.resetPersistentCachesContent,
    [
      {
        text: texts.settingsScreen.resetPersistentCachesAbort,
        style: 'cancel'
      },
      {
        text: texts.settingsScreen.resetPersistentCachesConfirm,
        onPress: resetPersistentCaches
      }
    ],
    { cancelable: true }
  );
};

export const resetPersistentCaches = async () => {
  try {
    await clearPersistentCaches();
  } catch (error) {
    console.warn('An error occurred while resetting persistent caches:', error);
    Alert.alert(texts.errors.errorTitle, texts.settingsScreen.resetPersistentCachesError);
  }
};

const SettingsDevelopmentFooter = () => {
  if (!__DEV__) return null;

  return (
    <Wrapper>
      <TouchableOpacity
        onPress={confirmResetPersistentCaches}
        accessibilityLabel={texts.settingsScreen.resetPersistentCaches}
      >
        <RegularText small underline center>
          {texts.settingsScreen.resetPersistentCaches}
        </RegularText>
      </TouchableOpacity>
    </Wrapper>
  );
};

const renderPushSettings = ({
  categoryEnabled,
  listsWithoutArrows,
  navigation,
  settingsScreenListItemTitles,
  showRemotePush,
  singleEnabled
}) => (
  <PersonalizedPushSettings
    showRemotePush={showRemotePush}
    footer={
      categoryEnabled
        ? () => (
            <EventReminderSettings
              embeddedCategories
              navigation={navigation}
              listsWithoutArrows={listsWithoutArrows}
            />
          )
        : undefined
    }
  >
    {singleEnabled &&
      renderItem({
        item: SETTINGS_SCREENS.EVENT_REMINDERS,
        navigation,
        listsWithoutArrows,
        settingsScreenListItemTitles
      })}
  </PersonalizedPushSettings>
);

const getSettingContent = (setting, options) => {
  const { ar, eventCategory, mowas, navigation } = options;
  switch (setting) {
    case SETTINGS_SCREENS.EVENT_REMINDER_CATEGORY:
      return eventCategory ? (
        <EventCategoryReminderSettings
          key={eventCategory.id}
          category={eventCategory}
          navigation={navigation}
        />
      ) : null;
    case SETTINGS_SCREENS.EVENT_REMINDERS:
      return <EventReminderSettings navigation={navigation} />;
    case SETTINGS_SCREENS.LOCATION:
      return <LocationSettings />;
    case SETTINGS_SCREENS.PERMANENT_FILTER:
      return <PermanentFilterSettings />;
    case SETTINGS_SCREENS.MOWAS_REGION:
      return <MowasRegionSettings mowasRegionalKeys={mowas?.regionalKeys} />;
    case SETTINGS_SCREENS.LIST:
      return <ListSettings />;
    case SETTINGS_SCREENS.AR:
      return <AugmentedReality id={ar?.tourId} onSettingsScreen />;
    case SETTINGS_SCREENS.PERSONALIZED_PUSH:
      return renderPushSettings(options);
    case SETTINGS_SCREENS.ACCESSIBILITY:
      return <AccessibilitySettings />;
    default:
      return null;
  }
};

export const SettingsScreen = ({ navigation, route }) => {
  const { colors: colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const { globalSettings } = useContext(SettingsContext);
  const { mowas, settings = {} } = globalSettings;
  const {
    listsWithoutArrows = false,
    settingsScreenListItemTitles = {},
    personalizedPush = {}
  } = settings;
  const [data, setData] = useState([]);
  const { setting = '', eventCategory } = route?.params || {};
  const { singleEnabled, categoryEnabled } = getEventReminderModes(globalSettings);
  const eventRemindersEnabled = singleEnabled || categoryEnabled;
  const showRemotePush = !!settings.pushNotifications;
  const hasNotificationSettings =
    eventRemindersEnabled || !!(showRemotePush && personalizedPush.categories);

  useMatomoTrackScreenView(MATOMO_TRACKING.SCREEN_VIEW.SETTINGS);

  // settings screen structure is intentionally built once per entry state
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    /* eslint-disable complexity */
    const updateData = async () => {
      const settingsList = [];

      if (hasNotificationSettings) {
        settingsList.push({ data: [SETTINGS_SCREENS.PERSONALIZED_PUSH] });
      } else if (showRemotePush) {
        const pushPermission = await readFromStore(PushNotificationStorageKeys.IN_APP_PERMISSION);

        settingsList.push({
          data: [
            {
              title:
                settingsScreenListItemTitles.pushNotifications ||
                texts.settingsTitles.pushNotifications,
              topDivider: false,
              value: pushPermission,
              onActivate: onActivatePushNotifications,
              onDeactivate: onDeactivatePushNotifications
            }
          ]
        });
      }

      // settings should sometimes contain matomo analytics next, depending on server settings
      if (settings.matomo) {
        const { consent: matomoValue } = await matomoSettings();

        settingsList.push({
          data: [
            {
              title: settingsScreenListItemTitles.matomo || texts.settingsTitles.analytics,
              topDivider: true,
              value: matomoValue,
              onActivate: (revert) =>
                Alert.alert(
                  texts.settingsTitles.analytics,
                  texts.settingsContents.analytics.onActivate,
                  [
                    {
                      text: texts.settingsContents.analytics.no,
                      onPress: revert,
                      style: 'cancel'
                    },
                    {
                      text: texts.settingsContents.analytics.yes,
                      onPress: createMatomoUserId
                    }
                  ],
                  { cancelable: false }
                ),
              onDeactivate: (revert) =>
                Alert.alert(
                  texts.settingsTitles.analytics,
                  texts.settingsContents.analytics.onDeactivate,
                  [
                    {
                      text: texts.settingsContents.analytics.no,
                      onPress: revert,
                      style: 'cancel'
                    },
                    {
                      text: texts.settingsContents.analytics.yes,
                      onPress: removeMatomoUserId
                    }
                  ],
                  { cancelable: false }
                )
            }
          ]
        });
      }

      if (settings.onboarding) {
        const onboarding = await readFromStore(ONBOARDING_STORE_KEY);

        settingsList.push({
          data: [
            {
              title: settingsScreenListItemTitles.onboarding || texts.settingsTitles.onboarding,
              topDivider: true,
              value: onboarding === 'incomplete',
              onActivate: () =>
                Alert.alert(
                  texts.settingsTitles.onboarding,
                  texts.settingsContents.onboarding.onActivate,
                  [
                    {
                      text: texts.settingsContents.onboarding.ok,
                      onPress: () => addToStore(ONBOARDING_STORE_KEY, 'incomplete')
                    }
                  ]
                ),
              onDeactivate: () =>
                Alert.alert(
                  texts.settingsTitles.onboarding,
                  texts.settingsContents.onboarding.onDeactivate,
                  [
                    {
                      text: texts.settingsContents.onboarding.ok,
                      onPress: () => addToStore(ONBOARDING_STORE_KEY, 'complete')
                    }
                  ]
                )
            }
          ]
        });
      }

      const termsAndConditionsAccepted = await readFromStore(TERMS_AND_CONDITIONS_STORE_KEY);
      const hasTermsAndConditionsSection = await readFromStore(HAS_TERMS_AND_CONDITIONS_STORE_KEY);

      if (
        !!hasTermsAndConditionsSection &&
        termsAndConditionsAccepted != null &&
        termsAndConditionsAccepted != 'unknown'
      ) {
        settingsList.push({
          data: [
            {
              title:
                settingsScreenListItemTitles.termsAndConditions ||
                texts.settingsTitles.termsAndConditions,
              topDivider: true,
              value: termsAndConditionsAccepted === 'accepted',
              onActivate: () => null,
              onDeactivate: (revert) =>
                Alert.alert(
                  texts.profile.termsAndConditionsAlertTitle,
                  texts.settingsContents.termsAndConditions.onDeactivate,
                  [
                    {
                      text: texts.settingsContents.termsAndConditions.abort,
                      onPress: revert,
                      style: 'cancel'
                    },
                    {
                      text: texts.settingsContents.termsAndConditions.ok,
                      onPress: () => addToStore(TERMS_AND_CONDITIONS_STORE_KEY, 'declined'),
                      style: 'destructive'
                    }
                  ],
                  { cancelable: false }
                )
            }
          ]
        });
      }

      if (settings.locationService) {
        settingsList.push({
          data: [SETTINGS_SCREENS.LOCATION]
        });
      }

      if (getAccessibilitySettingsEntryEnabled(globalSettings)) {
        settingsList.push({
          data: [SETTINGS_SCREENS.ACCESSIBILITY]
        });
      }

      settingsList.push({
        data: [SETTINGS_SCREENS.PERMANENT_FILTER]
      });

      if (mowas?.regionalKeys?.length) {
        settingsList.push({
          data: [SETTINGS_SCREENS.MOWAS_REGION]
        });
      }

      // settingsList.push({
      //   data: [SETTINGS_SCREENS.LIST]
      // });

      if (settings.ar?.tourId) {
        try {
          const isARSupported = (await isARSupportedOnDevice())?.isARSupported;

          if (isARSupported) {
            settingsList.push({
              data: [SETTINGS_SCREENS.AR]
            });
          }
        } catch (error) {
          // if Viro is not integrated, we need to catch the error for `isARSupportedOnDevice of null`
          console.error(error);
        }
      }

      setData(settingsList);
    };
    /* eslint-enable complexity */

    setting == '' && updateData();
  }, [hasNotificationSettings, setting, showRemotePush]);
  /* eslint-enable react-hooks/exhaustive-deps */

  if (setting == '' && !data.length) {
    return (
      <LoadingContainer>
        <ActivityIndicator color={colors.refreshControl} />
      </LoadingContainer>
    );
  }

  const settingContent = getSettingContent(setting, {
    ar: settings.ar,
    eventCategory,
    listsWithoutArrows,
    mowas,
    navigation,
    categoryEnabled,
    singleEnabled,
    settingsScreenListItemTitles,
    showRemotePush
  });
  return (
    <SafeAreaViewFlex>
      {settingContent ?? (
        <SectionList
          initialNumToRender={100}
          keyExtractor={keyExtractor}
          sections={data}
          renderItem={({ item }) =>
            renderItem({ item, navigation, listsWithoutArrows, settingsScreenListItemTitles })
          }
          ListHeaderComponent={
            !!texts.settingsScreen.intro && (
              <Wrapper>
                <RegularText>{texts.settingsScreen.intro}</RegularText>
              </Wrapper>
            )
          }
          ListFooterComponent={SettingsDevelopmentFooter}
          style={styles.container}
        />
      )}
    </SafeAreaViewFlex>
  );
};
/* eslint-enable complexity */

const createStyles = () => ({
  container: {
    paddingHorizontal: normalize(16)
  }
});

SettingsScreen.propTypes = {
  navigation: PropTypes.object.isRequired,
  route: PropTypes.object.isRequired
};
