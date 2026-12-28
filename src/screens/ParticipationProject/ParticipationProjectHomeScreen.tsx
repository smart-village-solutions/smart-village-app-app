import { StackScreenProps } from 'expo-router/js-stack';
import React, { useCallback, useMemo, useState } from 'react';
import { DeviceEventEmitter, FlatList, RefreshControl, View } from 'react-native';
import { useQuery } from 'react-query';

import {
  Button,
  ConnectedImagesCarousel,
  EmptyMessage,
  HtmlView,
  LoadingSpinner,
  SafeAreaViewFlex,
  SectionHeader,
  TextListItem,
  WrapperVertical
} from '../../components';
import { consts, normalize, texts } from '../../config';
import { mainImageOfMediaContents } from '../../helpers/imageHelper';
import { matomoTrackingString } from '../../helpers/matomoHelper';
import {
  getParticipationProjectStatusColor,
  getParticipationProjectStatusLabel,
  getParticipationProjectPreviewDate,
  getParticipationProjectStatus,
  isParticipationProjectActive,
  normalizeParticipationProjectStatus,
  normalizeParticipationProjectStatusPosition,
  PARTICIPATION_PROJECT_DEFAULT_STATUSES,
  PARTICIPATION_PROJECT_STATUS,
  PARTICIPATION_PROJECT_STATUS_FILTER,
  PARTICIPATION_PROJECT_STATUS_POSITION,
  PARTICIPATION_PROJECT_STATUS_POSITION_PARAM,
  ParticipationProject,
  ParticipationProjectStatusPosition
} from '../../helpers/participationProjectHelper';
import { compareParticipationProjects } from '../../helpers/participationProjectSortHelper';
import { shareMessage } from '../../helpers/shareHelper';
import { subtitle as formatSubtitle } from '../../helpers/textHelper';
import { HOME_REFRESH_EVENT, useMatomoTrackScreenView, useStaticContent } from '../../hooks';
import { useTheme } from '../../hooks/useTheme';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { getQuery, QUERY_TYPES } from '../../queries';
import { ReactQueryClient } from '../../ReactQueryClient';
import { GenericItem, GenericType, ScreenName } from '../../types';

type ParticipationProjectHomeParamList = Record<string, object | undefined> & {
  [ScreenName.ParticipationProjectHome]: undefined;
};

type CategoryOrderEntry = string | number | { id: string | number; title?: string };

type ParticipationProjectHomeConfig = {
  allButtonTitle: string;
  carouselPublicJsonFile: string;
  categoryDefaultStatuses: Record<string, string[]>;
  categoryOrder: CategoryOrderEntry[];
  categoryTitle: string;
  fallbackCategoryTitle: string;
  featuredLimit: number;
  featuredOrder: string;
  featuredTitle: string;
  hiddenCategoryIds: Array<string | number>;
  indexLimit: number;
  indexOrder: string;
  introHtmlName: string;
  isCarouselImageFullWidth: boolean;
  showAllButton: boolean;
  showCarousel: boolean;
  showEmptyCategories: boolean;
  showFeatured: boolean;
  showIntro: boolean;
  statusPosition: ParticipationProjectStatusPosition;
  subtitleNumberOfLines: number;
  title: string;
  titleNumberOfLines: number;
};

type ParticipationProjectStaticConfig = Partial<ParticipationProjectHomeConfig>;

type ParticipationProjectItemsResponse = {
  [QUERY_TYPES.GENERIC_ITEMS]: GenericItem[];
};

type ParticipationProjectPayload = {
  category?: string;
  categoryName?: string;
  itemIndex?: number | string;
  status?: string;
  theme?: string;
  type?: string;
};

const DEFAULT_HOME_CONFIG: ParticipationProjectHomeConfig = {
  allButtonTitle: texts.participationProject.showAll,
  carouselPublicJsonFile: 'participationProjectHomeCarousel',
  categoryDefaultStatuses: {},
  categoryOrder: [],
  categoryTitle: texts.participationProject.categories,
  fallbackCategoryTitle: texts.participationProject.participationProjects,
  featuredLimit: 3,
  featuredOrder: 'itemIndex',
  featuredTitle: texts.participationProject.featuredProjects,
  hiddenCategoryIds: [],
  indexLimit: 15,
  indexOrder: 'itemIndex',
  introHtmlName: 'participationProjectHomeText',
  isCarouselImageFullWidth: true,
  showAllButton: true,
  showCarousel: true,
  showEmptyCategories: false,
  showFeatured: true,
  showIntro: true,
  statusPosition: PARTICIPATION_PROJECT_STATUS_POSITION.BELOW_TEASER,
  subtitleNumberOfLines: 2,
  title: texts.screenTitles.participationProject.home,
  titleNumberOfLines: 2
};

