import _upperFirst from 'lodash/upperFirst';
import PropTypes from 'prop-types';
import React from 'react';
import { StyleSheet } from 'react-native';
import { Badge, ListItem } from 'react-native-elements';

import { consts, Icon, IconUrl, normalize } from '../config';
import { dividerStyle } from '../helpers/listStyle';
import { ThemeContext } from '../ThemeContext';

import { BoldText, RegularText } from './Text';
import { Touchable } from './Touchable';

export class CategoryListItem extends React.PureComponent {
  static contextType = ThemeContext;

  render() {
    const { colors } = this.context;
    const styles = createStyles(colors);
    const {
      categoryTitles,
      index,
      item,
      listStyle,
      navigation,
      noSubtitle = false,
      section
    } = this.props;
    const {
      bottomDivider,
      iconName,
      params,
      pointsOfInterestTreeCount,
      routeName: name,
      subtitle,
      title,
      topDivider,
      toursTreeCount
    } = item;
    const { categoryTitlesPointsOfInterest } = categoryTitles;
    const count =
      section.title === categoryTitlesPointsOfInterest ? pointsOfInterestTreeCount : toursTreeCount;

    const IconKey = iconName ? _upperFirst(iconName) : undefined;
    const SelectedIcon = IconKey && Icon[IconKey] ? Icon[IconKey] : null;

    const { showDivider, containerStyle, badgeText, iconColor } = resolveRowStyles(
      styles,
      colors,
      listStyle,
      bottomDivider,
      toursTreeCount > 0 && index >= section.data.length - 1
    );

    return (
      <ListItem
        bottomDivider={showDivider}
        topDivider={topDivider !== undefined ? topDivider : false}
        containerStyle={containerStyle}
        onPress={() => navigation.push(name, params)}
        delayPressIn={0}
        Component={Touchable}
        accessibilityLabel={`(${title}) ${consts.a11yLabel.poiCount} ${count} ${consts.a11yLabel.button}`}
      >
        {iconName ? (
          SelectedIcon ? (
            <SelectedIcon color={iconColor} />
          ) : (
            <IconUrl iconName={iconName} />
          )
        ) : null}

        <ListItem.Content style={listStyle?.contentContainerStyle}>
          {noSubtitle || !subtitle ? null : (
            <RegularText small listTextStyle={listStyle?.subtitleStyle}>
              {subtitle}
            </RegularText>
          )}
          <BoldText listTextStyle={listStyle?.titleStyle} noSubtitle={noSubtitle}>
            {title}
          </BoldText>
        </ListItem.Content>

        <Badge value={count} badgeStyle={styles.badge} textStyle={badgeText} />

        <Icon.ArrowRight color={iconColor} size={normalize(18)} />
      </ListItem>
    );
  }
}

const resolveRowStyles = (styles, colors, listStyle, bottomDivider, isLastTour) => {
  const showDivider = listStyle?.divider?.visible ?? bottomDivider ?? !isLastTour;
  return {
    showDivider,
    containerStyle: listStyle
      ? [styles.container, listStyle.containerStyle, showDivider && dividerStyle(listStyle.divider)]
      : styles.container,
    badgeText: listStyle?.badgeStyle ? [styles.badgeText, listStyle.badgeStyle] : styles.badgeText,
    iconColor: listStyle?.iconStyle?.color ?? colors.darkText
  };
};

const createStyles = (colors) =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.transparent,
      paddingHorizontal: 0,
      paddingVertical: normalize(15.8)
    },
    badge: {
      backgroundColor: colors.transparent,
      borderWidth: 0,
      flex: 1
    },
    badgeText: {
      color: colors.darkText,
      fontSize: normalize(14),
      fontFamily: 'bold',
      lineHeight: normalize(20)
    }
  });

CategoryListItem.propTypes = {
  categoryTitles: PropTypes.object.isRequired,
  index: PropTypes.number.isRequired,
  item: PropTypes.object.isRequired,
  listStyle: PropTypes.object,
  navigation: PropTypes.object.isRequired,
  noSubtitle: PropTypes.bool,
  section: PropTypes.object.isRequired
};
