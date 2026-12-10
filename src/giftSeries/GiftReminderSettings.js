import PropTypes from 'prop-types';
import React from 'react';
import { StyleSheet } from 'react-native';
import { Divider } from 'react-native-elements';

import { BoldText, Switch, WrapperRow } from '../components';
import { ReminderLeadDaysPicker } from '../components/ReminderLeadDaysPicker';
import { normalize } from '../config/normalize';
import { texts } from '../config/texts';

import { defaultGiftSeriesConfig } from './settings';

const labels = {
  sameDay: texts.giftSeries.onBirthday,
  oneDayBefore: texts.eventReminders.oneDay,
  xDaysBefore: texts.eventReminders.daysBefore
};

export const GiftReminderSettings = ({ defaultLeadDays, timing, disabled, onChange }) => {
  const leadDays = timing?.leadDays ?? defaultLeadDays;
  return (
    <>
      <WrapperRow itemsCenter spaceBetween style={styles.field}>
        <BoldText small style={styles.label}>
          {texts.giftSeries.reminderTime}
        </BoldText>
        <ReminderLeadDaysPicker
          isDisabled={disabled}
          labels={labels}
          maxLeadDays={Math.max(defaultGiftSeriesConfig.leadDays, defaultLeadDays)}
          onSelectLeadDays={(days) => onChange({ leadDays: days })}
          selectedLeadDays={leadDays}
        />
      </WrapperRow>
      {leadDays > 0 && (
        <>
          <Divider />
          <WrapperRow itemsCenter spaceBetween style={styles.field}>
            <BoldText small style={styles.label}>
              {texts.giftSeries.alsoOnBirthday}
            </BoldText>
            <Switch
              accessibilityLabel={texts.giftSeries.alsoOnBirthday}
              isDisabled={disabled}
              switchValue={timing?.onBirthday ?? true}
              toggleSwitch={(onBirthday) => onChange({ onBirthday })}
            />
          </WrapperRow>
        </>
      )}
    </>
  );
};

GiftReminderSettings.propTypes = {
  defaultLeadDays: PropTypes.number.isRequired,
  disabled: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  timing: PropTypes.shape({ leadDays: PropTypes.number, onBirthday: PropTypes.bool })
};

const styles = StyleSheet.create({
  field: { minHeight: normalize(48), gap: normalize(12), paddingVertical: normalize(8) },
  label: { flexShrink: 1 }
});
