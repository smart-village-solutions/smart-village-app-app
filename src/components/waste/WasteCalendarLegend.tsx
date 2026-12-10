import React from 'react';
import { StyleSheet } from 'react-native';

import { normalize } from '../../config';
import { WasteMarkedDate, WasteTypeData } from '../../types';
import { WrapperVertical } from '../Wrapper';

import { WasteCalendarLegendEntry } from './WasteCalendarLegendEntry';

export const WasteCalendarLegend = ({
  data,
  selectedDay
}: {
  data?: WasteTypeData;
  selectedDay?: WasteMarkedDate;
}) => {
  if (!data || !selectedDay) {
    return null;
  }

  return (
    <WrapperVertical>
      {Object.entries(data).map(([typeKey, type]) => {
        const notes = selectedDay.notesByType[typeKey];
        if (!notes) return null;

        return (
          <WasteCalendarLegendEntry
            color={type.color}
            dotStyle={styles.dot}
            key={typeKey}
            label={type.label}
            note={notes.join('\n')}
            selectedColor={type.selected_color}
          />
        );
      })}
    </WrapperVertical>
  );
};

const styles = StyleSheet.create({
  dot: {
    alignSelf: 'center',
    borderRadius: normalize(10) / 2,
    height: normalize(10),
    margin: normalize(2),
    width: normalize(10)
  }
});
