import PropTypes from 'prop-types';
import React, { useCallback, useContext, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { NetworkContext } from '../../NetworkProvider';
import { normalize } from '../../config';
import { useStaticContent, useVolunteerRefresh } from '../../hooks';
import { HtmlView } from '../HtmlView';
import { Image } from '../Image';
import { LoadingSpinner } from '../LoadingSpinner';
import { SafeAreaViewFlex } from '../SafeAreaViewFlex';
import { SectionHeader } from '../SectionHeader';
import { Wrapper } from '../Wrapper';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { useTheme } from '../../hooks/useTheme';

import { Service } from './Service';

export const ServiceTiles = ({
  hasDiagonalGradientBackground,
  html,
  image,
  isEditMode,
  query,
  staticJsonName,
  title
}) => {
  const { colors: colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const { isConnected } = useContext(NetworkContext);
  const [refreshing, setRefreshing] = useState(false);

  const { data, loading, refetch, error } = useStaticContent({
    refreshTimeKey: `publicJsonFile-${staticJsonName}`,
    name: staticJsonName,
    configKind: 'homeService',
    type: 'json'
  });

  const {
    data: htmlContent,
    loading: htmlLoading,
    refetch: htmlRefetch
  } = useStaticContent({
    refreshTimeKey: `publicJsonFile-${staticJsonName}Content`,
    name: `${staticJsonName}Content`,
    configKind: 'serviceContent',
    type: 'json'
  });

  const refresh = useCallback(async () => {
    setRefreshing(true);
    isConnected && (await refetch?.());
    isConnected && (await htmlRefetch?.());
    setRefreshing(false);
  }, [isConnected, refetch, htmlRefetch]);

  useVolunteerRefresh(refetch, query);

  if (loading || htmlLoading) {
    return <LoadingSpinner loading />;
  }

  const contentForAbove = html || htmlContent?.forAbove;
  const contentForAboveFullWidth = htmlContent?.forAboveFullWidth ?? false;
  const contentForBelow = htmlContent?.forBelow;
  const contentForBelowFullWidth = htmlContent?.forBelowFullWidth ?? false;

  return (
    <SafeAreaViewFlex>
      {isEditMode ? (
        <Service
          data={data}
          isEditMode
          staticJsonName={staticJsonName}
          hasDiagonalGradientBackground={hasDiagonalGradientBackground}
        />
      ) : (
        <>
          <SectionHeader title={title} />
          <ScrollView
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                colors={[colors.refreshControl]}
                tintColor={colors.refreshControl}
              />
            }
          >
            {!!image && (
              <Image source={{ uri: image }} containerStyle={styles.imageContainerStyle} />
            )}

            {!!contentForAbove && (
              <Wrapper style={contentForAboveFullWidth ? styles.fullWidthHtmlContent : undefined}>
                <HtmlView html={contentForAbove} isImageFullWidth={contentForAboveFullWidth} />
              </Wrapper>
            )}

            <View style={styles.padding}>
              {!error && <Service data={data} staticJsonName={staticJsonName} />}
            </View>

            {!!contentForBelow && (
              <Wrapper style={contentForBelowFullWidth ? styles.fullWidthHtmlContent : undefined}>
                <HtmlView html={contentForBelow} isImageFullWidth={contentForBelowFullWidth} />
              </Wrapper>
            )}
          </ScrollView>
        </>
      )}
    </SafeAreaViewFlex>
  );
};

const createStyles = () => ({
  fullWidthHtmlContent: {
    paddingHorizontal: 0
  },

  imageContainerStyle: {
    alignSelf: 'center'
  },

  padding: {
    padding: normalize(16),
    paddingBottom: normalize(8)
  }
});

ServiceTiles.propTypes = {
  hasDiagonalGradientBackground: PropTypes.bool,
  html: PropTypes.string,
  image: PropTypes.string,
  isEditMode: PropTypes.bool,
  query: PropTypes.string,
  staticJsonName: PropTypes.string.isRequired,
  title: PropTypes.string
};
