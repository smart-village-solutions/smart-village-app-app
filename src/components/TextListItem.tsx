import { StackNavigationProp } from 'expo-router/js-stack';
import type { ImageContentPosition } from 'expo-image';
import PropTypes from 'prop-types';
import React, { memo, NamedExoticComponent, useMemo, Validator } from 'react';
import { ImageStyle, StyleSheet, TextStyle, ViewStyle } from 'react-native';
import { ListItem } from 'react-native-elements';

import { consts, Icon, normalize } from '../config';
import { isOpen, navigateToRoute, trimNewLines } from '../helpers';
import { dividerStyle, ListStyle } from '../helpers/listStyle';
import { useTheme } from '../hooks/useTheme';

import { Image } from './Image';
import { ParticipationProjectStatusIndicator } from './ParticipationProjectStatusIndicator';
import { BoldText, HeadlineText, RegularText } from './Text';
import { Touchable } from './Touchable';
import { WrapperRow } from './Wrapper';

type ListNavigation = StackNavigationProp<Record<string, object | undefined>>;

export type ItemData = {
  id: string;
  accessibilityLabel?: string;
  badge?: {
    badgeStyle?: ViewStyle;
    textStyle?: TextStyle;
    value: string;
  };
  bottomDivider?: boolean;
  count?: number;
  isHeadlineTitle?: boolean;
  leftIcon?: React.ReactElement;
  onPress?: (navigation: ListNavigation) => void;
  overtitle?: string;
  params: Record<string, unknown>;
  picture?: { url: string };
  rightIcon?: React.ReactElement;
  routeName: string;
  statustitle?: string;
  statustitleIcon?: React.ReactElement;
  statusColor?: string;
  statusLabel?: string;
  statusPosition?: 'belowTeaser' | 'replaceTeaser';
  subtitle?: string;
  targetTabIndex?: number;
  teaserTitle?: string;
  title: string;
  topDivider?: boolean;
};

type Props = {
  accessibilityLabel?: string;
  containerStyle?: ViewStyle;
  imageContainerStyle?: ViewStyle;
  imageContentPosition?: ImageContentPosition;
  imageStyle?: ImageStyle;
  item: ItemData;
  leftImage?: boolean;
  listItemStyle?: ViewStyle;
  listStyle?: ListStyle;
  listsWithoutArrows?: boolean | undefined;
  navigation: ListNavigation;
  noOvertitle?: boolean;
  noSubtitle?: boolean;
  rightImage?: boolean;
  showOpenStatus?: boolean;
  subtitleNumberOfLines?: number;
  titleNumberOfLines?: number;
  withCard?: boolean;
};

