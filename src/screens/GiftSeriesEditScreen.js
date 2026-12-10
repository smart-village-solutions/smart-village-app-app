import PropTypes from 'prop-types';
import React, { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { Divider } from 'react-native-elements';

import {
  Button,
  ButtonVariants,
  EmptyMessage,
  LoadingSpinner,
  RegularText,
  SafeAreaViewFlex,
  SectionHeader,
  Wrapper,
  WrapperHorizontal
} from '../components';
import { texts } from '../config/texts';
import { GiftReminderSettings } from '../giftSeries/GiftReminderSettings';
import { deleteGiftSeries, updateGiftSeriesTiming } from '../giftSeries/reminders';
import { useGiftSeriesConfig } from '../giftSeries/useGiftSeriesConfig';
import { useGiftSeriesState } from '../giftSeries/useGiftSeriesState';

const copy = texts.giftSeries;

const GiftSeriesEditor = ({ childId, config, navigation }) => {
  const { state, busy, storageError, retry, run } = useGiftSeriesState();
  const [changes, setChanges] = useState({});
  const child = state?.children.find(({ id }) => id === childId);

  const finish = async (operation) => {
    if ((await run(operation)) && navigation.isFocused()) navigation.goBack();
  };
  const confirmDelete = () =>
    Alert.alert(copy.deleteTitle, copy.deleteBody(child.firstName), [
      { text: texts.accessibilityLabels.actions.cancel, style: 'cancel' },
      {
        text: copy.remove,
        style: 'destructive',
        onPress: () => finish(() => deleteGiftSeries(childId))
      }
    ]);

  return (
    <SafeAreaViewFlex horizontal>
      <ScrollView>
        {storageError && (
          <Wrapper>
            <RegularText small error accessibilityRole="alert">
              {copy.storageError}
            </RegularText>
            {!child && <Button title={copy.retry} disabled={busy} onPress={retry} />}
          </Wrapper>
        )}
        <LoadingSpinner loading={!state && !storageError} />
        {state && !child && <EmptyMessage title={copy.missingEntry} />}
        {child && (
          <>
            <SectionHeader title={child.firstName} />
            <WrapperHorizontal>
              <GiftReminderSettings
                defaultLeadDays={config.leadDays}
                timing={{ ...child.timing, ...changes }}
                disabled={busy}
                onChange={(change) => setChanges((draft) => ({ ...draft, ...change }))}
              />
            </WrapperHorizontal>
            <Wrapper>
              <Button
                title={copy.remove}
                accessibilityLabel={copy.deleteLabel(child.firstName)}
                invert
                variant={ButtonVariants.DELETE}
                disabled={busy}
                onPress={confirmDelete}
              />
            </Wrapper>
          </>
        )}
      </ScrollView>
      {child && (
        <>
          <Divider />
          <Wrapper noPaddingBottom>
            <Button
              title={copy.save}
              disabled={busy || !Object.keys(changes).length}
              onPress={() => finish(() => updateGiftSeriesTiming(childId, changes))}
            />
          </Wrapper>
        </>
      )}
    </SafeAreaViewFlex>
  );
};

const navigationType = PropTypes.shape({
  goBack: PropTypes.func.isRequired,
  isFocused: PropTypes.func.isRequired
}).isRequired;

GiftSeriesEditor.propTypes = {
  childId: PropTypes.string.isRequired,
  config: PropTypes.shape({ leadDays: PropTypes.number.isRequired }).isRequired,
  navigation: navigationType
};

export const GiftSeriesEditScreen = ({ navigation, route }) => {
  const config = useGiftSeriesConfig();
  if (!config) return <EmptyMessage title={copy.disabled} />;
  const childId = route.params?.childId;
  if (!childId) return <EmptyMessage title={copy.missingEntry} />;
  return (
    <GiftSeriesEditor key={childId} childId={childId} config={config} navigation={navigation} />
  );
};

GiftSeriesEditScreen.propTypes = {
  navigation: navigationType,
  route: PropTypes.shape({ params: PropTypes.shape({ childId: PropTypes.string }) }).isRequired
};
