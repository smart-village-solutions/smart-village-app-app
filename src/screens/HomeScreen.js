import { useFocusEffect } from 'expo-router/react-navigation';
import PropTypes from 'prop-types';
import React, { useCallback, useContext, useEffect, useState } from 'react';
import { DeviceEventEmitter, FlatList, RefreshControl } from 'react-native';

import { ConfigurationsContext } from '../ConfigurationsProvider';
import { NetworkContext } from '../NetworkProvider';
import { SettingsContext } from '../SettingsProvider';
import {
  About,
  ConnectedImagesCarousel,
  Disturber,
  HomeButtons,
  HomeSection,
  HomeService,
  LiveTicker,
  NewsSectionPlaceholder,
  SafeAreaViewFlex,
  Widgets
} from '../components';
import { consts, texts } from '../config';
import { graphqlFetchPolicy } from '../helpers';
import { homeSectionKeyExtractor } from '../helpers/homeSectionKeyExtractor';
import {
  useMatomoTrackScreenView,
  usePermanentFilter,
  useRedeemLocalVouchers,
  useVersionCheck
} from '../hooks';
import {
  HOME_FORCE_REFRESH_POINTS_OF_INTEREST_AND_TOURS_EVENT,
  HOME_REFRESH_EVENT
} from '../hooks/HomeRefresh';
import { useVisibility } from '../hooks/useVisibility';
import { useTheme } from '../hooks/useTheme';
import { QUERY_TYPES } from '../queries';
import { ScreenName } from '../types';

const { MATOMO_TRACKING, ROOT_ROUTE_NAMES } = consts;

const DEFAULT_HOME_SCREEN_SECTIONS = {
  LIVE_TICKER: 'liveTicker',
  CAROUSEL: 'carousel',
  WIDGETS: 'widgets',
  DISTURBER: 'disturber',
  POINTS_OF_INTEREST_AND_TOURS: 'pointsOfInterestAndTours',
  EVENTS: 'events',
  HOME_SERVICE: 'homeService',
  HOME_BUTTONS: 'homeButtons',
  ABOUT: 'about'
};

const matchesHomeNavigation = (navigationTypes, isDrawer) => {
  // Service and About were drawer-only before per-section overrides.
  if (!Array.isArray(navigationTypes)) return isDrawer;
  if (!navigationTypes.length) return false;
  if (!navigationTypes.includes('drawer') && !navigationTypes.includes('tab')) return isDrawer;

  return navigationTypes.includes(isDrawer ? 'drawer' : 'tab');
};

const isWidgetConfig = (widget) =>
  typeof widget === 'string' || typeof widget?.widgetName === 'string';

