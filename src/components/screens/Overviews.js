import { useFocusEffect } from 'expo-router/react-navigation';
import * as Location from 'expo-location';
import _camelCase from 'lodash/camelCase';
import _isEqual from 'lodash/isEqual';
import PropTypes from 'prop-types';
import React, {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useQuery } from 'react-apollo';
import {
  ActivityIndicator,
  DeviceEventEmitter,
  RefreshControl,
  StyleSheet,
  View
} from 'react-native';
import { Divider } from 'react-native-elements';

import { consts, Icon, normalize, texts } from '../../config';
import { ConfigurationsContext } from '../../ConfigurationsProvider';
import { getApolloAuthContext } from '../../graphqlAuth';
import {
  filterListItemsByRadius,
  filterTypesHelper,
  geoLocationFilteredListItem,
  getParticipationProjectStatusCounts,
  getParticipationProjectRadiusFilter,
  graphqlFetchPolicy,
  isOpen,
  isParticipationProjectMapEligible,
  isParticipationProjectStatus,
  openLink,
  parseListItemsFromQuery,
  PARTICIPATION_PROJECT_DEFAULT_STATUSES,
  PARTICIPATION_PROJECT_FILTER_CHANGED_EVENT,
  PARTICIPATION_PROJECT_STATUS_FILTER,
  PARTICIPATION_PROJECT_STATUS_POSITION_PARAM,
  sortPOIsByDistanceFromPosition
} from '../../helpers';
import { visibleContent } from '../../helpers/contentVisibility';
import { useContentPagination } from '../../hooks/contentPagination';
import { compareParticipationProjects } from '../../helpers/participationProjectSortHelper';
import { DETAIL_REFRESH_EVENT } from '../../hooks/DetailRefresh';
import { updateResourceFiltersStateHelper } from '../../helpers/updateResourceFiltersStateHelper';
import {
  useLastKnownPosition,
  useLocationSettings,
  useOpenWebScreen,
  usePermanentFilter,
  usePosition,
  useStaticContent,
  useSystemPermission
} from '../../hooks';
import { useTheme } from '../../hooks/useTheme';
import { NetworkContext } from '../../NetworkProvider';
import { PermanentFilterContext } from '../../PermanentFilterProvider';
import { getFetchMoreQuery, getQuery, QUERY_TYPES } from '../../queries';
import { SettingsContext } from '../../SettingsProvider';
import { GenericType, ScreenName } from '../../types';
import { Button } from '../Button';
import { CategoryList } from '../CategoryList';
import { EmptyMessage } from '../EmptyMessage';
import { Filter } from '../filter';
import { HeaderLeft } from '../HeaderLeft';
import { HtmlView } from '../HtmlView';
import { IndexFilterWrapperAndList } from '../IndexFilterWrapperAndList';
import { IndexMapSwitch } from '../IndexMapSwitch';
import { ListComponent } from '../ListComponent';
import { LoadingContainer } from '../LoadingContainer';
import { LocationOverview } from '../map/LocationOverview';
import { SafeAreaViewFlex } from '../SafeAreaViewFlex';
import { RegularText } from '../Text';
import { WrapperVertical } from '../Wrapper';

const FILTER_TYPES = {
  LIST: 'list',
  MAP: 'map'
};

const QUERIES_WITH_VISIBILITY_FILTER = new Set([
  QUERY_TYPES.EVENT_RECORDS,
  QUERY_TYPES.NEWS_ITEMS,
  QUERY_TYPES.POINTS_OF_INTEREST
]);

const { SWITCH_BETWEEN_LIST_AND_MAP } = consts;

const isMapSelected = (query, topFilter) =>
  query === QUERY_TYPES.POINTS_OF_INTEREST &&
  topFilter.find((entry) => entry.selected).id === FILTER_TYPES.MAP;

const hasNestedPointsOfInterestCategories = (categories = []) =>
  categories.some((category) => {
    if ((category?.pointsOfInterestTreeCount || 0) > 0) {
      return true;
    }

    return hasNestedPointsOfInterestCategories(category?.params?.categories || []);
  });

