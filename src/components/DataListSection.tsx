import { StackNavigationProp } from 'expo-router/js-stack';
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

// Different section queries can complete at the same time. Cache by response as well as version.
const pointsOfInterestAndToursListCache = new WeakMap<
  object,
  { updatedAt: number; listData: unknown[] }
>();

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
  showWhenEmpty?: boolean;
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
  showWhenEmpty = false,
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

  const cached =
    isPointsOfInterestAndTours && sectionData && queryUpdatedAt
      ? pointsOfInterestAndToursListCache.get(sectionData)
      : undefined;
  let listData = cached && cached.updatedAt === queryUpdatedAt ? cached.listData : undefined;

  if (!listData) {
    listData = parseListItemsFromQuery(query, sectionData, sectionTitleDetail, queryOptions);

    if (isPointsOfInterestAndTours && sectionData && queryUpdatedAt && listData?.length) {
      // Cache the already shuffled output so the same query result keeps the same order.
      pointsOfInterestAndToursListCache.set(sectionData, { updatedAt: queryUpdatedAt, listData });
    }
  }

  if (additionalData?.length) {
    listData = _sortBy(
      [...(listData || []), ...additionalData],
      (item) => item.listDate,
      (item) => item.startTime || ''
    );
  }

  if (listData?.length || showWhenEmpty) {
    const items = listData ?? [];
    const visibleData = (isRandom ? _shuffle(items) : items).slice(0, limit);
    const renderedData = skipLastDivider ? removeLastDivider(visibleData) : visibleData;

    return (
      <View>
        {renderSectionHeader()}

        {!!renderedData.length && (
          <ListComponent
            data={renderedData}
            horizontal={horizontal}
            navigation={navigation}
            listType={listType}
            query={query}
            isIndexStartingAt1={isIndexStartingAt1}
          />
        )}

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
