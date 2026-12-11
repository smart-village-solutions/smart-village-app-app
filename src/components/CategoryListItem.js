import _upperFirst from 'lodash/upperFirst';
import PropTypes from 'prop-types';
import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { Badge, ListItem } from 'react-native-elements';

import { consts, Icon, IconUrl, normalize } from '../config';
import { ThemeContext } from '../ThemeContext';

import { BoldText, RegularText } from './Text';
import { Touchable } from './Touchable';

const renderCategoryIcon = (iconName, markerImage, color) => {
  if (!iconName) return null;

  const SelectedIcon = Icon[_upperFirst(iconName)];
  if (SelectedIcon) return <SelectedIcon color={color} />;

  const markerUri = markerImage?.uri ?? markerImage?.source?.uri;
  const fallback =
    typeof markerUri === 'string' && markerUri.trim() ? (
      <Image
        accessible={false}
        importantForAccessibility="no"
        resizeMode="contain"
        source={{ uri: markerUri }}
        style={markerIconStyles.image}
      />
    ) : undefined;

  return <IconUrl fallback={fallback} iconName={iconName} />;
};

export class CategoryListItem extends React.PureComponent {
  static contextType = ThemeContext;

  render() {
    const { colors } = this.context;
    const styles = createStyles(colors);
    const {
      categoryTitles,
      index,
      item,
      markerImage,
      navigation,
      noSubtitle = false,
      section,
      showIcon = true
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

    return (
      <ListItem
        bottomDivider={
          bottomDivider !== undefined
            ? bottomDivider
            : item.toursTreeCount > 0
            ? index < section.data.length - 1 // do not show a bottomDivider after last entry
            : true
        }
        topDivider={topDivider !== undefined ? topDivider : false}
        containerStyle={styles.container}
        onPress={() => navigation.push(name, params)}
        delayPressIn={0}
        Component={Touchable}
        accessibilityLabel={`(${title}) ${consts.a11yLabel.poiCount} ${count} ${consts.a11yLabel.button}`}
      >
        {showIcon && renderCategoryIcon(iconName, markerImage, colors.darkText)}

        <ListItem.Content>
          {noSubtitle || !subtitle ? null : <RegularText small>{subtitle}</RegularText>}
          <BoldText noSubtitle={noSubtitle}>{title}</BoldText>
        </ListItem.Content>

        <Badge value={count} badgeStyle={styles.badge} textStyle={styles.badgeText} />

        <Icon.ArrowRight color={colors.darkText} size={normalize(18)} />
      </ListItem>
    );
  }
}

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

const markerIconStyles = StyleSheet.create({
  image: {
    height: normalize(24),
    width: normalize(24)
  }
});

CategoryListItem.propTypes = {
  categoryTitles: PropTypes.object.isRequired,
  index: PropTypes.number.isRequired,
  item: PropTypes.object.isRequired,
  markerImage: PropTypes.object,
  navigation: PropTypes.object.isRequired,
  noSubtitle: PropTypes.bool,
  section: PropTypes.object.isRequired,
  showIcon: PropTypes.bool
};
