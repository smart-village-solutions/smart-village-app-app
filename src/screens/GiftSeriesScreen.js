import { useIsFocused } from 'expo-router/react-navigation';
import PropTypes from 'prop-types';
import React, { useEffect, useRef } from 'react';
import { Alert, ScrollView, StyleSheet } from 'react-native';
import { Divider } from 'react-native-elements';

import {
  Button,
  EmptyMessage,
  HtmlView,
  LoadingSpinner,
  RegularText,
  SafeAreaViewFlex,
  SectionHeader,
  TextListItem,
  Wrapper,
  WrapperHorizontal
} from '../components';
import { normalize } from '../config/normalize';
import { texts } from '../config/texts';
import { nextBirthday, nextGiftAge, parseBirthDate } from '../giftSeries/plan';
import { useGiftSeriesConfig } from '../giftSeries/useGiftSeriesConfig';
import { useGiftSeriesState } from '../giftSeries/useGiftSeriesState';
import { formatDate } from '../helpers/formatHelper';
import { useStaticContent } from '../hooks/staticContent';
import { ScreenName } from '../types/Navigation';
import { showSystemPermissionMissingDialog } from '../pushNotifications/PermissionHandling';

const copy = texts.giftSeries;
const styles = StyleSheet.create({ notice: { gap: normalize(12) } });

const openAppSettings = (navigation) => navigation.navigate(ScreenName.Settings);

const ChildRow = ({ child, config, navigation }) => {
  const next = nextBirthday(child.birthDate, new Date(), config.hour);
  const nextDate = `${copy.nextBirthday}: ${formatDate(next.date)}`;
  const birthDate = `${texts.profile.birthday}: ${formatDate(
    parseBirthDate(child.birthDate).toDate()
  )}`;
  const ended = nextGiftAge(child.firstGiftAge, next.age, config.intervalYears) > config.maxAge;
  const details = [nextDate, birthDate];
  if (ended) details.push(copy.ended);
  return (
    <TextListItem
      navigation={navigation}
      item={{
        id: child.id,
        title: child.firstName,
        isHeadlineTitle: false,
        teaserTitle: details.join('\n'),
        accessibilityLabel: [copy.editTiming(child.firstName), ...details].join('. '),
        routeName: ScreenName.GiftSeriesEdit,
        params: { childId: child.id }
      }}
    />
  );
};

ChildRow.propTypes = {
  config: PropTypes.shape({
    hour: PropTypes.number.isRequired,
    intervalYears: PropTypes.number.isRequired,
    maxAge: PropTypes.number.isRequired
  }).isRequired,
  child: PropTypes.shape({
    id: PropTypes.string.isRequired,
    firstName: PropTypes.string.isRequired,
    birthDate: PropTypes.string.isRequired,
    firstGiftAge: PropTypes.number.isRequired
  }).isRequired,
  navigation: PropTypes.object.isRequired
};

const GiftSeriesManager = ({ config, navigation }) => {
  const { data: content } = useStaticContent({ name: config.contentName, type: 'json' });
  const { state, storageError, busy, retry } = useGiftSeriesState();
  const isFocused = useIsFocused();
  const appPermissionPrompted = useRef(false);
  const needsAppPermission = state?.status === 'appPermission';

  useEffect(() => {
    if (!needsAppPermission) {
      appPermissionPrompted.current = false;
      return;
    }
    if (!isFocused || appPermissionPrompted.current) return;

    appPermissionPrompted.current = true;
    Alert.alert(texts.pushNotifications.permissionMissingTitle, copy.appPermission, [
      { text: texts.pushNotifications.abort, style: 'cancel' },
      { text: texts.eventReminders.appSettings, onPress: () => openAppSettings(navigation) }
    ]);
  }, [isFocused, needsAppPermission, navigation]);

  const permissionActions = {
    permission: {
      title: texts.pushNotifications.settings,
      onPress: showSystemPermissionMissingDialog
    },
    appPermission: {
      title: texts.eventReminders.appSettings,
      onPress: () => openAppSettings(navigation)
    }
  };
  return (
    <SafeAreaViewFlex horizontal>
      <ScrollView>
        {!!content?.forAbove && (
          <Wrapper>
            <HtmlView html={content.forAbove} />
          </Wrapper>
        )}
        <SectionHeader title={copy.listTitle} />
        {storageError && (
          <Wrapper>
            <RegularText small error accessibilityRole="alert">
              {copy.storageError}
            </RegularText>
            <Button title={copy.retry} onPress={retry} disabled={busy} />
          </Wrapper>
        )}
        <LoadingSpinner loading={!state && !storageError} />
        {state && (
          <>
            {!state.children.length && <EmptyMessage title={copy.empty} />}
            <WrapperHorizontal>
              {state.children.map((child) => (
                <ChildRow key={child.id} child={child} config={config} navigation={navigation} />
              ))}
            </WrapperHorizontal>
            {state.status !== 'ready' && (
              <Wrapper style={styles.notice}>
                <RegularText small accessibilityRole="alert">
                  {copy[state.status]}
                </RegularText>
                {permissionActions[state.status] && (
                  <Button invert {...permissionActions[state.status]} />
                )}
                {state.status === 'failed' && (
                  <Button title={copy.retry} disabled={busy} onPress={retry} />
                )}
              </Wrapper>
            )}
          </>
        )}
        {!!content?.forBelow && (
          <Wrapper>
            <HtmlView html={content.forBelow} />
          </Wrapper>
        )}
      </ScrollView>
      {state && (
        <>
          <Divider />
          <Wrapper noPaddingBottom>
            <Button
              title={copy.add}
              disabled={busy}
              onPress={() => navigation.navigate(ScreenName.GiftSeriesCreate)}
            />
          </Wrapper>
        </>
      )}
    </SafeAreaViewFlex>
  );
};

const navigationType = PropTypes.shape({ navigate: PropTypes.func.isRequired }).isRequired;

GiftSeriesManager.propTypes = {
  config: PropTypes.shape({ contentName: PropTypes.string.isRequired }).isRequired,
  navigation: navigationType
};

export const GiftSeriesScreen = ({ navigation }) => {
  const config = useGiftSeriesConfig();
  return config ? (
    <GiftSeriesManager config={config} navigation={navigation} />
  ) : (
    <EmptyMessage title={copy.disabled} />
  );
};

GiftSeriesScreen.propTypes = { navigation: navigationType };
