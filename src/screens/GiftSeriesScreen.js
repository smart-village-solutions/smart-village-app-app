import PropTypes from 'prop-types';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, DeviceEventEmitter, ScrollView, StyleSheet } from 'react-native';
import { Divider, ListItem } from 'react-native-elements';

import {
  BoldText,
  Button,
  EmptyMessage,
  HtmlView,
  LoadingSpinner,
  RegularText,
  SafeAreaViewFlex,
  SectionHeader,
  Wrapper,
  WrapperRow
} from '../components';
import { HeaderIconButton } from '../components/HeaderIconButton';
import { Icon } from '../config/icons';
import { normalize } from '../config/normalize';
import { texts } from '../config/texts';
import { GIFT_SERIES_REFRESHED } from '../giftSeries/GiftSeriesRuntime';
import { nextBirthday, nextGiftAge, parseBirthDate } from '../giftSeries/plan';
import { deleteGiftSeries, refreshGiftSeries } from '../giftSeries/reminders';
import { useGiftSeriesConfig } from '../giftSeries/useGiftSeriesConfig';
import { formatDate } from '../helpers/formatHelper';
import { useStaticContent } from '../hooks/staticContent';
import { useTheme } from '../hooks/useTheme';
import { ScreenName } from '../types/Navigation';
import { showSystemPermissionMissingDialog } from '../pushNotifications/PermissionHandling';

const copy = texts.giftSeries;
const cancel = texts.accessibilityLabels.actions.cancel;

const ChildRow = ({ child, config, onDelete, busy }) => {
  const { colors } = useTheme();
  const next = nextBirthday(child.birthDate, new Date(), config.hour);
  return (
    <ListItem bottomDivider containerStyle={{ backgroundColor: colors.surface }}>
      <WrapperRow itemsCenter style={styles.row}>
        <ListItem.Content>
          <BoldText accessibilityRole="header">{child.firstName}</BoldText>
          <RegularText small>
            {copy.nextBirthday}: {formatDate(next.date)}
          </RegularText>
          <RegularText small lighter>
            {texts.profile.birthday}: {formatDate(parseBirthDate(child.birthDate).toDate())}
          </RegularText>
          {nextGiftAge(child.firstGiftAge, next.age, config.intervalYears) > config.maxAge && (
            <RegularText small>{copy.ended}</RegularText>
          )}
        </ListItem.Content>
        <HeaderIconButton
          accessibilityLabel={copy.deleteLabel(child.firstName)}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() =>
            Alert.alert(copy.deleteTitle, copy.deleteBody(child.firstName), [
              { text: cancel, style: 'cancel' },
              { text: copy.remove, style: 'destructive', onPress: () => onDelete(child.id) }
            ])
          }
        >
          <Icon.Trash color={colors.error} size={normalize(20)} />
        </HeaderIconButton>
      </WrapperRow>
    </ListItem>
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
  busy: PropTypes.bool.isRequired,
  onDelete: PropTypes.func.isRequired
};

const GiftSeriesManager = ({ config, navigation }) => {
  const { data: content } = useStaticContent({ name: config.contentName, type: 'json' });
  const [state, setState] = useState();
  const [storageError, setStorageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  useEffect(() => {
    let active = true;
    const update = (result) => {
      if (active) {
        if (result) setState(result);
        setStorageError(!result);
      }
    };
    const subscription = DeviceEventEmitter.addListener(GIFT_SERIES_REFRESHED, update);
    void refreshGiftSeries().then(update, () => update(undefined));
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const run = async (operation) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try {
      const result = await operation();
      setState(result);
      setStorageError(false);
    } catch {
      setStorageError(true);
    } finally {
      setBusy(false);
      working.current = false;
    }
  };

  const retry = () => run(refreshGiftSeries);
  return (
    <SafeAreaViewFlex>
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
            {state.children.map((child) => (
              <ChildRow
                key={child.id}
                child={child}
                config={config}
                busy={busy}
                onDelete={(id) => run(() => deleteGiftSeries(id))}
              />
            ))}
            {state.status !== 'ready' && (
              <Wrapper>
                <RegularText accessibilityRole="alert">{copy[state.status]}</RegularText>
                {state.status === 'permission' && (
                  <Button
                    title={texts.pushNotifications.settings}
                    onPress={showSystemPermissionMissingDialog}
                  />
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

const styles = StyleSheet.create({
  row: { flex: 1, gap: normalize(12) }
});
