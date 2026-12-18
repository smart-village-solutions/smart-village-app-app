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

type Props = {
  buttonStyle?: StyleProp<ViewStyle>;
  iconSize?: number;
  label?: string;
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

const getIconAppearance = (
  label: string | undefined,
  colors: ReturnType<typeof useTheme>['colors']
) => (label ? { color: colors.primary } : { color: colors.darkText, strokeWidth: 1 });

export const BookmarkHeader = ({
  buttonStyle,
  iconSize = HEADER_RIGHT_ICON_SIZE,
  label,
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

  const onPress = useCallback(() => {
    toggleBookmark(query, id, suffix);
    togglePushDeviceAssignment(
      id,
      query.charAt(0).toUpperCase() + query.slice(1), // convert first character to uppercase
      isBookmarked ? 'DELETE' : 'POST'
    );
  }, [id, isBookmarked, query, suffix, toggleBookmark]);

  if (!(bookmarkable && query && id)) {
    return null;
  }

  return (
    <HeaderIconButton
      accessibilityLabel={label || a11yLabel.bookmarkList}
      accessibilityHint={a11yLabel.bookmarkListHint}
      accessibilityState={{ selected: isBookmarked }}
      onPress={onPress}
      style={buttonStyle}
    >
      <ConfiguredBookmarkIcon
        {...getIconAppearance(label, colors)}
        selected={isBookmarked}
        size={iconSize}
        style={style}
      />
      <BookmarkLabel label={label} />
    </HeaderIconButton>
  );
};