const collectNestedPointsOfInterestCategoryIds = (categories = []) => {
  const ids = [];

  categories.forEach((category) => {
    if ((category?.pointsOfInterestTreeCount || 0) > 0 && category?.id) {
      ids.push(String(category.id));
    }

    ids.push(...collectNestedPointsOfInterestCategoryIds(category?.params?.categories || []));
  });

  return [...new Set(ids)];
};

const keyForSelectedValueByQuery = (query) => {
  const QUERIES = {
    [QUERY_TYPES.NEWS_ITEMS]: 'dataProvider'
  };

  return QUERIES[query];
};

const getAdditionalQueryVariables = (
  query,
  selectedValue,
  excludeDataProviderIds,
  excludeMowasRegionalKeys
) => {
  const keyForSelectedValue = keyForSelectedValueByQuery(query);
  const additionalQueryVariables = {};

  if (selectedValue) {
    additionalQueryVariables[keyForSelectedValue] = selectedValue;
  }

  if (excludeDataProviderIds?.length) {
    additionalQueryVariables.excludeDataProviderIds = excludeDataProviderIds;
  }

  if (excludeMowasRegionalKeys?.length) {
    additionalQueryVariables.excludeMowasRegionalKeys = excludeMowasRegionalKeys;
  }

  return additionalQueryVariables;
};

const getSelectedParticipationProjectStatuses = (selectedStatuses) => {
  if (Array.isArray(selectedStatuses)) return selectedStatuses;

  return selectedStatuses ? [selectedStatuses] : [...PARTICIPATION_PROJECT_DEFAULT_STATUSES];
};

const getParticipationProjectStatusFilter = (statusCounts, selectedStatuses) => {
  if (
    !statusCounts.length ||
    (statusCounts.length === 1 &&
      PARTICIPATION_PROJECT_DEFAULT_STATUSES.includes(statusCounts[0].status))
  ) {
    return;
  }

  return {
    data: statusCounts.map(({ count, label, status }, index) => {
      const statusLabel = texts.participationProject.statuses?.[status] || label;

      return {
        filterValue: status,
        id: index + 1,
        index,
        selected: selectedStatuses.includes(status),
        value: `${statusLabel} (${count})`
      };
    }),
    inlineDropdown: true,
    isMultiselect: true,
    label: texts.participationProject.status,
    name: PARTICIPATION_PROJECT_STATUS_FILTER,
    placeholder: texts.participationProject.statusFilter,
    requireSelection: true,
    type: consts.FILTER_TYPES.DROPDOWN
  };
};

const ParticipationProjectIndexMapButton = ({ navigationType, onPress }) => {
  const { colors } = useTheme();

  return (
    <View style={[styles.floatingButtonContainer, stylesWithProps({ navigationType }).position]}>
      <Button
        icon={<Icon.Map color={colors.surface} />}
        iconPosition="left"
        onPress={onPress}
        title={texts.locationOverview.map}
        notFullWidth
      />
    </View>
  );
};

ParticipationProjectIndexMapButton.propTypes = {
  navigationType: PropTypes.string,
  onPress: PropTypes.func.isRequired
};