type CategoryGroup = {
  categoryId?: string;
  count: number;
  defaultStatuses: string[];
  id: string;
  itemIds: string[];
  title: string;
};

const FALLBACK_CATEGORY_ID = 'uncategorized';

const knownStatuses = new Set<string>(Object.values(PARTICIPATION_PROJECT_STATUS));

const getCategoryDefaultStatuses = (
  config: ParticipationProjectHomeConfig,
  categoryId?: string
) => {
  const configuredStatuses = categoryId && config.categoryDefaultStatuses?.[categoryId];

  if (!Array.isArray(configuredStatuses)) return PARTICIPATION_PROJECT_DEFAULT_STATUSES;

  const statuses = configuredStatuses
    .filter((status) => typeof status === 'string' && status.trim())
    .map(normalizeParticipationProjectStatus)
    .filter((status) => knownStatuses.has(status));

  return statuses.length ? [...new Set(statuses)] : PARTICIPATION_PROJECT_DEFAULT_STATUSES;
};

const getCategoryOrderEntry = (
  entry: string | number | { id: string | number; title?: string }
) => {
  if (typeof entry === 'object') {
    return { id: `${entry.id}`, title: entry.title };
  }

  return { id: `${entry}` };
};

const sortByTitle = (items: CategoryGroup[]) =>
  [...items].sort((first, second) => first.title.localeCompare(second.title));

const getPayloadCategoryName = (payload: unknown) => {
  if (!payload || typeof payload !== 'object') return;

  const participationProjectPayload = payload as ParticipationProjectPayload;

  return (
    participationProjectPayload.theme ||
    participationProjectPayload.categoryName ||
    participationProjectPayload.category
  );
};

const getItemCategories = (item: GenericItem, fallbackCategoryTitle: string) => {
  if (item.categories?.length) return item.categories;

  const payloadCategoryName = getPayloadCategoryName(item.payload);

  return [{ name: payloadCategoryName || fallbackCategoryTitle }];
};

const getPayloadType = (payload: unknown) => {
  if (!payload || typeof payload !== 'object') return;

  return (payload as ParticipationProjectPayload).type;
};

const buildProjectListItem = (
  item: GenericItem,
  statusPosition: ParticipationProjectStatusPosition,
  bottomDivider = true
) => {
  const type = getPayloadType(item.payload);
  const listDate = getParticipationProjectPreviewDate(item);
  const statusLabel = getParticipationProjectStatusLabel(item as ParticipationProject);

  const overtitle = formatSubtitle(listDate, type, '');

  const accessibilityLabel = [overtitle, item.title, statusLabel]
    .filter(Boolean)
    .map((text) => `(${text})`)
    .join(' ');

  return {
    accessibilityLabel: `${accessibilityLabel} ${consts.a11yLabel.button}`.trim(),
    bottomDivider,
    id: item.id,
    overtitle,
    params: {
      title: texts.participationProject.participationProject,
      query: QUERY_TYPES.GENERIC_ITEM,
      queryVariables: { id: `${item.id}` },
      rootRouteName: consts.ROOT_ROUTE_NAMES.PARTICIPATION_PROJECTS,
      shareContent: {
        message: shareMessage(item, QUERY_TYPES.GENERIC_ITEM)
      },
      suffix: GenericType.ParticipationProject,
      details: item
    },
    picture: {
      url: mainImageOfMediaContents(item.mediaContents)
    },
    routeName: ScreenName.Detail,
    statusColor: getParticipationProjectStatusColor(item as ParticipationProject),
    statusLabel,
    statusPosition,
    title: item.title || texts.participationProject.participationProject
  };
};

const buildAllProjectsParams = (homeConfig: ParticipationProjectHomeConfig) => ({
  title: texts.screenTitles.participationProject.index,
  query: QUERY_TYPES.GENERIC_ITEMS,
  queryVariables: {
    genericType: GenericType.ParticipationProject,
    limit: homeConfig.indexLimit,
    participationOrder: homeConfig.indexOrder,
    [PARTICIPATION_PROJECT_STATUS_POSITION_PARAM]: homeConfig.statusPosition,
    [PARTICIPATION_PROJECT_STATUS_FILTER]: [...PARTICIPATION_PROJECT_DEFAULT_STATUSES],
    subtitleNumberOfLines: homeConfig.subtitleNumberOfLines,
    titleNumberOfLines: homeConfig.titleNumberOfLines
  },
  rootRouteName: consts.ROOT_ROUTE_NAMES.PARTICIPATION_PROJECTS
});

