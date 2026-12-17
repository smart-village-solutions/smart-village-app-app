import { DrawerNavigationProp } from '@react-navigation/drawer';
import { RouteProp } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import React from 'react';
import { ShareContent, StyleSheet } from 'react-native';

import { normalize } from '../config';
import { VolunteerReportTarget } from '../types';
import { ScreenName } from '../types';

import { AccessibilityHeader } from './AccessibilityHeader';
import { BookmarkHeader } from './bookmarks';
import { CalendarHeader } from './CalendarHeader';
import { ChatHeader } from './ChatHeader';
import { DeleteHeader } from './DeleteHeader';
import { DrawerHeader } from './DrawerHeader';
import { EditHeader } from './EditHeader';
import { GroupHeader } from './GroupHeader';
import { InfoHeader } from './InfoHeader';
import { LoginHeader } from './LoginHeader';
import { ReportHeader } from './ReportHeader';
import { SearchHeader } from './SearchHeader';
import { ShareHeader } from './ShareHeader';
import { WrapperRow } from './Wrapper';

type Props = {
  navigation: StackNavigationProp<Record<string, object | undefined>> &
    DrawerNavigationProp<Record<string, object | undefined>>;
  onPress?: () => void;
  route: RouteProp<Record<string, object | undefined>, string>;
  reportTarget?: VolunteerReportTarget;
  shareContent?: ShareContent;
  withAccessibility?: boolean;
  withBookmark?: boolean;
  withCalendar?: boolean;
  withChat?: boolean;
  withDelete?: boolean;
  withDrawer?: boolean;
  withEdit?: boolean;
  withGroup?: boolean;
  withInfo?: boolean;
  withProfile?: boolean;
  withSearch?: boolean;
  withShare?: boolean;
};

/* eslint-disable complexity */
export const HeaderRight = ({
  navigation,
  onPress,
  route,
  reportTarget,
  shareContent = route.params?.shareContent,
  withAccessibility = true,
  withBookmark = false,
  withCalendar = false,
  withChat = false,
  withDelete = false,
  withDrawer = false,
  withEdit = false,
  withGroup = false,
  withInfo = false,
  withProfile = false,
  withSearch = true,
  withShare = false
}: Props) => (
  <WrapperRow style={styles.headerRight}>
    {withBookmark && <BookmarkHeader route={route} style={styles.icon} />}
    {withCalendar && <CalendarHeader navigation={navigation} style={styles.icon} />}
    {withChat && <ChatHeader navigation={navigation} style={styles.icon} />}
    {withDelete && <DeleteHeader onPress={onPress} style={styles.icon} />}
    {withEdit && <EditHeader onPress={onPress} style={styles.icon} />}
    {withGroup && <GroupHeader navigation={navigation} style={styles.icon} />}
    {withInfo && <InfoHeader route={route} style={styles.icon} />}
    {withProfile && <LoginHeader style={styles.icon} />}
    {withSearch && route.name !== ScreenName.Search && (
      <SearchHeader navigation={navigation} style={styles.icon} />
    )}
    {withShare && <ShareHeader shareContent={shareContent} style={styles.icon} />}
    {!!reportTarget && <ReportHeader target={reportTarget} style={styles.icon} />}
    {withAccessibility && <AccessibilityHeader style={styles.icon} />}
    {withDrawer && <DrawerHeader navigation={navigation} style={styles.icon} />}
  </WrapperRow>
);
/* eslint-enable complexity */

const styles = StyleSheet.create({
  headerRight: {
    alignItems: 'center',
    paddingRight: normalize(8)
  },
  icon: {
    paddingHorizontal: normalize(6)
  }
});