/* eslint-disable complexity */
export const Overviews = ({ navigation, route }) => {
  const { colors } = useTheme();
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const { resourceFilters } = useContext(ConfigurationsContext);
  const { resourceFiltersState = {}, resourceFiltersDispatch } = useContext(PermanentFilterContext);
  const { globalSettings } = useContext(SettingsContext);
  const { filter = {}, navigation: navigationType, sections = {}, settings = {} } = globalSettings;
  const { news: showNewsFilter = false } = filter;
  const {
    switchBetweenListAndMap = SWITCH_BETWEEN_LIST_AND_MAP.TOP_FILTER,
    locationService = {},
    news = {}
  } = settings;
  const {
    categoryListIntroText = texts.categoryList.intro,
    categoryListFooter,
    categoryTitles,
    poiListIntro
  } = sections;
  const query = route.params?.query ?? '';
  const dateTimeFormat = news?.listDateFormat;
  const { initialFilter = FILTER_TYPES.LIST } = route.params?.queryVariables ?? {};
  const INITIAL_FILTER = [
    {
      id: FILTER_TYPES.LIST,
      title: texts.locationOverview.list,
      selected: initialFilter == FILTER_TYPES.LIST
    },
    {
      id: FILTER_TYPES.MAP,
      title: texts.locationOverview.map,
      selected: initialFilter == FILTER_TYPES.MAP
    }
  ];
  const [filterType, setFilterType] = useState(INITIAL_FILTER);
  const initialQueryVariables = route?.params?.queryVariables || {};
  const isParticipationProjectOverview =
    query === QUERY_TYPES.GENERIC_ITEMS &&
    initialQueryVariables.genericType === GenericType.ParticipationProject;
  const initialParticipationStatus = initialQueryVariables[PARTICIPATION_PROJECT_STATUS_FILTER];
  const initialParticipationStatuses = useMemo(
    () =>
      initialParticipationStatus
        ? Array.isArray(initialParticipationStatus)
          ? initialParticipationStatus
          : [initialParticipationStatus]
        : PARTICIPATION_PROJECT_DEFAULT_STATUSES,
    [initialParticipationStatus]
  );
  const participationInitialQueryVariables = isParticipationProjectOverview
    ? {
        ...initialQueryVariables,
        [PARTICIPATION_PROJECT_STATUS_FILTER]: initialParticipationStatuses
      }
    : initialQueryVariables;
  const resourceFiltersQuery =
    query === QUERY_TYPES.GENERIC_ITEMS ? initialQueryVariables.genericType : query;
  const filterQuery =
    query === QUERY_TYPES.GENERIC_ITEMS
      ? initialQueryVariables.genericType
      : query === QUERY_TYPES.POINTS_OF_INTEREST
      ? initialQueryVariables.category
      : query === QUERY_TYPES.NEWS_ITEMS
      ? _camelCase(route.params?.title)
      : query;
  const skipResourceFilters = route.params?.skipResourceFilters ?? false;
  const hideInvisible = route.params?.hideInvisible ?? false;
  const [queryVariables, setQueryVariables] = useState(() => ({
    ...participationInitialQueryVariables,
    ...(skipResourceFilters ? {} : resourceFiltersState[filterQuery]),
    ...(isParticipationProjectOverview && {
      [PARTICIPATION_PROJECT_STATUS_FILTER]:
        participationInitialQueryVariables[PARTICIPATION_PROJECT_STATUS_FILTER]
    })
  }));

  useEffect(() => {
    if (!isParticipationProjectOverview) return;

    const subscription = DeviceEventEmitter.addListener(
      PARTICIPATION_PROJECT_FILTER_CHANGED_EVENT,
      ({ queryVariables: updatedQueryVariables, sourceRouteKey }) => {
        if (sourceRouteKey !== route.key) return;

        setQueryVariables(updatedQueryVariables);
      }
    );

    return () => subscription.remove();
  }, [isParticipationProjectOverview, route.key]);
  const [refreshing, setRefreshing] = useState(false);
  const showMap = isMapSelected(query, filterType);
  const { excludeDataProviderIds, excludeMowasRegionalKeys } = usePermanentFilter();
  const { locationSettings } = useLocationSettings();
  const { locationService: locationServiceEnabled } = locationSettings;
  const systemPermission = useSystemPermission();
  const sortByDistance =
    query === QUERY_TYPES.POINTS_OF_INTEREST &&
    locationServiceEnabled &&
    (locationService.sortByDistance ?? true);
  const radiusSearchByDistance = !!queryVariables?.radiusSearch?.distance;
  const skipPosition =
    systemPermission?.status !== Location.PermissionStatus.GRANTED ||
    (!sortByDistance && !radiusSearchByDistance);
  const { loading: loadingPosition, position } = usePosition(skipPosition);
  const { position: lastKnownPosition } = useLastKnownPosition(skipPosition);
  const currentPosition = position || lastKnownPosition;
  const title = route.params?.title ?? '';
  const titleDetail = route.params?.titleDetail ?? '';
  const authMode = route.params?.authMode;
  const bookmarkable = route.params?.bookmarkable;
  // HINT: defined on a nested category list screen.
  const categories = visibleContent({ categories: route.params?.categories }).categories;
  const subQuery = useMemo(() => route.params?.subQuery ?? {}, [route.params?.subQuery]);
  const openWebScreen = useOpenWebScreen(title, categoryListFooter?.url);
  const fetchPolicy = graphqlFetchPolicy({ isConnected, isMainserverUp });
  const htmlContentName =
    query === QUERY_TYPES.POINTS_OF_INTEREST && poiListIntro?.[queryVariables.category];
  const { data: htmlContent } = useStaticContent({
    name: htmlContentName,
    type: 'html',
    refreshTimeKey: `${query}-${queryVariables.category}`,
    skip: !htmlContentName
  });
  const [isLocationAlertShow, setIsLocationAlertShow] = useState(false);
  const networkQueryVariables = useMemo(() => {
    if (query === QUERY_TYPES.CATEGORIES) {
      return { ...queryVariables, includeCatalogueAvailability: true };
    }
    if (!isParticipationProjectOverview) return queryVariables;

    const participationQueryVariables = { ...queryVariables };
    delete participationQueryVariables[PARTICIPATION_PROJECT_STATUS_FILTER];
    delete participationQueryVariables[PARTICIPATION_PROJECT_STATUS_POSITION_PARAM];
    delete participationQueryVariables.participationOrder;
    delete participationQueryVariables.subtitleNumberOfLines;
    delete participationQueryVariables.titleNumberOfLines;

    return participationQueryVariables;
  }, [isParticipationProjectOverview, query, queryVariables]);
  // Distance sorting and opening-hours filtering need the full result set.
  const pageSize =
    isParticipationProjectOverview || sortByDistance || queryVariables.onlyCurrentlyOpen
      ? undefined
      : route.params?.queryVariables?.limit;

  const requestVariables = useMemo(
    () => ({
      ...networkQueryVariables,
      limit: pageSize
    }),
    [networkQueryVariables, pageSize]
  );
  const { data, loading, fetchMore, refetch } = useQuery(getQuery(query, { showNewsFilter }), {
    ...(authMode ? getApolloAuthContext(authMode) : {}),
    fetchPolicy,
    variables: requestVariables
  });

  const participationProjects = useMemo(
    () =>
      isParticipationProjectOverview
        ? visibleContent(data?.[QUERY_TYPES.GENERIC_ITEMS] || [])
        : undefined,
    [data, isParticipationProjectOverview]
  );
  const participationProjectStatusCounts = useMemo(
    () => (participationProjects ? getParticipationProjectStatusCounts(participationProjects) : []),
    [participationProjects]
  );
  const selectedParticipationProjectStatuses = useMemo(
    () =>
      getSelectedParticipationProjectStatuses(queryVariables[PARTICIPATION_PROJECT_STATUS_FILTER]),
    [queryVariables]
  );

  const parseVisibleListItems = useCallback(
    (response) => {
      const shouldHideInvisible =
        hideInvisible &&
        QUERIES_WITH_VISIBILITY_FILTER.has(query) &&
        Array.isArray(response?.[query]);
      const parsedData = shouldHideInvisible
        ? {
            ...response,
            [query]: response[query].filter((item) => item?.visible !== false)
          }
        : response;
      let parsedListItems = parseListItemsFromQuery(query, parsedData, titleDetail, {
        bookmarkable,
        dateTimeFormat,
        includeCatalogueAvailability: query === QUERY_TYPES.CATEGORIES,
        queryVariables,
        subQuery,
        withDate: false
      });

      if (queryVariables.onlyCurrentlyOpen) {
        parsedListItems = parsedListItems?.filter(
          (entry) => isOpen(entry.params?.details?.openingHours)?.open
        );
      }

      if (queryVariables?.genericType === GenericType.Voucher) {
        parsedListItems = parsedListItems?.filter(
          (entry) => !!entry.params?.details?.vouchers?.length
        );
      }

      if (isParticipationProjectOverview) {
        parsedListItems = parsedListItems?.filter((entry) =>
          selectedParticipationProjectStatuses.some((status) =>
            isParticipationProjectStatus(entry.params?.details, status)
          )
        );
      }

      return parsedListItems;
    },
    [
      bookmarkable,
      dateTimeFormat,
      hideInvisible,
      isParticipationProjectOverview,
      query,
      queryVariables,
      selectedParticipationProjectStatuses,
      subQuery,
      titleDetail
    ]
  );
  const getVisibleItems = useCallback(
    (rows) => {
      const items = parseVisibleListItems({ [query]: rows });
      if (!radiusSearchByDistance || !currentPosition || !items?.length) return items;

      return filterListItemsByRadius({
        currentPosition,
        listItem: items,
        locationSettings,
        queryVariables
      });
    },
    [
      currentPosition,
      locationSettings,
      parseVisibleListItems,
      query,
      queryVariables,
      radiusSearchByDistance
    ]
  );
  const { fetchMoreData, refetchVisible } = useContentPagination({
    data,
    fetchMore,
    getVisibleItems,
    isConnected,
    loading,
    pageSize,
    query,
    queryDocument: getFetchMoreQuery(query),
    refetch,
    variables: networkQueryVariables
  });

  const listItems = useMemo(() => {
    let parsedListItems = parseVisibleListItems(data);

    if (sortByDistance && currentPosition && parsedListItems?.length) {
      parsedListItems = sortPOIsByDistanceFromPosition(parsedListItems, currentPosition.coords);
    }

    if (radiusSearchByDistance && currentPosition && parsedListItems?.length) {
      parsedListItems = geoLocationFilteredListItem({
        currentPosition,
        isLocationAlertShow,
        listItem: parsedListItems,
        locationSettings,
        navigation,
        queryVariables,
        setIsLocationAlertShow
      });
    }
    if (
      queryVariables?.genericType === GenericType.ParticipationProject &&
      !!queryVariables.participationOrder
    ) {
      parsedListItems = [...parsedListItems].sort((leftEntry, rightEntry) =>
        compareParticipationProjects(
          leftEntry.params?.details,
          rightEntry.params?.details,
          queryVariables.participationOrder
        )
      );
    }

    return parsedListItems;
  }, [
    currentPosition,
    data,
    isLocationAlertShow,
    locationSettings,
    navigation,
    parseVisibleListItems,
    queryVariables,
    radiusSearchByDistance,
    setIsLocationAlertShow,
    sortByDistance
  ]);

  const hasParticipationProjectMapItems = !!participationProjects?.some(
    (item) =>
      isParticipationProjectMapEligible(item) &&
      selectedParticipationProjectStatuses.some((status) =>
        isParticipationProjectStatus(item, status)
      )
  );

  const hasLoadedMore = useRef(false);
  const loadedCount = useRef(0);
  const lastViewedRange = useRef();
  const detailRevision = useRef(0);
  const reconciledDetailRevision = useRef(0);

  const refresh = useCallback(() => {
    lastViewedRange.current = undefined;
    setRefreshing(true);
    if (isConnected) {
      refetchVisible(requestVariables).catch(() => {});
    }
    setRefreshing(false);
  }, [isConnected, refetchVisible, requestVariables, setRefreshing]);

  useEffect(() => {
    // Successful content saves and explicit detail refreshes already emit this event.
    const subscription = DeviceEventEmitter.addListener(DETAIL_REFRESH_EVENT, () => {
      detailRevision.current += 1;
    });
    return () => subscription.remove();
  }, []);
  useLayoutEffect(() => {
    loadedCount.current = data?.[query]?.length ?? 0;
    hasLoadedMore.current = pageSize > 0 && loadedCount.current > pageSize;
  }, [data, pageSize, query]);

  useFocusEffect(
    useCallback(() => {
      const rememberViewedRange = () => {
        const previous = lastViewedRange.current;
        const keepPendingRange =
          detailRevision.current > reconciledDetailRevision.current &&
          previous?.query === query &&
          _isEqual(previous?.variables, networkQueryVariables);
        lastViewedRange.current = {
          query,
          variables: networkQueryVariables,
          count: keepPendingRange
            ? Math.max(previous.count, loadedCount.current)
            : loadedCount.current
        };
      };
      const hasDetailChanges = detailRevision.current > reconciledDetailRevision.current;
      // Unchanged detail visits retain their pages; successful edits must reconcile membership.
      const shouldRefetch = isConnected && query && (!hasLoadedMore.current || hasDetailChanges);
      if (shouldRefetch) {
        const viewedCount =
          lastViewedRange.current?.query === query &&
          _isEqual(lastViewedRange.current?.variables, networkQueryVariables)
            ? lastViewedRange.current.count
            : 0;
        const revision = detailRevision.current;
        const variables = {
          ...networkQueryVariables,
          limit:
            hasDetailChanges && pageSize
              ? Math.max(pageSize, loadedCount.current, viewedCount)
              : pageSize
        };
        void refetchVisible(variables)
          .then(() => {
            reconciledDetailRevision.current = Math.max(reconciledDetailRevision.current, revision);
          })
          .catch(() => {
            // Keep the invalidation pending so a later focus/reconnect can retry it.
          });
      }

      return rememberViewedRange;
    }, [isConnected, query, refetchVisible, networkQueryVariables, pageSize])
  );

  const filterTypes = useMemo(() => {
    const configuredFilterTypes = filterTypesHelper({
      categories,
      category: initialQueryVariables?.category,
      data,
      excludeDataProviderIds,
      query: resourceFiltersQuery,
      queryVariables,
      resourceFilters
    });

    if (!isParticipationProjectOverview) return configuredFilterTypes;

    const participationStatusFilter = getParticipationProjectStatusFilter(
      participationProjectStatusCounts,
      selectedParticipationProjectStatuses
    );
    const participationRadiusFilter = getParticipationProjectRadiusFilter();
    const participationFilterTypes = configuredFilterTypes.some(
      ({ name }) => name === participationRadiusFilter.name
    )
      ? configuredFilterTypes
      : [...configuredFilterTypes, participationRadiusFilter];

    return participationStatusFilter
      ? [participationStatusFilter, ...participationFilterTypes]
      : participationFilterTypes;
  }, [
    data,
    categories,
    excludeDataProviderIds,
    initialQueryVariables.category,
    queryVariables,
    isParticipationProjectOverview,
    participationProjectStatusCounts,
    resourceFilters,
    resourceFiltersQuery,
    selectedParticipationProjectStatuses
  ]);

  useEffect(() => {
    updateResourceFiltersStateHelper({
      query: filterQuery,
      queryVariables,
      resourceFiltersDispatch,
      resourceFiltersState
    });
  }, [query, queryVariables]);

  useEffect(() => {
    // we want to ensure when changing from one index screen to another of the same resource, that
    // the query variables are taken freshly. otherwise the mounted screen can have query variables
    // from the previous screen, what does not work. this can result in an unchanged screen because
    // the query is not returning anything.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQueryVariables({
      ...(route.params?.queryVariables ?? {}),
      ...(skipResourceFilters ? {} : resourceFiltersState?.[filterQuery]),
      ...getAdditionalQueryVariables(
        query,
        undefined,
        excludeDataProviderIds,
        excludeMowasRegionalKeys
      ),
      ...(isParticipationProjectOverview && {
        [PARTICIPATION_PROJECT_STATUS_FILTER]: initialParticipationStatuses
      })
    });
  }, [
    excludeDataProviderIds,
    excludeMowasRegionalKeys,
    filterQuery,
    initialParticipationStatuses,
    isParticipationProjectOverview,
    resourceFiltersState,
    query,
    route.params?.queryVariables,
    skipResourceFilters
  ]);

  useLayoutEffect(() => {
    if (
      query === QUERY_TYPES.POINTS_OF_INTEREST &&
      showMap &&
      initialFilter === FILTER_TYPES.LIST &&
      switchBetweenListAndMap == SWITCH_BETWEEN_LIST_AND_MAP.BOTTOM_FLOATING_BUTTON
    ) {
      navigation.setOptions({
        headerLeft: () => (
          <HeaderLeft
            onPress={() => setFilterType(INITIAL_FILTER)}
            backImage={({ tintColor }) => (
              <Icon.Close
                color={tintColor}
                size={normalize(22)}
                style={{ paddingHorizontal: normalize(14) }}
              />
            )}
          />
        )
      });
    } else if (query === QUERY_TYPES.POINTS_OF_INTEREST && !showMap) {
      navigation.setOptions({
        headerLeft: () => <HeaderLeft onPress={() => navigation.goBack()} />
      });
    }
  }, [query, showMap]);

  const hasNestedPoiCategories = useMemo(
    () => hasNestedPointsOfInterestCategories(categories),
    [categories]
  );

  const locationOverviewQueryVariables = useMemo(() => {
    if (
      query !== QUERY_TYPES.POINTS_OF_INTEREST ||
      !hasNestedPoiCategories ||
      (queryVariables?.categoryIds?.length || 0) > 0
    ) {
      return queryVariables;
    }

    const categoryIds = collectNestedPointsOfInterestCategoryIds(categories);

    if (!categoryIds.length) {
      return queryVariables;
    }

    return {
      ...queryVariables,
      category: undefined,
      categoryId: undefined,
      categoryIds
    };
  }, [categories, hasNestedPoiCategories, query, queryVariables]);

  if (!query) return null;

  const initialNewsItemsFetch =
    query === QUERY_TYPES.NEWS_ITEMS &&
    !Object.prototype.hasOwnProperty.call(queryVariables, 'dataProvider') &&
    !Object.prototype.hasOwnProperty.call(queryVariables, 'refetch');

  const isShowMapSwitchButton = query === QUERY_TYPES.POINTS_OF_INTEREST;
  const canShowFloatingMapSwitch =
    isShowMapSwitchButton && (!!listItems?.length || hasNestedPoiCategories);

  if ((loading && (!data || initialNewsItemsFetch)) || loadingPosition) {
    return (
      <LoadingContainer>
        <ActivityIndicator color={colors.refreshControl} />
      </LoadingContainer>
    );
  }

  const hasMultipleMapCategories = (locationOverviewQueryVariables?.categoryIds?.length || 0) > 1;
  const hideModalFilter = isShowMapSwitchButton && showMap && hasMultipleMapCategories;

  return (
    <SafeAreaViewFlex>
      {!hideModalFilter && (
        <Filter
          countInitialFilter={
            isParticipationProjectOverview ? PARTICIPATION_PROJECT_STATUS_FILTER : undefined
          }
          filterTypes={filterTypes}
          initialQueryVariables={participationInitialQueryVariables}
          isOverlay
          queryVariables={queryVariables}
          setQueryVariables={setQueryVariables}
        />
      )}

      {isShowMapSwitchButton &&
        switchBetweenListAndMap == SWITCH_BETWEEN_LIST_AND_MAP.TOP_FILTER && (
          <>
            <IndexFilterWrapperAndList filter={filterType} setFilter={setFilterType} />
            <Divider />
          </>
        )}
      {isShowMapSwitchButton && showMap ? (
        <LocationOverview
          currentPosition={currentPosition}
          navigation={navigation}
          position={position}
          queryVariables={locationOverviewQueryVariables}
          route={route}
        />
      ) : (
        <>
          <ListComponent
            ListHeaderComponent={
              <>
                {!!categories?.length && (
                  <CategoryList
                    navigation={navigation}
                    categoryTitles={categoryTitles}
                    data={categories}
                    horizontal={false}
                    hasSectionHeader={false}
                  />
                )}
                {query === QUERY_TYPES.CATEGORIES && !!categoryListIntroText && (
                  <WrapperVertical>
                    <RegularText>{categoryListIntroText}</RegularText>
                  </WrapperVertical>
                )}
                {!!htmlContent && (
                  <WrapperVertical>
                    <HtmlView html={htmlContent} />
                  </WrapperVertical>
                )}
              </>
            }
            ListEmptyComponent={
              loading ? (
                <LoadingContainer>
                  <ActivityIndicator color={colors.refreshControl} />
                </LoadingContainer>
              ) : (
                <EmptyMessage
                  title={!categories?.length ? texts.empty.list : ''}
                  showIcon={!categories?.length}
                />
              )
            }
            ListFooterComponent={
              <>
                {query === QUERY_TYPES.CATEGORIES && !!categoryListFooter && (
                  <>
                    {!!categoryListFooter.footerText && (
                      <WrapperVertical>
                        <RegularText small>{categoryListFooter.footerText}</RegularText>
                      </WrapperVertical>
                    )}
                    {!!categoryListFooter.url && !!categoryListFooter.buttonTitle && (
                      <WrapperVertical>
                        <Button
                          onPress={() => openLink(categoryListFooter.url, openWebScreen)}
                          title={categoryListFooter.buttonTitle}
                        />
                      </WrapperVertical>
                    )}
                  </>
                )}
              </>
            }
            navigation={navigation}
            data={loading ? [] : listItems}
            horizontal={false}
            noOvertitle={query === QUERY_TYPES.POINTS_OF_INTEREST}
            sectionByDate
            query={query}
            queryVariables={queryVariables}
            fetchMoreData={isParticipationProjectOverview ? undefined : fetchMoreData}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                colors={[colors.refreshControl]}
                tintColor={colors.refreshControl}
              />
            }
            showBackToTop
          />
        </>
      )}
      {!loading &&
        canShowFloatingMapSwitch &&
        switchBetweenListAndMap == SWITCH_BETWEEN_LIST_AND_MAP.BOTTOM_FLOATING_BUTTON &&
        filterType.find((entry) => entry.title == texts.locationOverview.list)?.selected && (
          <IndexMapSwitch filter={filterType} setFilter={setFilterType} />
        )}
      {!loading && hasParticipationProjectMapItems && (
        <ParticipationProjectIndexMapButton
          navigationType={navigationType}
          onPress={() =>
            navigation.navigate(ScreenName.ParticipationProjectMap, {
              filterTypes,
              initialQueryVariables: participationInitialQueryVariables,
              queryVariables,
              rootRouteName: route.params?.rootRouteName,
              sourceRouteKey: route.key,
              subtitleNumberOfLines: queryVariables?.subtitleNumberOfLines,
              title,
              titleNumberOfLines: queryVariables?.titleNumberOfLines
            })
          }
        />
      )}
    </SafeAreaViewFlex>
  );
};
/* eslint-enable complexity */

const styles = StyleSheet.create({
  floatingButtonContainer: {
    alignSelf: 'center',
    position: 'absolute'
  }
});

/* eslint-disable react-native/no-unused-styles */
/* this works properly, we do not want that warning */
const stylesWithProps = ({ navigationType }) =>
  StyleSheet.create({
    position: {
      bottom: navigationType === 'drawer' ? '5%' : 0
    }
  });
/* eslint-enable react-native/no-unused-styles */

Overviews.propTypes = {
  navigation: PropTypes.object.isRequired,
  route: PropTypes.object.isRequired
};