const buildCategoryItems = ({
  config,
  items
}: {
  config: ParticipationProjectHomeConfig;
  items: GenericItem[];
}) => {
  const groups = new Map<string, CategoryGroup>();
  const hiddenCategoryIds = new Set(config.hiddenCategoryIds.map((id) => `${id}`));

  items.forEach((item) => {
    const categories = getItemCategories(item, config.fallbackCategoryTitle);
    const status = getParticipationProjectStatus(item as ParticipationProject);

    categories.forEach((category) => {
      const categoryId = category.id ? `${category.id}` : undefined;
      const id = categoryId || category.name || FALLBACK_CATEGORY_ID;

      if (hiddenCategoryIds.has(id)) return;

      const currentGroup = groups.get(id) || {
        categoryId,
        count: 0,
        defaultStatuses: getCategoryDefaultStatuses(config, categoryId),
        id,
        itemIds: [],
        title: category.name || config.fallbackCategoryTitle
      };

      if (currentGroup.defaultStatuses.includes(status)) {
        currentGroup.count += 1;
      }

      currentGroup.itemIds.push(item.id);
      groups.set(id, currentGroup);
    });
  });

  const orderedGroups: CategoryGroup[] = [];

  config.categoryOrder.forEach((entry) => {
    const { id, title } = getCategoryOrderEntry(entry);
    const group = groups.get(id);

    if (group) {
      orderedGroups.push({ ...group, title: title || group.title });
      groups.delete(id);
    } else if (config.showEmptyCategories && !hiddenCategoryIds.has(id)) {
      orderedGroups.push({
        categoryId: id,
        count: 0,
        defaultStatuses: getCategoryDefaultStatuses(config, id),
        id,
        itemIds: [],
        title: title || id
      });
    }
  });

  return [...orderedGroups, ...sortByTitle(Array.from(groups.values()))];
};

