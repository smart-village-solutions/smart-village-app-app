import { StackNavigationProp, StackScreenProps } from 'expo-router/js-stack';
import React, { useCallback, useContext, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet } from 'react-native';

import {
  HtmlView,
  LoadingContainer,
  LoadingSpinner,
  MultiButtonWithSubQuery,
  ReadAloudContent,
  SafeAreaViewFlex,
  SectionHeader,
  WrapperVertical
} from '../components';
import type { ListItemTitleOptions } from '../components/ListItemTitle';
import { normalize } from '../config';
import { useStaticContent } from '../hooks';
import { useRenderItem } from '../hooks/listHooks';
import { NetworkContext } from '../NetworkProvider';
import { QUERY_TYPES } from '../queries';
import { useReadAloudScrollContentContainerStyle } from '../ReadAloudAvailabilityProvider';
import { SubQuery } from '../types';
import { useTheme } from '../hooks/useTheme';

type NestedInfo = {
  content?: string;
  title: string;
  children: Array<
    ListItemTitleOptions & {
      title: string;
      routeName: string;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      params?: any;
    }
  >;
  subQuery?: SubQuery;
};

export const ListHeaderComponent = ({
  html,
  loading,
  navigation,
  navigationTitle,
  subQuery
}: {
  html?: string;
  loading: boolean;
  navigation: StackNavigationProp<Record<string, object | undefined>>;
  navigationTitle?: string;
  subQuery?: SubQuery;
}) => {
  if (loading) {
    return <LoadingSpinner loading />;
  }

  if (!html?.length) {
    return null;
  }

  return (
    <WrapperVertical style={styles.noPaddingBottom}>
      <ReadAloudContent content={html} contentId="nested-info-header-content" />
      {/* @ts-expect-error HtmlView uses memo in js, which is not inferred correctly */}
      <HtmlView html={html} />
      {!!navigationTitle && (
        <MultiButtonWithSubQuery {...{ navigation, subQuery, title: navigationTitle }} />
      )}
    </WrapperVertical>
  );
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const NestedInfoScreen = ({ navigation, route }: StackScreenProps<any>) => {
  const { colors } = useTheme();

  const { isConnected } = useContext(NetworkContext);
  const [refreshing, setRefreshing] = useState(false);
  const name = route.params?.name;
  const rootRouteName = route.params?.rootRouteName;
  const subQuery = route.params?.subQuery ?? undefined;
  const listContentContainerStyle = useReadAloudScrollContentContainerStyle();

  const { data, loading, refetch } = useStaticContent<NestedInfo>({ name, type: 'json' });
  const {
    data: dataHtml,
    loading: loadingHtml,
    refetch: refetchHtml
  } = useStaticContent<string>({
    name: data?.content ?? '',
    type: 'html',
    skip: !data?.content
  });

  const navigationTitle = data?.subQuery?.title || route.params?.title;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (isConnected) {
      await refetch?.();
      await refetchHtml?.();
    }
    setRefreshing(false);
  }, [isConnected, refetch, refetchHtml]);

  const renderItem = useRenderItem(QUERY_TYPES.PUBLIC_JSON_FILE, navigation);

  if (loading && !data)
    return (
      <LoadingContainer>
        <ActivityIndicator color={colors.refreshControl} />
      </LoadingContainer>
    );

  if (!data) {
    return null;
  }

  // aggregate current rootRouteName and title for navigation, if they are not present in params of children
  const sectionData = [
    {
      title: data.title,
      data:
        data.children?.map((child) => {
          return {
            ...child,
            params: {
              ...child.params,
              rootRouteName: child.params?.rootRouteName ?? rootRouteName,
              title: child.params?.title ?? navigationTitle
            }
          };
        }) || []
    }
  ];

  return (
    <SafeAreaViewFlex>
      <SectionList
        contentContainerStyle={listContentContainerStyle}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.refreshControl]}
            tintColor={colors.refreshControl}
          />
        }
        ListHeaderComponent={
          <ListHeaderComponent
            html={dataHtml}
            loading={loadingHtml}
            navigation={navigation}
            navigationTitle={navigationTitle}
            subQuery={subQuery || data?.subQuery}
          />
        }
        sections={sectionData}
        renderSectionHeader={({ section: { title } }) =>
          title ? (
            <SectionHeader title={title} containerStyle={styles.sectionHeaderContainer} />
          ) : null
        }
        renderItem={renderItem}
        keyExtractor={(item) => item.title}
        style={styles.container}
      />
    </SafeAreaViewFlex>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: normalize(16)
  },
  noPaddingBottom: {
    paddingBottom: 0
  },
  sectionHeaderContainer: {
    marginHorizontal: -normalize(14)
  }
});
