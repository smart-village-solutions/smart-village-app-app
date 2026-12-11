import _filter from 'lodash/filter';
import PropTypes from 'prop-types';
import React, { useContext } from 'react';
import { ActivityIndicator, SectionList, StyleSheet } from 'react-native';

import { normalize, texts } from '../config';
import { useMapSettings } from '../hooks/map/mapFeatureConfig';
import { SettingsContext } from '../SettingsProvider';
import { ThemeContext } from '../ThemeContext';

import { CategoryListItem } from './CategoryListItem';
import { LoadingContainer } from './LoadingContainer';
import { SectionHeader } from './SectionHeader';

export const CategoryList = (props) => {
  const { globalSettings } = useContext(SettingsContext);
  const showIcons = globalSettings?.sections?.categoryListShowIcons !== false;
  const { data: mapSettings } = useMapSettings({
    skip: !showIcons || !props.data?.some(({ iconName }) => iconName)
  });

  return (
    <CategoryListContent
      {...props}
      markerImages={mapSettings?.markerImages}
      showIcons={showIcons}
    />
  );
};

class CategoryListContent extends React.PureComponent {
  static contextType = ThemeContext;

  keyExtractor = (item, index) => `index${index}-id${item.id}`;

  renderSectionHeader = ({ section: { title, data } }) => {
    const { hasSectionHeader = true } = this.props;

    if (!title || !data?.length || !hasSectionHeader) return null;

    return <SectionHeader title={title} containerStyle={styles.sectionHeaderContainer} />;
  };

  render() {
    const { colors } = this.context;
    const {
      categoryTitles = {},
      data,
      ListFooterComponent,
      ListHeaderComponent,
      markerImages,
      navigation,
      noSubtitle = false,
      queryVariables,
      refreshControl,
      showIcons
    } = this.props;
    const {
      categoryTitlesPointsOfInterest = texts.categoryTitles.pointsOfInterest,
      categoryTitlesTours = texts.categoryTitles.tours
    } = categoryTitles;

    if (!data?.length) {
      return (
        <LoadingContainer>
          <ActivityIndicator color={colors.refreshControl} />
        </LoadingContainer>
      );
    }

    // Sorting data alphabetically
    const sortedData = [...data].sort((a, b) => a.title.localeCompare(b.title));

    const sectionedData = [
      {
        title: categoryTitlesPointsOfInterest,
        data: _filter(
          sortedData,
          (category) =>
            !!category.pointsOfInterestTreeCount && (!category.parent || queryVariables.ids)
        )
      },
      {
        title: categoryTitlesTours,
        data: _filter(
          sortedData,
          (category) => !!category.toursTreeCount && (!category.parent || queryVariables.ids)
        )
      }
    ];

    return (
      <SectionList
        contentContainerStyle={styles.contentContainer}
        keyExtractor={this.keyExtractor}
        ListFooterComponent={ListFooterComponent}
        ListHeaderComponent={ListHeaderComponent}
        refreshControl={refreshControl}
        renderItem={({ item, index, section }) => (
          <CategoryListItem
            categoryTitles={{ categoryTitlesPointsOfInterest, categoryTitlesTours }}
            index={index}
            item={item}
            markerImage={item.iconName ? markerImages?.[item.iconName] : undefined}
            navigation={navigation}
            noSubtitle={noSubtitle}
            section={section}
            showIcon={showIcons}
          />
        )}
        renderSectionHeader={this.renderSectionHeader}
        sections={sectionedData}
        stickySectionHeadersEnabled
      />
    );
  }
}

const styles = StyleSheet.create({
  contentContainer: {
    paddingHorizontal: normalize(16)
  },
  sectionHeaderContainer: {
    paddingLeft: 0,
    paddingRight: 0
  }
});

CategoryList.propTypes = {
  categoryTitles: PropTypes.object,
  data: PropTypes.array,
  hasSectionHeader: PropTypes.bool,
  ListFooterComponent: PropTypes.object,
  ListHeaderComponent: PropTypes.object,
  navigation: PropTypes.object.isRequired,
  noSubtitle: PropTypes.bool,
  queryVariables: PropTypes.object,
  refreshControl: PropTypes.object
};

CategoryListContent.propTypes = {
  ...CategoryList.propTypes,
  markerImages: PropTypes.object,
  showIcons: PropTypes.bool.isRequired
};
