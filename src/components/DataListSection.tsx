import { StackNavigationProp } from '@react-navigation/stack';
import _shuffle from 'lodash/shuffle';
import _sortBy from 'lodash/sortBy';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';

import { getTitleForQuery, parseListItemsFromQuery } from '../helpers';
import { QUERY_TYPES } from '../queries';
import { useTheme } from '../hooks/useTheme';

import { Button } from './Button';
import { ListComponent } from './ListComponent';
import { LoadingContainer } from './LoadingContainer';
import { SectionHeader } from './SectionHeader';
import { BoldText } from './Text';
import { Touchable } from './Touchable';
import { Wrapper } from './Wrapper';

const pointsOfInterestAndToursListCache = new Map<number, unknown[]>();

// Keep exactly one shuffled snapshot per fetched data version so tab switches reuse the same order.
const cachePointsOfInterestAndToursListData = (cacheKey: number, listData: unknown[]) => {
  pointsOfInterestAndToursListCache.set(cacheKey, listData);

  if (pointsOfInterestAndToursListCache.size > 1) {
    const oldestKey = pointsOfInterestAndToursListCache.keys().next().value;

    if (oldestKey !== undefined) {
      pointsOfInterestAndToursListCache.delete(oldestKey);
    }
  }

  return listData;
};

type Props = {
  additionalData?: unknown[];
  bookmarkSuffix?: number | string;
  buttonTitle?: string;
  dateTimeFormat?: string;
  horizontal?: boolean;
  isIndexStartingAt1?: boolean;
  isRandom?: boolean;
  limit?: number;
  linkTitle?: string;
  listType?: string;
  loading?: boolean;
  navigate?: () => void;
  navigateButton?: () => void;
  navigateLink?: () => void;
  navigation: StackNavigationProp<Record<string, object | undefined>>;
  placeholder?: React.ReactElement;
  query: string;
  queryUpdatedAt?: number;
  queryVariables?: Record<string, unknown>;
  sectionData?: unknown[];
  sectionTitle?: string;
  sectionTitleDetail?: string;
  showEventDateTime?: boolean;
  showButton?: boolean;
  showLink?: boolean;
  skipLastDivider?: boolean;
};

const removeLastDivider = (data: unknown[]) =>
  data.map((item, index) =>
    item && typeof item === 'object' ? { ...item, bottomDivider: index !== data.length - 1 } : item
  );

/* eslint-disable complexity */
export const DataListSection = ({
  additionalData,
  bookmarkSuffix,
  buttonTitle,
  dateTimeFormat,
  horizontal,
  isIndexStartingAt1,
  isRandom = false,
  limit = 3,
  linkTitle,
  loading,
  navigate,
  navigateButton,
  navigateLink,
  navigation,
  listType,
  placeholder,
  query,
  queryUpdatedAt,
  queryVariables,
  sectionData,
  sectionTitle = getTitleForQuery(query),
  sectionTitleDetail,
  showEventDateTime = false,
  showButton,
  showLink,
  skipLastDivider = false
}: Props) => {
  const { colors } = useTheme();

  const renderSectionHeader = () => {
    if (!sectionTitle) return null;

    return <SectionHeader onPress={navigate} title={sectionTitle} />;
  };

  if (loading) {
    return (
      <View>
        {renderSectionHeader()}

        <LoadingContainer>
          <ActivityIndicator color={colors.refreshControl} />
        </LoadingContainer>
      </View>
    );
  }

  const isPointsOfInterestAndTours = query === QUERY_TYPES.POINTS_OF_INTEREST_AND_TOURS;
  const queryOptions = {
    bookmarkSuffix,
    withDate:
      (query === QUERY_TYPES.EVENT_RECORDS &&
        (showEventDateTime || !queryVariables?.onlyUniqEvents)) ||
      query === QUERY_TYPES.VOLUNTEER.CALENDAR_ALL ||
      query === QUERY_TYPES.VOLUNTEER.CALENDAR_ALL_MY ||
      query === QUERY_TYPES.VOLUNTEER.CONVERSATIONS,
    dateTimeFormat,
    withTime:
      query === QUERY_TYPES.EVENT_RECORDS && (showEventDateTime || !queryVariables?.onlyUniqEvents),
    skipLastDivider: true,
    queryKey: query === QUERY_TYPES.VOUCHERS ? QUERY_TYPES.GENERIC_ITEMS : query
  };

  let listData =
    isPointsOfInterestAndTours && queryUpdatedAt
      ? pointsOfInterestAndToursListCache.get(queryUpdatedAt)
      : undefined;

  if (!listData) {
    listData = parseListItemsFromQuery(query, sectionData, sectionTitleDetail, queryOptions);

    if (isPointsOfInterestAndTours && queryUpdatedAt && listData?.length) {
      // Cache the already shuffled output so the same query result keeps the same order.
      listData = cachePointsOfInterestAndToursListData(queryUpdatedAt, listData);
    }
  }

  if (additionalData?.length) {
    listData = _sortBy(
      [...(listData || []), ...additionalData],
      (item) => item.listDate,
      (item) => item.startTime || ''
    );
  }

  if (listData?.length) {
    const visibleData = (isRandom ? _shuffle(listData) : listData).slice(0, limit);
    const renderedData = skipLastDivider ? removeLastDivider(visibleData) : visibleData;

    return (
      <View>
        {renderSectionHeader()}

        <ListComponent
          data={renderedData}
          horizontal={horizontal}
          navigation={navigation}
          listType={listType}
          query={query}
          isIndexStartingAt1={isIndexStartingAt1}
        />

        {!!linkTitle && !!navigateLink && showLink && (
          <Wrapper>
            <Touchable accessibilityLabel={linkTitle} onPress={navigateLink}>
              <BoldText center primary underline>
                {linkTitle}
              </BoldText>
            </Touchable>
          </Wrapper>
        )}

        {!!buttonTitle && !!navigateButton && showButton && (
          <Wrapper>
            <Button title={buttonTitle} onPress={navigateButton} />
          </Wrapper>
        )}
      </View>
    );
  }

  if (!placeholder) {
    return null;
  }

  return (
    <View>
      {renderSectionHeader()}

      {placeholder}
    </View>
  );
};
/* eslint-enable complexity */
