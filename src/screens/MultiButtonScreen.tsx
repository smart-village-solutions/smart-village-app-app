import { StackScreenProps } from 'expo-router/js-stack';
import React, { useCallback } from 'react';
import { FlatList, ListRenderItem, StyleSheet } from 'react-native';

import {
  Button,
  HtmlView,
  LoadingSpinner,
  ReadAloudContent,
  SafeAreaViewFlex,
  Wrapper
} from '../components';
import { usePullToRefetch, useStaticContent } from '../hooks';
import { useReadAloudScrollContentContainerStyle } from '../ReadAloudAvailabilityProvider';

type EntryData = {
  text?: string;
  title: string;
  routeName: string;
  params?: Record<string, any>;
};

export const MultiButtonScreen = ({ navigation, route }: StackScreenProps<any>) => {
  const name = route.params?.name;
  const listContentContainerStyle = useReadAloudScrollContentContainerStyle();
  const { data, error, loading, refetch } = useStaticContent<EntryData[]>({
    name,
    skip: !name,
    configKind: 'homeButtons',
    type: 'json'
  });
  const RefreshControl = usePullToRefetch(refetch);
  const renderItem: ListRenderItem<EntryData> = useCallback(
    ({ item }) => (
      <>
        {!!item.text?.length && (
          <Wrapper style={styles.noPaddingBottom}>
            <ReadAloudContent
              content={item.text}
              contentId={`multi-button-text-${item.routeName}-${item.title}`}
            />
            <HtmlView html={item.text} />
          </Wrapper>
        )}
        <Wrapper>
          <Button
            title={item.title}
            onPress={() => navigation.navigate(item.routeName, item.params)}
          />
        </Wrapper>
      </>
    ),
    [navigation]
  );

  if (loading && !error) {
    return <LoadingSpinner loading />;
  }

  return (
    <SafeAreaViewFlex>
      <FlatList
        contentContainerStyle={listContentContainerStyle}
        refreshControl={RefreshControl}
        data={data}
        renderItem={renderItem}
        keyExtractor={(item) => item.routeName + item.title}
      />
    </SafeAreaViewFlex>
  );
};

const styles = StyleSheet.create({
  noPaddingBottom: {
    paddingBottom: 0
  }
});
