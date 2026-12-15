import PropTypes from 'prop-types';
import React, { memo, useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Card, Divider } from 'react-native-elements';

import { consts, normalize } from '../config';
import { imageHeight, imageWidth, momentFormat, navigateToRoute, trimNewLines } from '../helpers';
import { dividerStyle } from '../helpers/listStyle';
import { useTheme } from '../hooks/useTheme';

import { Image } from './Image';
import { SueCategory, SueStatus } from './SUE';
import { HeadlineText, RegularText } from './Text';
import { Touchable } from './Touchable';
import { Wrapper, WrapperHorizontal } from './Wrapper';

const keyExtractor = (item, index) => `item${item}-index${index}`;

const getContentSequence = ({ contentSequence, isSue, noOvertitle, hasCategory }) => {
  if (Array.isArray(contentSequence) && contentSequence.length) return contentSequence;

  const sequence = ['picture'];
  if (!noOvertitle) sequence.push('overtitle');
  if (!isSue) return [...sequence, 'title', 'subtitle'];

  sequence.push('subtitle');
  if (hasCategory) sequence.push('category', 'divider');
  return [...sequence, 'title', 'address', 'status'];
};

const renderCardContent = ({
  bigTitle,
  horizontal,
  index,
  isSue,
  item,
  listStyle,
  noOvertitle,
  themedStyles
}) => {
  const {
    address,
    appDesignSystem = {},
    aspectRatio,
    iconName,
    overtitle,
    picture,
    requestedDatetime,
    serviceName,
    status,
    subtitle,
    title
  } = item;
  const { sueListItem = {} } = appDesignSystem;
  const {
    contentSequence,
    imageBorderRadius = normalize(8),
    imageStyle,
    textsStyle = {}
  } = isSue ? sueListItem : appDesignSystem;

  const { generalStyle, subtitleStyle, titleStyle, overtitleStyle } = textsStyle;

  const hasCategory = !!serviceName && !!requestedDatetime;

  const titleComponent = (
    <HeadlineText
      key={keyExtractor(title, index)}
      small={!bigTitle}
      listTextStyle={listStyle?.titleStyle}
      style={[generalStyle, titleStyle]}
    >
      {horizontal && title?.length > 60 ? title.substring(0, 60) + '...' : title}
    </HeadlineText>
  );

  const sequenceMap = {
    picture: () =>
      picture?.url ? (
        <Image
          borderRadius={isSue ? 0 : listStyle?.imageStyle?.borderRadius ?? imageBorderRadius}
          style={[
            stylesWithProps({ aspectRatio, horizontal, listStyle }).image,
            isSue && styles.sueImage
          ]}
          containerStyle={[styles.imageContainer, isSue && styles.sueImage, imageStyle]}
          key={keyExtractor(picture.url, index)}
          placeholderStyle={themedStyles.placeholderStyle}
          source={{ uri: picture.url }}
        />
      ) : null,
    overtitle: () =>
      !!overtitle && (
        <HeadlineText
          key={keyExtractor(overtitle, index)}
          smallest
          listTextStyle={listStyle?.overtitleStyle}
          uppercase
          style={[
            picture?.url && styles.overtitleMarginTop,
            styles.overtitleMarginBottom,
            generalStyle,
            overtitleStyle
          ]}
        >
          {trimNewLines(overtitle)}
        </HeadlineText>
      ),
    subtitle: () =>
      !!subtitle && (
        <RegularText
          key={keyExtractor(subtitle, index)}
          small
          listTextStyle={listStyle?.subtitleStyle}
          style={[styles.subtitle, generalStyle, subtitleStyle]}
        >
          {subtitle}
        </RegularText>
      ),
    title: () =>
      !!title &&
      (isSue ? (
        <WrapperHorizontal key={keyExtractor(title, index)}>{titleComponent}</WrapperHorizontal>
      ) : (
        titleComponent
      )),
    ...(isSue
      ? {
          // SUE
          address: () =>
            !!address && (
              <Wrapper key={keyExtractor(address, index)}>
                <RegularText small>{address}</RegularText>
              </Wrapper>
            ),
          category: () =>
            hasCategory && (
              <SueCategory
                key={keyExtractor(serviceName, index)}
                serviceName={serviceName}
                requestedDatetime={requestedDatetime}
              />
            ),
          divider: () => (
            <Wrapper key={keyExtractor('divider', index)} noPaddingTop>
              <Divider style={themedStyles.divider} />
            </Wrapper>
          ),
          status: () =>
            !!status && (
              <SueStatus key={keyExtractor(status, index)} iconName={iconName} status={status} />
            )
        }
      : {})
  };

  const sequence = getContentSequence({ contentSequence, isSue, noOvertitle, hasCategory });
  return sequence.map((key) => sequenceMap[key]?.());
};