/* eslint-disable complexity */
const renderItem = ({ item }) => {
  const {
    buttonTitle,
    categoriesNews,
    dateTimeFormat,
    fetchPolicy,
    isDrawer,
    limit,
    navigate,
    navigation,
    publicJsonFile,
    query,
    queryVariables,
    showData,
    showVolunteerEvents,
    skipLastDivider,
    title,
    type,
    widgetConfigs,
    widgetStyle
  } = item;

  // Static component types (LiveTicker, Carousel, Widgets, Disturber, HomeService, HomeButtons, About)
  if (type) {
    if (!item.show) return null;

    switch (type) {
      case DEFAULT_HOME_SCREEN_SECTIONS.LIVE_TICKER:
        return <LiveTicker publicJsonFile={publicJsonFile || 'homeLiveTicker'} />;
      case DEFAULT_HOME_SCREEN_SECTIONS.CAROUSEL:
        return (
          <ConnectedImagesCarousel
            navigation={navigation}
            publicJsonFile={publicJsonFile || 'homeCarousel'}
          />
        );
      case DEFAULT_HOME_SCREEN_SECTIONS.WIDGETS: {
        const widgets = Array.isArray(item.widgets)
          ? item.widgets.filter(isWidgetConfig)
          : widgetConfigs;

        return widgets?.length ? (
          <Widgets widgetConfigs={widgets} widgetStyle={widgetStyle} />
        ) : null;
      }
      case DEFAULT_HOME_SCREEN_SECTIONS.DISTURBER:
        return (
          <Disturber navigation={navigation} publicJsonFile={publicJsonFile || 'homeDisturber'} />
        );
      case DEFAULT_HOME_SCREEN_SECTIONS.HOME_SERVICE:
        if (!matchesHomeNavigation(item.navigationTypes, isDrawer)) return null;
        return (
          <HomeService
            publicJsonFile={publicJsonFile || 'homeService'}
            showGradient={item.showGradient !== false}
            title={typeof title === 'string' ? title : undefined}
          />
        );
      case DEFAULT_HOME_SCREEN_SECTIONS.HOME_BUTTONS:
        return <HomeButtons publicJsonFile={publicJsonFile || 'homeButtons'} />;
      case DEFAULT_HOME_SCREEN_SECTIONS.ABOUT:
        if (!matchesHomeNavigation(item.navigationTypes, isDrawer)) return null;
        return (
          <About
            navigation={navigation}
            publicJsonFile={publicJsonFile || 'homeAbout'}
            showVersionNumber={item.showVersionNumber !== false}
            title={typeof title === 'string' ? title : undefined}
            withHomeRefresh
          />
        );
      default:
        return null;
    }
  }

  const NAVIGATION = {
    CATEGORIES_INDEX: {
      name: ScreenName.Index,
      params: {
        query: QUERY_TYPES.CATEGORIES,
        queryVariables: {},
        rootRouteName: ROOT_ROUTE_NAMES.POINTS_OF_INTEREST_AND_TOURS,
        title
      }
    },
    EVENT_RECORDS_INDEX: {
      name: ScreenName.Index,
      params: {
        query: QUERY_TYPES.EVENT_RECORDS,
        queryVariables: { limit, order: 'listDate_ASC' },
        rootRouteName: ROOT_ROUTE_NAMES.EVENT_RECORDS,
        title
      }
    },
    NEWS_ITEMS_INDEX: ({
      categoryId,
      indexCategoryIds,
      rootRouteName = ROOT_ROUTE_NAMES.NEWS_ITEMS,
      title,
      titleDetail
    }) => {
      const indexQueryVariables = { limit };

      if (indexCategoryIds?.length) {
        indexQueryVariables.categoryIds = indexCategoryIds;
      } else {
        indexQueryVariables.categoryId = categoryId;
      }

      return {
        name: ScreenName.Index,
        params: {
          query: QUERY_TYPES.NEWS_ITEMS,
          queryVariables: indexQueryVariables,
          rootRouteName,
          title,
          titleDetail
        }
      };
    }
  };

  if (!showData) {
    return null;
  }

  if (categoriesNews?.length) {
    return categoriesNews.map(
      (
        {
          categoryButton,
          categoryId,
          categoryTitle: title,
          categoryTitleDetail: titleDetail,
          indexCategoryIds,
          rootRouteName
        },
        index
      ) => (
        <HomeSection
          key={`${categoryId}-${index}`}
          {...{
            buttonTitle: categoryButton,
            categoryId,
            dateTimeFormat,
            fetchPolicy,
            navigation,
            navigate: () =>
              navigation.navigate(
                NAVIGATION.NEWS_ITEMS_INDEX({
                  categoryId,
                  indexCategoryIds,
                  rootRouteName,
                  title,
                  titleDetail
                })
              ),
            placeholder: <NewsSectionPlaceholder navigation={navigation} title={title} />,
            query,
            queryVariables: { ...queryVariables, categoryId },
            showVolunteerEvents,
            skipLastDivider,
            title,
            titleDetail
          }}
        />
      )
    );
  }

  return (
    <HomeSection
      {...{
        buttonTitle,
        fetchPolicy,
        isIndexStartingAt1: false,
        navigate: () => navigation.navigate(NAVIGATION[navigate]),
        navigation,
        query,
        queryVariables,
        showVolunteerEvents,
        skipLastDivider,
        title
      }}
    />
  );
};

