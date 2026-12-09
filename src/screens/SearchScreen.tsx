import { FlashList } from '@shopify/flash-list';
import _camelCase from 'lodash/camelCase';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { TouchableOpacity } from 'react-native';
import { SearchBar } from 'react-native-elements';
import { useQueries, useQuery } from 'react-query';

import {
  DefaultKeyboardAvoidingView,
  EmptyMessage,
  RegularText,
  SafeAreaViewFlex,
  Wrapper
} from '../components';
import { consts, device, Icon, texts } from '../config';
import {
  DEFAULT_SEARCH_FILTER,
  parseListItemsFromQuery,
  pluralizeSearchRecordType
} from '../helpers';
import { useRenderItem } from '../hooks';
import { getQuery, QUERY_TYPES } from '../queries';
import { useReadAloudScrollContentContainerStyle } from '../ReadAloudAvailabilityProvider';
import { ReactQueryClient } from '../ReactQueryClient';
import { SettingsContext } from '../SettingsProvider';
import { useThemeStyles } from '../hooks/useThemeStyles';
import { useTheme } from '../hooks/useTheme';

import { createSearchStyles } from './searchStyles';

const MAX_INITIAL_NUM_TO_RENDER = 15;
const keyExtractor = (item: { id?: any } | string, index: any) => {
  if (typeof item === 'string') {
    return `index${index}-header${item}`;
  }

  return `index${index}-id${item.id}`;
};

export const SearchScreen = ({ navigation }) => {
  const { colors, isDark } = useTheme();

  const styles = useThemeStyles(createSearchStyles);
  const { globalSettings } = useContext(SettingsContext);
  const { sections: sectionsGlobalSettings = {}, settings = {} } = globalSettings;
  const { search: searchSettings = {} } = settings;
  const {
    minSearchLength = 3,
    filter = DEFAULT_SEARCH_FILTER,
    texts: searchSettingsTexts = {}
  } = searchSettings;
  const searchTexts = { ...texts.search, ...searchSettingsTexts };
  const flashListRef = useRef();
  const listContentContainerStyle = useReadAloudScrollContentContainerStyle();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const debounceTimeoutRef = useRef(null);
  const reactQueryClientRef = useRef(null);
  const searchBarRef = useRef(null);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      searchBarRef?.current?.focus();
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [searchBarRef]);

  useEffect(() => {
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    debounceTimeoutRef.current = setTimeout(() => {
      setDebouncedSearch(search);
    }, 600);

    return () => clearTimeout(debounceTimeoutRef.current);
  }, [search]);

  const query = QUERY_TYPES.SEARCH;
  const queryVariables = {
    query: debouncedSearch,
    filter
  };

  const { data, isLoading } = useQuery(
    [query, queryVariables],
    async () => {
      if (!reactQueryClientRef.current) {
        reactQueryClientRef.current = await ReactQueryClient();
      }

      return await reactQueryClientRef.current.request(getQuery(query), queryVariables);
    },
    {
      enabled: !!search && search.length >= minSearchLength
    }
  );

  const sections = useMemo(() => {
    if (!data?.[query]) return [];

    const sectionsFromData = [];

    data?.[query].forEach((item) => {
      if (!item.id || !item.recordType) return;

      const recordType = item.recordType;

      let section = sectionsFromData.find((s) => s.recordType === recordType);

      if (!section) {
        section = {
          ids: [],
          recordType,
          title: searchTexts.recordTypes?.[_camelCase(recordType)] || recordType
        };
        sectionsFromData.push(section);
      }

      section.ids.push(item.id);
    });

    return sectionsFromData;
  }, [data, query, searchTexts]);

  const recordTypeQueries = useQueries(
    sections.map((section) => ({
      queryKey: [section.recordType, section.ids],
      queryFn: async () => {
        if (!reactQueryClientRef.current) {
          reactQueryClientRef.current = await ReactQueryClient();
        }

        return reactQueryClientRef.current.request(
          getQuery(pluralizeSearchRecordType(section.recordType)),
          {
            ids: section.ids
          }
        );
      },
      enabled: section.ids.length > 0
    }))
  );

  const sectionedData = useMemo(() => {
    const sectionedDataFromSections = [];

    sections.forEach((section, index) => {
      const recordTypeQuery = recordTypeQueries[index];
      const innerQuery = pluralizeSearchRecordType(section.recordType);
      const items = parseListItemsFromQuery(
        innerQuery,
        recordTypeQuery?.data,
        innerQuery === QUERY_TYPES.NEWS_ITEMS
          ? sectionsGlobalSettings?.categoriesNews?.[0].categoryTitleDetail ||
              texts.detailTitles.newsItem
          : undefined,
        {
          withDate: innerQuery === QUERY_TYPES.EVENT_RECORDS,
          withTime: innerQuery === QUERY_TYPES.EVENT_RECORDS
        }
      );

      if (!items || items.length === 0) return;

      sectionedDataFromSections.push(section.title);
      sectionedDataFromSections.push(items);
    });

    return sectionedDataFromSections;
  }, [sections, recordTypeQueries]);

  const groupKey = 'recordType';
  const stickyHeaderIndices = useMemo(
    () =>
      sectionedData
        .map((item, index) => {
          if (typeof item === 'string') {
            return index;
          } else {
            return null;
          }
        })
        .filter((item) => item !== null),
    [sectionedData]
  );

  const renderItem = useRenderItem(query, navigation, {
    queryVariables: { ...queryVariables, groupKey }
  });

  return (
    <SafeAreaViewFlex>
      <DefaultKeyboardAvoidingView>
        <SearchBar
          cancelButtonProps={{
            accessibilityLabel: searchTexts.abort,
            color: colors.primary
          }}
          cancelButtonTitle={searchTexts.abort}
          clearIcon={() => (
            <TouchableOpacity
              accessibilityLabel={`${texts.accessibilityLabels.searchInputIcons.delete} ${consts.a11yLabel.button}`}
              accessibilityRole="button"
              activeOpacity={1}
              onPress={() => searchBarRef?.current?.clear?.()}
            >
              <Icon.Close color={colors.primary} />
            </TouchableOpacity>
          )}
          containerStyle={styles.searchBarContainer}
          inputContainerStyle={styles.inputContainerStyle}
          inputStyle={styles.inputStyle}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          loadingProps={{
            color: colors.primary
          }}
          onChangeText={setSearch}
          placeholder={searchTexts.placeholder}
          placeholderTextColor={colors.placeholder}
          platform={device.platform === 'ios' ? device.platform : 'default'}
          ref={searchBarRef}
          searchIcon={() => <Icon.Search color={colors.primary} />}
          selectionColor={colors.primary}
          showCancel
          showLoading={isLoading}
          value={search}
        />
        <FlashList
          contentContainerStyle={listContentContainerStyle}
          data={sectionedData}
          estimatedItemSize={MAX_INITIAL_NUM_TO_RENDER}
          ItemSeparatorComponent={null}
          keyboardShouldPersistTaps="handled"
          keyExtractor={keyExtractor}
          ListEmptyComponent={
            !isLoading && search.length >= minSearchLength ? (
              <EmptyMessage title={searchTexts.noResults} />
            ) : (
              !isLoading && (
                <Wrapper>
                  <RegularText placeholder small center>
                    {searchTexts.pleaseSearch}
                  </RegularText>
                </Wrapper>
              )
            )
          }
          ref={flashListRef}
          renderItem={renderItem}
          stickyHeaderIndices={stickyHeaderIndices}
        />
      </DefaultKeyboardAvoidingView>
    </SafeAreaViewFlex>
  );
};
