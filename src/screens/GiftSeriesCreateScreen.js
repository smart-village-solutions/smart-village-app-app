import PropTypes from 'prop-types';
import React, { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { DeviceEventEmitter, ScrollView } from 'react-native';
import { Divider } from 'react-native-elements';

import {
  Button,
  DateTimeInput,
  DefaultKeyboardAvoidingView,
  EmptyMessage,
  Input,
  RegularText,
  SafeAreaViewFlex,
  SectionHeader,
  Wrapper,
  WrapperHorizontal
} from '../components';
import { texts } from '../config/texts';
import { GiftReminderSettings } from '../giftSeries/GiftReminderSettings';
import { GIFT_SERIES_REFRESHED } from '../giftSeries/GiftSeriesRuntime';
import { localDateKey } from '../giftSeries/plan';
import { addGiftSeries, refreshGiftSeries } from '../giftSeries/reminders';
import { useGiftSeriesConfig } from '../giftSeries/useGiftSeriesConfig';
import {
  requestLocalNotificationPermission,
  showSystemPermissionMissingDialog
} from '../pushNotifications/PermissionHandling';

const copy = texts.giftSeries;

const requestPermissionAfterSave = async () => {
  const granted = await requestLocalNotificationPermission();
  if (!granted) {
    showSystemPermissionMissingDialog();
    return;
  }

  const result = await refreshGiftSeries();
  DeviceEventEmitter.emit(GIFT_SERIES_REFRESHED, result);
  if (result.status === 'permission') showSystemPermissionMissingDialog();
};

export const GiftSeriesCreateScreen = ({ navigation }) => {
  const config = useGiftSeriesConfig();
  const [timing, setTiming] = useState();
  const saving = useRef(false);
  const [saveError, setSaveError] = useState(false);
  const {
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({ defaultValues: { firstName: '', birthDate: null } });
  const birthDate = useWatch({ control, name: 'birthDate' });

  const save = async (values) => {
    if (saving.current) return;
    saving.current = true;
    setSaveError(false);
    try {
      const result = await addGiftSeries(values.firstName, localDateKey(values.birthDate), timing);
      DeviceEventEmitter.emit(GIFT_SERIES_REFRESHED, result);
      if (navigation.isFocused()) {
        navigation.goBack();
        if (result.status === 'permission') {
          // The overview can show the saved child while the system prompt is open.
          void requestPermissionAfterSave().catch(() => undefined);
        }
      }
    } catch {
      setSaveError(true);
    } finally {
      saving.current = false;
    }
  };

  if (!config) return <EmptyMessage title={copy.disabled} />;
  return (
    <SafeAreaViewFlex horizontal>
      <DefaultKeyboardAvoidingView>
        <ScrollView keyboardShouldPersistTaps="handled">
          <SectionHeader title={copy.childDetails} />
          <Wrapper>
            <Input
              name="firstName"
              regularTextSize
              control={control}
              label={texts.profile.firstName}
              rules={{ required: true, validate: (value) => !!value.trim() }}
              autoCapitalize="words"
              autoCorrect={false}
              errorMessage={errors.firstName && copy.firstNameRequired}
            />
            <DateTimeInput
              name="birthDate"
              control={control}
              errors={errors}
              required
              boldLabel
              mode="date"
              label={texts.profile.birthday}
              placeholder={texts.accessibilityLabels.actions.selectDate}
              maximumDate={new Date()}
              value={birthDate}
              onChange={(date) => setValue('birthDate', date, { shouldValidate: true })}
            />
            {saveError && (
              <RegularText small error accessibilityRole="alert">
                {copy.storageError}
              </RegularText>
            )}
          </Wrapper>
          <SectionHeader title={texts.wasteCalendar.reminders} />
          <WrapperHorizontal>
            <GiftReminderSettings
              defaultLeadDays={config.leadDays}
              timing={timing}
              disabled={isSubmitting}
              onChange={(change) => setTiming((previous) => ({ ...previous, ...change }))}
            />
          </WrapperHorizontal>
        </ScrollView>
        <Divider />
        <Wrapper noPaddingBottom>
          <Button title={copy.save} disabled={isSubmitting} onPress={() => handleSubmit(save)()} />
        </Wrapper>
      </DefaultKeyboardAvoidingView>
    </SafeAreaViewFlex>
  );
};

GiftSeriesCreateScreen.propTypes = {
  navigation: PropTypes.shape({
    goBack: PropTypes.func.isRequired,
    isFocused: PropTypes.func.isRequired
  }).isRequired
};
