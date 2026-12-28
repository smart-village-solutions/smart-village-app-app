import PropTypes from 'prop-types';
import React, { useRef, useState } from 'react';
import { FlatList, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Divider } from 'react-native-elements';

import { Icon, normalize, texts } from '../../config';
import { createCalendarEvent } from '../../helpers/createCalendarEvent';
import { getEventRecordCalendarDetails } from '../../helpers/eventRecordCalendar';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { Modal } from '../Modal';
import { BoldText, RegularText } from '../Text';
import { WrapperRow, WrapperVertical } from '../Wrapper';

import { formatInlineDateTime } from './OpeningTimesCard';

export const EventCalendarExport = ({ data, options }) => {
  const styles = useThemeStyles(createStyles);
  const { height } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const pendingDates = useRef(null);

  const openCalendar = (dates) => {
    void createCalendarEvent({
      title: data.title,
      ...dates,
      ...getEventRecordCalendarDetails(data)
    });
  };

  const handleModalHide = () => {
    // Wait for the date picker to dismiss before presenting the native calendar form.
    const dates = pendingDates.current;
    pendingDates.current = null;
    if (dates) openCalendar(dates);
  };

  return (
    <>
      <TouchableOpacity
        accessibilityLabel={texts.eventRecord.calendarExport}
        accessibilityRole="button"
        onPress={() =>
          options.length === 1 ? openCalendar(options[0].calendarDates) : setVisible(true)
        }
      >
        <WrapperVertical>
          <WrapperRow centerVertical>
            <Icon.NamedIcon name="download" style={styles.icon} />
            <RegularText primary>{texts.eventRecord.calendarExport}</RegularText>
          </WrapperRow>
        </WrapperVertical>
      </TouchableOpacity>
      <Divider style={styles.divider} />

      {options.length > 1 && (
        <Modal
          isBackdropPress
          isListView={false}
          isVisible={visible}
          modalHiddenButtonName={texts.calendarExport.abort}
          onModalVisible={() => setVisible(false)}
          onModalHide={handleModalHide}
        >
          <BoldText accessibilityRole="header">{texts.eventRecord.selectAppointment}</BoldText>
          <FlatList
            data={options}
            keyExtractor={({ appointment }, index) => String(appointment.id ?? index)}
            style={[styles.list, { maxHeight: height * 0.5 }]}
            renderItem={({ item }) => {
              const label = formatInlineDateTime({ ...item.appointment, useYear: true });

              return (
                <TouchableOpacity
                  accessibilityLabel={label}
                  accessibilityRole="button"
                  onPress={() => {
                    pendingDates.current = item.calendarDates;
                    setVisible(false);
                  }}
                >
                  <WrapperVertical>
                    <RegularText primary>{label}</RegularText>
                  </WrapperVertical>
                  <Divider style={styles.divider} />
                </TouchableOpacity>
              );
            }}
          />
        </Modal>
      )}
    </>
  );
};

const createStyles = (colors) => ({
  divider: { backgroundColor: colors.placeholder },
  icon: { marginRight: normalize(12), marginTop: normalize(-1) },
  list: { marginVertical: normalize(16) }
});

EventCalendarExport.propTypes = {
  data: PropTypes.shape({ title: PropTypes.string.isRequired }).isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      appointment: PropTypes.object.isRequired,
      calendarDates: PropTypes.object.isRequired
    })
  ).isRequired
};