/* eslint-disable complexity */
export const TextListItem: NamedExoticComponent<Props> & {
  propTypes?: Record<string, Validator<unknown>>;
} & {
  defaultProps?: Partial<Props>;
} = memo<Props>(
  ({
    accessibilityLabel,
    containerStyle,
    imageContainerStyle,
    imageContentPosition,
    imageStyle,
    item,
    leftImage = false,
    listItemStyle,
    listStyle,
    listsWithoutArrows,
    navigation,
    noOvertitle,
    noSubtitle = false,
    rightImage = false,
    showOpenStatus,
    subtitleNumberOfLines,
    titleNumberOfLines,
    withCard = false
  }) => {
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const {
      badge,
      accessibilityLabel: itemAccessibilityLabel,
      bottomDivider,
      count,
      isHeadlineTitle = true,
      leftIcon,
      onPress,
      overtitle,
      params,
      picture,
      rightIcon,
      routeName: name,
      statustitle,
      statustitleIcon,
      statusColor,
      statusLabel,
      statusPosition = 'belowTeaser',
      subtitle,
      targetTabIndex,
      teaserTitle,
      title,
      topDivider
    } = item;
    const showDivider = listStyle?.divider?.visible ?? bottomDivider ?? true;
    const navigate = () =>
      navigation &&
      navigateToRoute({
        navigation,
        params,
        routeName: name,
        targetTabIndex,
        usePush: true
      });
    let titleText = isHeadlineTitle ? (
      <HeadlineText small listTextStyle={listStyle?.titleStyle} numberOfLines={titleNumberOfLines}>
        {trimNewLines(title)}
      </HeadlineText>
    ) : withCard ? (
      <BoldText
        style={styles.topMargin}
        listTextStyle={listStyle?.titleStyle}
        numberOfLines={titleNumberOfLines}
      >
        {trimNewLines(title)}
      </BoldText>
    ) : (
      <BoldText small listTextStyle={listStyle?.titleStyle} numberOfLines={titleNumberOfLines}>
        {trimNewLines(title)}
      </BoldText>
    );

    let status = '';
    if (showOpenStatus) {
      status = isOpen(params?.details?.openingHours)?.open ? 'Jetzt geöffnet' : 'Geschlossen';
    }

    const defaultAccessibilityLabel = overtitle
      ? `${trimNewLines(overtitle)} (${trimNewLines(title)}) ${consts.a11yLabel.button}`
      : `(${trimNewLines(title)}) ${consts.a11yLabel.button}`;

    if (teaserTitle) {
      titleText = (
        <>
          {titleText}
          <RegularText small numberOfLines={subtitleNumberOfLines}>
            {teaserTitle}
          </RegularText>
        </>
      );
    }

    if (statustitle) {
      titleText = (
        <>
          {titleText}
          <WrapperRow style={styles.statustitleWrapper}>
            {!!statustitleIcon && statustitleIcon}
            <RegularText small placeholder numberOfLines={subtitleNumberOfLines}>
              {statustitle}
            </RegularText>
          </WrapperRow>
        </>
      );
    }

    const showSubtitle = !noSubtitle && !!subtitle && statusPosition !== 'replaceTeaser';
    const statusIndicator = statusLabel ? (
      <ParticipationProjectStatusIndicator
        color={statusColor}
        containerStyle={styles.statusWrapper}
        label={statusLabel}
        small
      />
    ) : null;

    // `title` is the first line and `subtitle` the second line, so `title` is used with our subtitle
    // content and `subtitle` is used with the main title
    return (
      <ListItem
        bottomDivider={showDivider}
        topDivider={topDivider !== undefined ? topDivider : false}
        containerStyle={[
          styles.container,
          containerStyle,
          listStyle?.containerStyle,
          showDivider && dividerStyle(listStyle?.divider)
        ]}
        badge={
          badge && {
            ...badge,
            badgeStyle: [styles.badge, badge.badgeStyle],
            textStyle: [styles.badgeText, badge.textStyle]
          }
        }
        onPress={() => (onPress ? onPress(navigation) : navigate())}
        disabled={!navigation}
        delayPressIn={0}
        Component={Touchable}
        accessibilityLabel={
          accessibilityLabel || itemAccessibilityLabel || defaultAccessibilityLabel
        }
      >
        <WrapperRow style={styles.listItemContent}>
          {leftIcon ||
            (leftImage && !!picture?.url ? (
              <Image
                source={{ uri: picture.url }}
                contentPosition={imageContentPosition}
                style={[styles.smallImage, imageStyle, withCard && styles.withBigCardStyle]}
                borderRadius={listStyle?.imageStyle?.borderRadius ?? normalize(8)}
                containerStyle={[styles.smallImageContainer, imageContainerStyle]}
              />
            ) : undefined)}

          {withCard ? (
            <ListItem.Content style={listStyle?.contentContainerStyle}>
              {!!overtitle && (
                <HeadlineText
                  smallest
                  uppercase
                  listTextStyle={listStyle?.overtitleStyle}
                  style={styles.overtitleMarginBottom}
                >
                  {trimNewLines(overtitle)}
                </HeadlineText>
              )}
              {titleText}
              {statusIndicator}
              {showSubtitle && (
                <RegularText
                  small
                  listTextStyle={listStyle?.subtitleStyle}
                  style={styles.subtitle}
                  numberOfLines={subtitleNumberOfLines}
                >
                  {subtitle}
                </RegularText>
              )}
            </ListItem.Content>
          ) : (
            <ListItem.Content
              style={
                listStyle?.contentContainerStyle
                  ? [listItemStyle, listStyle.contentContainerStyle]
                  : listItemStyle
              }
            >
              {!noOvertitle && !!overtitle && (
                <HeadlineText
                  smallest
                  uppercase
                  listTextStyle={listStyle?.overtitleStyle}
                  style={styles.overtitleMarginBottom}
                >
                  {trimNewLines(overtitle)}
                </HeadlineText>
              )}
              {titleText}
              {statusIndicator}
              {showSubtitle && (
                <RegularText
                  small
                  listTextStyle={listStyle?.subtitleStyle}
                  style={styles.subtitle}
                  numberOfLines={subtitleNumberOfLines}
                >
                  {subtitle}
                </RegularText>
              )}
              {!!status && <RegularText>{status}</RegularText>}
            </ListItem.Content>
          )}

          {rightIcon ||
            (rightImage && !!picture?.url ? (
              <Image
                source={{ uri: picture.url }}
                style={[styles.smallImage, withCard && styles.withBigCardStyle]}
                borderRadius={
                  listStyle?.imageStyle?.borderRadius ?? (withCard ? normalize(8) : undefined)
                }
                containerStyle={styles.smallImageContainer}
              />
            ) : undefined)}

          {count !== undefined && count !== null && (
            <BoldText listTextStyle={listStyle?.badgeStyle}>{count}</BoldText>
          )}

          {!listsWithoutArrows && !!navigation && !withCard && (
            <Icon.ArrowRight
              color={listStyle?.iconStyle?.color ?? colors.text}
              size={normalize(18)}
            />
          )}
        </WrapperRow>
      </ListItem>
    );
  }
);
/* eslint-enable complexity */

