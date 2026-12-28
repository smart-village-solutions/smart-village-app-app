import React from 'react';
import { FlatList, StyleSheet } from 'react-native';

import { normalize } from '../../config';
import type { ListStyle } from '../../helpers/listStyle';
import { ItemData, TextListItem } from '../TextListItem';

export const SearchResultSectionList = ({
  data,
  getListStyle,
  listsWithoutArrows,
  navigation,
  noOvertitle,
  noSubtitle
}: {
  data: ItemData[];
  getListStyle?: (item: ItemData) => ListStyle | undefined;
  listsWithoutArrows?: boolean;
  navigation: any;
  noOvertitle?: boolean;
  noSubtitle?: boolean;
}) => {
  return (
    <FlatList
      data={data}
      keyExtractor={(item, index) => `index${index}-id${item.id}`}
      renderItem={({ item }) => (
        <TextListItem
          listStyle={getListStyle?.(item)}
          item={{
            ...item,
            bottomDivider: true
          }}
          {...{
            leftImage: true,
            listsWithoutArrows,
            navigation,
            noOvertitle,
            noSubtitle
          }}
        />
      )}
      scrollEnabled={false}
      style={styles.searchResultsListContainer}
    />
  );
};

const styles = StyleSheet.create({
  searchResultsListContainer: {
    paddingHorizontal: normalize(16)
  }
});
