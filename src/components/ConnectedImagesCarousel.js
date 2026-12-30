import _shuffle from 'lodash/shuffle';
import PropTypes from 'prop-types';
import React, { useContext, useMemo } from 'react';
import { ActivityIndicator } from 'react-native';

import { parsedImageAspectRatio } from '../helpers';
import { useHomeRefresh, useStaticContent } from '../hooks';
import { SettingsContext } from '../SettingsProvider';
import { useTheme } from '../hooks/useTheme';

import { ImagesCarousel } from './ImagesCarousel';
import { LoadingContainer } from './LoadingContainer';

export const ConnectedImagesCarousel = ({ isImageFullWidth, navigation, publicJsonFile }) => {
  const { colors } = useTheme();

  const { data, loading, refetch } = useStaticContent({
    refreshTimeKey: `publicJsonFile-${publicJsonFile}`,
    name: publicJsonFile,
    configKind: 'homeCarousel',
    type: 'json'
  });
  const { globalSettings } = useContext(SettingsContext);
  const carouselData = useMemo(() => _shuffle(data), [data]);

  useHomeRefresh(refetch);

  if (loading) {
    return (
      <LoadingContainer>
        <ActivityIndicator color={colors.refreshControl} />
      </LoadingContainer>
    );
  }

  return (
    <ImagesCarousel
      navigation={navigation}
      data={carouselData}
      refreshTimeKey={`publicJsonFile-${publicJsonFile}`}
      isImageFullWidth={isImageFullWidth}
      aspectRatio={
        globalSettings?.[publicJsonFile]?.imageAspectRatio
          ? parsedImageAspectRatio(globalSettings[publicJsonFile].imageAspectRatio)
          : undefined
      }
    />
  );
};

ConnectedImagesCarousel.propTypes = {
  isImageFullWidth: PropTypes.bool,
  navigation: PropTypes.object.isRequired,
  publicJsonFile: PropTypes.string.isRequired
};