/* Dynamic theme styles cannot be resolved by react-native/no-unused-styles. */
/* eslint-disable react-native/no-unused-styles */
const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    badge: {
      backgroundColor: colors.primary
    },
    badgeText: {
      color: colors.onPrimary
    },
    container: {
      backgroundColor: colors.transparent,
      paddingHorizontal: 0,
      paddingVertical: normalize(16)
    },
    listItemContent: {
      alignItems: 'center',
      columnGap: 16,
      flex: 1
    },
    overtitleMarginBottom: {
      marginBottom: normalize(4)
    },
    smallImage: {
      height: normalize(72),
      width: normalize(96)
    },
    smallImageContainer: {
      alignSelf: 'flex-start'
    },
    statusWrapper: {
      marginTop: normalize(4)
    },
    statustitleWrapper: {
      marginTop: normalize(7)
    },
    subtitle: {
      marginTop: normalize(6)
    },
    topMargin: {
      marginTop: normalize(4)
    },
    withBigCardStyle: {
      height: normalize(72),
      width: normalize(96)
    }
  });
/* eslint-enable react-native/no-unused-styles */

TextListItem.displayName = 'TextListItem';

TextListItem.propTypes = {
  accessibilityLabel: PropTypes.string,
  containerStyle: PropTypes.object,
  imageContainerStyle: PropTypes.object,
  imageContentPosition: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
  imageStyle: PropTypes.object,
  item: PropTypes.object.isRequired,
  leftImage: PropTypes.bool,
  listItemStyle: PropTypes.object,
  listStyle: PropTypes.object,
  listsWithoutArrows: PropTypes.bool,
  navigation: PropTypes.object,
  noOvertitle: PropTypes.bool,
  noSubtitle: PropTypes.bool,
  rightImage: PropTypes.bool,
  showOpenStatus: PropTypes.bool,
  subtitleNumberOfLines: PropTypes.number,
  titleNumberOfLines: PropTypes.number,
  withCard: PropTypes.bool
};