export const ParticipationProjectHomeScreen = ({
  navigation
}: StackScreenProps<ParticipationProjectHomeParamList, ScreenName.ParticipationProjectHome>) => {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const [refreshing, setRefreshing] = useState(false);

  const {
    data: homeConfigData,
    loading: loadingHomeConfig,
    refetch: refetchHomeConfig
  } = useStaticContent<ParticipationProjectStaticConfig>({
    name: 'participationProjectHome',
    type: 'json'
  });

  const homeConfig = useMemo(() => {
    const mergedConfig = { ...DEFAULT_HOME_CONFIG, ...(homeConfigData || {}) };

    return {
      ...mergedConfig,
      statusPosition: normalizeParticipationProjectStatusPosition(mergedConfig.statusPosition)
    };
  }, [homeConfigData]);
  const introHtmlName = homeConfig.showIntro ? homeConfig.introHtmlName : undefined;

  const {
    data: introHtml,
    loading: loadingIntro,
    refetch: refetchIntro
  } = useStaticContent<string>({
    name: introHtmlName || '',
    type: 'html',
    skip: !introHtmlName
  });

  const queryVariables = useMemo(
    () => ({
      genericType: GenericType.ParticipationProject,
      limit: undefined,
      participationOrder: homeConfig.indexOrder
    }),
    [homeConfig.indexOrder]
  );

  const {
    data,
    isLoading: loadingProjects,
    refetch: refetchProjects
  } = useQuery<ParticipationProjectItemsResponse>(
    [QUERY_TYPES.GENERIC_ITEMS, queryVariables],
    async () => {
      const client = await ReactQueryClient();

      return await client.request<ParticipationProjectItemsResponse>(
        getQuery(QUERY_TYPES.GENERIC_ITEMS),
        queryVariables
      );
    }
  );

  const allProjectsParams = useMemo(() => buildAllProjectsParams(homeConfig), [homeConfig]);

  const categoryItems = useMemo(() => {
    const genericItems = data?.[QUERY_TYPES.GENERIC_ITEMS] || [];
    const categoryGroups = buildCategoryItems({ config: homeConfig, items: genericItems });

    return categoryGroups
      .filter((category) => category.count > 0)
      .map((category) => {
        const countText = texts.participationProject.categoryCount(category.count);
        const categoryQueryVariables = {
          ...(category.categoryId
            ? { categoryId: category.categoryId }
            : { ids: category.itemIds }),
          genericType: GenericType.ParticipationProject,
          limit: homeConfig.indexLimit,
          participationOrder: homeConfig.indexOrder,
          [PARTICIPATION_PROJECT_STATUS_POSITION_PARAM]: homeConfig.statusPosition,
          [PARTICIPATION_PROJECT_STATUS_FILTER]: [...category.defaultStatuses],
          subtitleNumberOfLines: homeConfig.subtitleNumberOfLines,
          titleNumberOfLines: homeConfig.titleNumberOfLines
        };

        return {
          accessibilityLabel: `(${category.title}) ${countText} ${consts.a11yLabel.button}`,
          count: category.count,
          id: category.id,
          params: {
            title: category.title,
            query: QUERY_TYPES.GENERIC_ITEMS,
            queryVariables: categoryQueryVariables,
            rootRouteName: consts.ROOT_ROUTE_NAMES.PARTICIPATION_PROJECTS
          },
          routeName: ScreenName.Index,
          title: category.title
        };
      });
  }, [data, homeConfig]);

  const genericItems = useMemo(() => data?.[QUERY_TYPES.GENERIC_ITEMS] || [], [data]);

  const featuredItems = useMemo(() => {
    if (!homeConfig.showFeatured) return [];

    return genericItems
      .filter(
        (item) =>
          isParticipationProjectActive(item as ParticipationProject) &&
          getPayloadType(item.payload)?.trim().toLocaleLowerCase('de-DE') !== 'veranstaltung'
      )
      .sort((first, second) =>
        compareParticipationProjects(first, second, homeConfig.featuredOrder)
      )
      .slice(0, homeConfig.featuredLimit)
      .map((item, index, items) =>
        buildProjectListItem(item, homeConfig.statusPosition, index !== items.length - 1)
      );
  }, [
    genericItems,
    homeConfig.featuredLimit,
    homeConfig.featuredOrder,
    homeConfig.showFeatured,
    homeConfig.statusPosition
  ]);

  const refreshHome = useCallback(async () => {
    setRefreshing(true);

    await Promise.all([refetchHomeConfig(), refetchIntro(), refetchProjects()]);
    DeviceEventEmitter.emit(HOME_REFRESH_EVENT);

    setRefreshing(false);
  }, [refetchHomeConfig, refetchIntro, refetchProjects]);

  const renderCategoryItem = useCallback(
    ({ item }) => <TextListItem item={item} navigation={navigation} />,
    [navigation]
  );

  const openAllProjects = useCallback(() => {
    navigation.navigate(ScreenName.Index, allProjectsParams);
  }, [allProjectsParams, navigation]);

  useMatomoTrackScreenView(
    matomoTrackingString([consts.MATOMO_TRACKING.SCREEN_VIEW.PARTICIPATION_PROJECTS])
  );

  if (loadingHomeConfig || loadingIntro || loadingProjects) {
    return <LoadingSpinner loading />;
  }

  return (
    <SafeAreaViewFlex>
      <FlatList
        data={categoryItems}
        ListEmptyComponent={<EmptyMessage title={texts.participationProject.empty} showIcon />}
        ListHeaderComponent={
          <>
            {homeConfig.showCarousel && (
              <View style={styles.carouselContainer}>
                <ConnectedImagesCarousel
                  isImageFullWidth={homeConfig.isCarouselImageFullWidth}
                  navigation={navigation}
                  publicJsonFile={homeConfig.carouselPublicJsonFile}
                />
              </View>
            )}

            {!!introHtml && (
              <WrapperVertical>
                <WrapperVertical noPaddingBottom>
                  <HtmlView html={introHtml} />
                </WrapperVertical>
              </WrapperVertical>
            )}

            <SectionHeader title={homeConfig.categoryTitle} containerStyle={styles.sectionHeader} />
          </>
        }
        ListFooterComponent={
          <>
            {!!featuredItems.length && (
              <WrapperVertical>
                <SectionHeader
                  title={homeConfig.featuredTitle}
                  containerStyle={styles.sectionHeader}
                />
                {featuredItems.map((item) => (
                  <TextListItem
                    item={item}
                    key={item.id}
                    leftImage
                    navigation={navigation}
                    subtitleNumberOfLines={homeConfig.subtitleNumberOfLines}
                    titleNumberOfLines={homeConfig.titleNumberOfLines}
                    withCard
                  />
                ))}
              </WrapperVertical>
            )}

            {homeConfig.showAllButton && (
              <Button title={homeConfig.allButtonTitle} onPress={openAllProjects} />
            )}
          </>
        }
        contentContainerStyle={styles.contentContainer}
        keyExtractor={(item) => item.id}
        renderItem={renderCategoryItem}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshHome}
            colors={[colors.refreshControl]}
            tintColor={colors.refreshControl}
          />
        }
      />
    </SafeAreaViewFlex>
  );
};

const createStyles = () => ({
  carouselContainer: {
    marginHorizontal: -normalize(16)
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: normalize(16)
  },
  sectionHeader: {
    paddingLeft: 0,
    paddingRight: 0,
    paddingTop: normalize(8)
  }
});
