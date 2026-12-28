import {
  createEventInCalendarAsync,
  getDefaultCalendarAsync,
  requestCalendarPermissionsAsync
} from 'expo-calendar/legacy';
import moment from 'moment';
import { Alert, Linking, Platform } from 'react-native';

import { texts } from '../config';

const isOlderIOS = (): boolean => {
  if (Platform.OS !== 'ios') return false;

  const versionString = Platform.Version;
  const version = typeof versionString === 'string' ? parseFloat(versionString) : versionString;

  return version < 17;
};

type Event = {
  allDay: boolean;
  description?: string;
  endDatetime: string;
  location?: string;
  startDatetime: string;
  title: string;
};

export const createCalendarEvent = async (eventDetails: Event) => {
  try {
    let calendarId: string | undefined;

    if (isOlderIOS()) {
      const { status } = await requestCalendarPermissionsAsync();

      if (status !== 'granted') {
        Alert.alert(texts.calendarExport.title, texts.calendarExport.body, [
          {
            text: texts.calendarExport.abort,
            style: 'cancel'
          },
          {
            text: texts.calendarExport.settings,
            onPress: () => Linking.openSettings()
          }
        ]);

        return;
      }

      calendarId = (await getDefaultCalendarAsync()).id;
    }

    const {
      allDay,
      description = '',
      endDatetime,
      location = '',
      startDatetime,
      title
    } = eventDetails;

    await createEventInCalendarAsync({
      allDay,
      calendarId,
      endDate: moment(endDatetime).toISOString(),
      location,
      notes: description,
      startDate: moment(startDatetime).toISOString(),
      title
    });
  } catch {
    // Native errors can include private event details, so only show the localized message.
    Alert.alert(texts.calendarExport.errorTitle, texts.calendarExport.errorBody);
  }
};