export const HomeScreen = ({ navigation, route }) => {
  const { colors } = useTheme();

  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const fetchPolicy = graphqlFetchPolicy({ isConnected, isMainserverUp });
  const { globalSettings } = useContext(SettingsContext);
  const {
    hdvt = {},
    homeScreenConfig = [],
    settings = {},
    sections = {},
    widgets: widgetConfigs = []
  } = globalSettings;
  const {
    showNews = true,
    showPointsOfInterestAndTours = true,
    showEvents = true,
    categoriesNews = [
      {
        categoryTitle: texts.homeCategoriesNews.categoryTitle,
        categoryTitleDetail: texts.homeCategoriesNews.categoryTitleDetail,
        categoryButton: texts.homeButtons.news
      }
    ],
    headlinePointsOfInterestAndTours = texts.homeTitles.pointsOfInterest,
    buttonPointsOfInterestAndTours = texts.homeButtons.pointsOfInterest,
    headlineEvents = texts.homeTitles.events,
    buttonEvents = texts.homeButtons.events,
    limitEvents = 15,
    limitNews = 15,
    limitPointsOfInterestAndTours = 15
  } = sections;
  const { listDateFormat } = settings?.news || {};
  const { events: showVolunteerEvents = false } = hdvt;
  const [refreshing, setRefreshing] = useState(false);
  const { excludeDataProviderIds, excludeMowasRegionalKeys } = usePermanentFilter();
  const { appDesignSystem = {} } = useContext(ConfigurationsContext);
  const { widgets: widgetStyle } = appDesignSystem;

  useVersionCheck();
  useRedeemLocalVouchers();

  useMatomoTrackScreenView(MATOMO_TRACKING.SCREEN_VIEW.HOME);

  const refresh = () => {
    setRefreshing(true);

    // this will trigger the onRefresh functions provided to the `useHomeRefresh` hook in other
    // components.
    DeviceEventEmitter.emit(HOME_REFRESH_EVENT);
    DeviceEventEmitter.emit(HOME_FORCE_REFRESH_POINTS_OF_INTEREST_AND_TOURS_EVENT);

    // we simulate state change of `refreshing` with setting it to `true` first and after
    // a timeout to `false` again, which will result in a re-rendering of the screen.
    setTimeout(() => {
      setRefreshing(false);
    }, 500);
  };

  useEffect(() => {
    setTimeout(() => {
      // this will trigger the onRefresh functions provided to the `useHomeRefresh` hook in other
      // components.
      DeviceEventEmitter.emit(HOME_REFRESH_EVENT);
    }, 500);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setTimeout(() => {
        // this will trigger the onRefresh functions provided to the `useHomeRefresh` hook in other
        // components.
        DeviceEventEmitter.emit(HOME_REFRESH_EVENT);
      }, 500);
    }, [])
  );

  const isDrawer = route.params?.isDrawer;

  const defaultData = [
    { type: DEFAULT_HOME_SCREEN_SECTIONS.LIVE_TICKER, show: true },
    { type: DEFAULT_HOME_SCREEN_SECTIONS.CAROUSEL, show: true, navigation },
    { type: DEFAULT_HOME_SCREEN_SECTIONS.WIDGETS, show: true, widgetConfigs, widgetStyle },
    { type: DEFAULT_HOME_SCREEN_SECTIONS.DISTURBER, show: true, navigation },
    {
      categoriesNews,
      dateTimeFormat: listDateFormat,
      fetchPolicy,
      limit: limitNews,
      navigation,
      query: QUERY_TYPES.NEWS_ITEMS,
      queryVariables: { limit: 3, excludeDataProviderIds, excludeMowasRegionalKeys },
      showData: showNews
    },
    {
      buttonTitle: buttonPointsOfInterestAndTours,
      fetchPolicy,
      limit: limitPointsOfInterestAndTours,
      navigate: 'CATEGORIES_INDEX',
      navigation,
      query: QUERY_TYPES.POINTS_OF_INTEREST_AND_TOURS,
      queryVariables: { limit: 10, orderPoi: 'RAND', orderTour: 'RAND', onlyWithImage: true },
      showData: showPointsOfInterestAndTours,
      title: headlinePointsOfInterestAndTours
    },
    {
      buttonTitle: buttonEvents,
      fetchPolicy,
      limit: limitEvents,
      navigate: 'EVENT_RECORDS_INDEX',
      navigation,
      query: QUERY_TYPES.EVENT_RECORDS,
      queryVariables: { limit: 3, order: 'listDate_ASC' },
      showData: showEvents,
      showVolunteerEvents,
      title: headlineEvents
    },
    { type: DEFAULT_HOME_SCREEN_SECTIONS.HOME_SERVICE, show: true, isDrawer },
    { type: DEFAULT_HOME_SCREEN_SECTIONS.HOME_BUTTONS, show: true },
    { type: DEFAULT_HOME_SCREEN_SECTIONS.ABOUT, show: true, isDrawer, navigation }
  ];

  const isVisible = useVisibility(homeScreenConfig);
  const hasHomeScreenConfig = Array.isArray(homeScreenConfig) && homeScreenConfig.length > 0;
  const configuredData = hasHomeScreenConfig
    ? homeScreenConfig
        .map((section) => {
          if (!section || !isVisible(section)) return null;

          // Handle static component type entries (liveTicker, carousel, widgets, etc.)
          if (section.type) {
            return {
              ...section,
              show: section.show !== false,
              isDrawer,
              navigation,
              widgetConfigs,
              widgetStyle
            };
          }

          switch (section.query) {
            case QUERY_TYPES.NEWS_ITEMS:
              return {
                categoriesNews: section.categoriesNews || categoriesNews,
                dateTimeFormat: listDateFormat,
                fetchPolicy,
                limit: section.limitNews ?? limitNews,
                navigation,
                query: section.query,
                queryVariables: {
                  limit: 3,
                  excludeDataProviderIds,
                  excludeMowasRegionalKeys,
                  ...section.queryVariables
                },
                showData: section.show !== false,
                skipLastDivider: section.skipLastDivider === true
              };
            case QUERY_TYPES.POINTS_OF_INTEREST_AND_TOURS:
              return {
                buttonTitle: section.buttonTitle || buttonPointsOfInterestAndTours,
                fetchPolicy,
                limit: section.limitPointsOfInterestAndTours ?? limitPointsOfInterestAndTours,
                navigate: 'CATEGORIES_INDEX',
                navigation,
                query: section.query,
                queryVariables: {
                  limit: 10,
                  orderPoi: 'RAND',
                  orderTour: 'RAND',
                  onlyWithImage: true,
                  ...section.queryVariables
                },
                showData: section.show !== false,
                skipLastDivider: section.skipLastDivider === true,
                title: section.title || headlinePointsOfInterestAndTours
              };
            case QUERY_TYPES.EVENT_RECORDS:
              return {
                buttonTitle: section.buttonTitle || buttonEvents,
                fetchPolicy,
                limit: section.limitEvents ?? limitEvents,
                navigate: 'EVENT_RECORDS_INDEX',
                navigation,
                query: section.query,
                queryVariables: {
                  limit: 3,
                  order: 'listDate_ASC',
                  ...section.queryVariables
                },
                showData: section.show !== false,
                showVolunteerEvents,
                skipLastDivider: section.skipLastDivider === true,
                title: section.title || headlineEvents
              };
            default:
              return null;
          }
        })
        .filter((item) => item !== null)
    : defaultData;

  return (
    <SafeAreaViewFlex>
      <FlatList
        data={configuredData}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            colors={[colors.refreshControl]}
            tintColor={colors.refreshControl}
          />
        }
        keyExtractor={homeSectionKeyExtractor}
        renderItem={renderItem}
      />
    </SafeAreaViewFlex>
  );
};
/* eslint-enable complexity */

HomeScreen.propTypes = {
  navigation: PropTypes.object.isRequired,
  route: PropTypes.object.isRequired
};
