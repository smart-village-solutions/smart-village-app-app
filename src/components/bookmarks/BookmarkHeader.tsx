import { RouteProp } from 'expo-router/react-navigation';
import React, { useCallback, useContext } from 'react';
import { StyleProp, ViewStyle } from 'react-native';

import { BookmarkContext } from '../../BookmarkProvider';
import { consts } from '../../config';
import { useBookmarkedStatus } from '../../hooks';
import { useTheme } from '../../hooks/useTheme';
import { togglePushDeviceAssignment } from '../../pushNotifications';
import { RegularText } from '../Text';
import { HeaderIconButton } from '../HeaderIconButton';
import { HEADER_RIGHT_ICON_SIZE } from '../headerIconConfig';

import { ConfiguredBookmarkIcon } from './BookmarkIcon';

export type BookmarkPress = (
  isBookmarked: boolean,
  setBookmarked: (bookmarked: boolean, syncPushAssignment?: boolean) => Promise<void>
) => void;

type Props = {
  buttonStyle?: StyleProp<ViewStyle>;
  label?: string;
  onBookmarkPress?: BookmarkPress;
  route: RouteProp<Record<string, BookmarkRouteParams | undefined>, string>;
  style?: StyleProp<ViewStyle>;
  suffix?: number | string;
};

type BookmarkRouteParams = {
  bookmarkable?: boolean;
  query?: string;
  queryVariables?: { id?: string };
  suffix?: number | string;
};

const a11yLabel = consts.a11yLabel;

const BookmarkLabel = ({ label }: { label?: string }) =>
  label ? <RegularText primary>{label}</RegularText> : null;

const getIconColor = (label: string | undefined, colors: ReturnType<typeof useTheme>['colors']) =>
  label ? colors.primary : colors.darkText;

export const BookmarkHeader = ({
  buttonStyle,
  label,
  onBookmarkPress,
  route,
  style,
  suffix: suffixOverride
}: Props) => {
  const { colors } = useTheme();

  const { toggleBookmark } = useContext(BookmarkContext);

  const suffix = suffixOverride ?? route.params?.suffix ?? '';
  const query = route.params?.query ?? '';
  const queryVariables = route.params?.queryVariables ?? {};
  const id = queryVariables.id ?? '';
  const bookmarkable = route.params?.bookmarkable ?? true;

  const isBookmarked = useBookmarkedStatus(query, id, suffix);

  const setBookmarked = useCallback(
    async (bookmarked: boolean, syncPushAssignment = true) => {
      await toggleBookmark(query, id, suffix, bookmarked);
      if (syncPushAssignment) {
        void togglePushDeviceAssignment(
          id,
          query.charAt(0).toUpperCase() + query.slice(1),
          bookmarked ? 'POST' : 'DELETE'
        );
      }
    },
    [id, query, suffix, toggleBookmark]
  );

  const onPress = () => {
    if (onBookmarkPress) onBookmarkPress(isBookmarked, setBookmarked);
    else void setBookmarked(!isBookmarked);
  };

  if (!(bookmarkable && query && id)) {
    return null;
  }

  const iconColor = getIconColor(label, colors);

  return (
    <HeaderIconButton
      accessibilityLabel={label || a11yLabel.bookmarkList}
      accessibilityHint={a11yLabel.bookmarkListHint}
      accessibilityState={{ selected: isBookmarked }}
      onPress={onPress}
      style={buttonStyle}
    >
      <ConfiguredBookmarkIcon
        color={iconColor}
        selected={isBookmarked}
        strokeWidth={1}
        size={HEADER_RIGHT_ICON_SIZE}
        style={style}
      />
      <BookmarkLabel label={label} />
    </HeaderIconButton>
  );
};