export const CardListItem = memo(
  ({
    bigTitle = false,
    horizontal = false,
    index,
    isSue = false,
    item,
    listStyle,
    navigation,
    noOvertitle = false
  }) => {
    const { colors } = useTheme();
    const themedStyles = useMemo(() => createThemedStyles(colors), [colors]);
    const {
      appDesignSystem = {},
      overtitle,
      params,
      requestedDatetime,
      routeName: name,
      serviceName,
      targetTabIndex,
      subtitle,
      title
    } = item;
    const { containerStyle, contentContainerStyle } = appDesignSystem;

    const accessibilityLabel = [
      !!requestedDatetime && momentFormat(requestedDatetime),
      !!serviceName && serviceName,
      !!overtitle && overtitle,
      !!title && title,
      !!subtitle && subtitle
    ]
      .filter((text) => !!text)
      .map((text) => `(${text})`)
      .join(' ');

    return (
      <Touchable
        accessibilityLabel={`${accessibilityLabel} ${consts.a11yLabel.button}`}
        onPress={() =>
          navigation &&
          navigateToRoute({
            navigation,
            params,
            routeName: name,
            targetTabIndex,
            usePush: true
          })
        }
        disabled={!navigation}
      >
        <View
          style={
            listStyle?.divider?.visible && item.bottomDivider !== false
              ? [themedStyles.bottomDivider, dividerStyle(listStyle.divider)]
              : undefined
          }
        >
          <Card
            containerStyle={[
              styles.container,
              themedStyles.container,
              stylesWithProps({ horizontal }).container,
              containerStyle,
              listStyle?.containerStyle
            ]}
          >
            <View
              style={[
                stylesWithProps({ horizontal, listStyle }).contentContainer,
                isSue && [styles.sueContentContainer, themedStyles.sueContentContainer],
                contentContainerStyle,
                listStyle?.contentContainerStyle
              ]}
            >
              {renderCardContent({
                bigTitle,
                horizontal,
                index,
                isSue,
                item,
                listStyle,
                noOvertitle,
                themedStyles
              })}
            </View>
          </Card>
        </View>
      </Touchable>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    borderWidth: 0,
    margin: 0,
    paddingVertical: normalize(16),
    ...Platform.select({
      android: {
        elevation: 0
      },
      ios: {
        shadowColor: 'transparent'
      }
    })
  },
  overtitleMarginBottom: {
    marginBottom: normalize(4)
  },
  overtitleMarginTop: {
    marginTop: normalize(6)
  },
  subtitle: {
    marginTop: normalize(6)
  },
  imageContainer: {
    marginBottom: normalize(8)
  },
  sueContentContainer: {
    borderRadius: normalize(8),
    borderWidth: 1,
    width: '100%'
  },
  sueImage: {
    alignSelf: 'auto',
    borderTopLeftRadius: normalize(8),
    borderTopRightRadius: normalize(8),
    width: '100%'
  }
});

/* Dynamic theme styles cannot be resolved by react-native/no-unused-styles. */
/* eslint-disable react-native/no-unused-styles */
const createThemedStyles = (colors) =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.transparent
    },
    bottomDivider: { borderBottomColor: colors.border },
    divider: {
      backgroundColor: colors.border
    },
    placeholderStyle: {
      backgroundColor: colors.surface,
      flex: 1
    },
    sueContentContainer: {
      borderColor: colors.border
    }
  });
/* eslint-enable react-native/no-unused-styles */

/* eslint-disable react-native/no-unused-styles */
/* this works properly, we do not want that warning */
const stylesWithProps = ({ aspectRatio, horizontal, listStyle }) => {
  let width = imageWidth();

  if (horizontal) {
    // image width should be only 70% when rendering horizontal cards
    width = width * 0.7;
  }

  // The card and its image have explicit widths, so reserve space for added padding.
  const defaultPadding = horizontal ? normalize(14) : 0;
  const outerPadding = listStyle?.containerStyle?.paddingHorizontal ?? defaultPadding;
  const innerPadding = listStyle?.contentContainerStyle?.paddingHorizontal ?? 0;
  const maxWidth = width - 2 * (normalize(16) + outerPadding - defaultPadding);
  const pictureWidth = maxWidth - 2 * innerPadding;

  return StyleSheet.create({
    container: {
      paddingHorizontal: defaultPadding
    },
    contentContainer: {
      width: maxWidth
    },
    image: {
      height: imageHeight(pictureWidth, aspectRatio),
      width: pictureWidth
    }
  });
};
/* eslint-enable react-native/no-unused-styles */

CardListItem.displayName = 'CardListItem';

CardListItem.propTypes = {
  bigTitle: PropTypes.bool,
  horizontal: PropTypes.bool,
  index: PropTypes.number,
  isSue: PropTypes.bool,
  item: PropTypes.object.isRequired,
  listStyle: PropTypes.object,
  navigation: PropTypes.object,
  noOvertitle: PropTypes.bool
};
