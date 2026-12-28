import { StackNavigationProp } from 'expo-router/js-stack';
import React, { useContext } from 'react';
import { useQuery } from 'react-query';

import { CACHE_SCOPES, millisecondsUntilCacheExpires } from '../helpers/cacheHelper';
import { eventDate } from '../helpers/dateTimeHelper';
import { subtitle } from '../helpers/textHelper';
import {
  useGenericItemEvents,
  useHomePointsOfInterestAndToursRefresh,
  useHomeRefresh,
  useVolunteerData
} from '../hooks';
import { getQuery, QUERY_TYPES } from '../queries';
import { GET_FILTERED_POINTS_OF_INTEREST_AND_TOURS } from '../queries/pointsOfInterestAndTours';
import { ReactQueryClient } from '../ReactQueryClient';
import { SettingsContext } from '../SettingsProvider';

import { DataListSection } from './DataListSection';

type Props = {
  buttonTitle: string;
  dateTimeFormat?: string;
  excludePoiCategoryIds?: (number | string)[];
  fetchPolicy:
    | 'cache-first'
    | 'network-only'
    | 'cache-only'
    | 'no-cache'
    | 'standby'
    | 'cache-and-network';
  isIndexStartingAt1: boolean;
  includePoiCategoryIds?: (number | string)[];
  navigate: () => void;
  navigation: StackNavigationProp<Record<string, object | undefined>>;
  placeholder?: React.ReactElement;
  query: string;
  queryVariables: { limit?: number; take?: number };
  showVolunteerEvents?: boolean;
  skipLastDivider?: boolean;
  title: string;
  titleDetail?: string;
};

/* eslint-disable complexity */
export const HomeSection = ({
  buttonTitle,
  dateTimeFormat,
  excludePoiCategoryIds,
  isIndexStartingAt1 = false,
  includePoiCategoryIds,
  navigate,
  navigation,
  placeholder,
  query,
  queryVariables: initialQueryVariables,
  showVolunteerEvents = false,
  skipLastDivider = false,
  title,
  titleDetail
}: Props) => {
  const isPointsOfInterestAndTours = query === QUERY_TYPES.POINTS_OF_INTEREST_AND_TOURS;
  const includeIds =
    Array.isArray(includePoiCategoryIds) && includePoiCategoryIds.length
      ? includePoiCategoryIds.map(String)
      : undefined;
  const excludeIds =
    Array.isArray(excludePoiCategoryIds) && excludePoiCategoryIds.length
      ? excludePoiCategoryIds.map(String)
      : undefined;
  const hasPoiCategoryFilters = isPointsOfInterestAndTours && (includeIds || excludeIds);
  const queryVariables = hasPoiCategoryFilters
    ? {
        ...initialQueryVariables,
        includePoiCategoryIds: includeIds,
        excludePoiCategoryIds: excludeIds
      }
    : initialQueryVariables;
  const { globalSettings } = useContext(SettingsContext);
  const genericItemEventSources =
    globalSettings?.settings?.eventCalendar?.genericItemEventSources || [];
  // `dataUpdatedAt` is provided by react-query and changes whenever a successful fetch updates data.
  const { data, dataUpdatedAt, isLoading, refetch } = useQuery(
    [query, queryVariables],
    async () => {
      const client = await ReactQueryClient();

      const request = hasPoiCategoryFilters
        ? GET_FILTERED_POINTS_OF_INTEREST_AND_TOURS
        : getQuery(query);

      return client.request(request, queryVariables);
    },
    isPointsOfInterestAndTours
      ? {
          cacheTime: millisecondsUntilCacheExpires(globalSettings, CACHE_SCOPES.HOME),
          // Keep one random selection stable across tab switches; manual refresh uses a separate event.
          staleTime: 60 * 60 * 1000,
          refetchOnWindowFocus: false,
          refetchOnReconnect: false
        }
      : undefined
  );

  const isCalendarWithVolunteerEvents = query === QUERY_TYPES.EVENT_RECORDS && showVolunteerEvents;

  const {
    data: dataVolunteerEvents,
    isLoading: isLoadingVolunteerEvents = false,
    refetch: refetchVolunteerEvents
  } = useVolunteerData({
    query: QUERY_TYPES.VOLUNTEER.CALENDAR_ALL,
    queryOptions: { enabled: isCalendarWithVolunteerEvents },
    isCalendar: isCalendarWithVolunteerEvents,
    isSectioned: false
  });
  const isEventCalendar = query === QUERY_TYPES.EVENT_RECORDS;
  const {
    data: genericItemEvents,
    isLoading: isLoadingGenericItemEvents,
    refetch: refetchGenericItemEvents
  } = useGenericItemEvents({
    enabled: isEventCalendar && genericItemEventSources.length > 0,
    sources: genericItemEventSources
  });

  useHomeRefresh(
    isPointsOfInterestAndTours
      ? undefined
      : () => {
          refetch();
          isCalendarWithVolunteerEvents && refetchVolunteerEvents();
          isEventCalendar && genericItemEventSources.length && refetchGenericItemEvents();
        }
  );

  useHomePointsOfInterestAndToursRefresh(
    isPointsOfInterestAndTours
      ? () => {
          // Pull-to-refresh must always fetch a new random result, even inside the cache window.
          refetch();
        }
      : undefined
  );

  const showEmptyPoiPreview = Boolean(hasPoiCategoryFilters && data != null);
  let showButton = !!data?.[query]?.length;

  if (isEventCalendar) {
    showButton = showButton || !!dataVolunteerEvents?.length || !!genericItemEvents.length;
  }

  if (isPointsOfInterestAndTours) {
    showButton =
      showEmptyPoiPreview ||
      !!data?.[QUERY_TYPES.POINTS_OF_INTEREST]?.length ||
      !!data?.[QUERY_TYPES.TOURS]?.length;
  }

  const loading = isLoading || isLoadingVolunteerEvents || isLoadingGenericItemEvents;
  const genericItemEventsWithDate = genericItemEvents.map((item) => ({
    ...item,
    overtitle: subtitle(eventDate(item.listDate), undefined, item.startTime)
  }));
  const additionalData = isEventCalendar
    ? [
        ...(isCalendarWithVolunteerEvents ? dataVolunteerEvents || [] : []),
        ...genericItemEventsWithDate
      ]
    : undefined;

  return (
    <DataListSection
      additionalData={additionalData}
      buttonTitle={buttonTitle}
      dateTimeFormat={dateTimeFormat}
      isIndexStartingAt1={isIndexStartingAt1}
      limit={queryVariables?.limit || queryVariables?.take}
      loading={loading}
      navigate={navigate}
      navigateButton={navigate}
      navigation={navigation}
      placeholder={placeholder}
      query={query}
      queryUpdatedAt={dataUpdatedAt}
      sectionData={data}
      sectionTitle={title}
      sectionTitleDetail={titleDetail}
      showButton={showButton}
      showWhenEmpty={showEmptyPoiPreview}
      skipLastDivider={skipLastDivider}
    />
  );
};
/* eslint-enable complexity */
