import PropTypes from 'prop-types';
import React, { useContext } from 'react';
import { StyleSheet, View } from 'react-native';

import { normalize, texts } from '../config';
import { useHomeRefresh, useStaticContent } from '../hooks';
import { useVisibility } from '../hooks/useVisibility';
import { SettingsContext } from '../SettingsProvider';

import { DiagonalGradient } from './DiagonalGradient';
import { Service } from './screens/Service';
import { SectionHeader } from './SectionHeader';

export const HomeService = ({ publicJsonFile, showGradient = true, title }) => {
  const { globalSettings } = useContext(SettingsContext);

  const { data, loading, refetch } = useStaticContent({
    refreshTimeKey: `publicJsonFile-${publicJsonFile}`,
    name: publicJsonFile,
    configKind: 'homeService',
    type: 'json'
  });

  useHomeRefresh(refetch);

  const isVisible = useVisibility(data);
  if (loading || !Array.isArray(data) || !data.some((item) => isVisible(item))) return null;

  const { sections = {} } = globalSettings;
  const { headlineService = texts.homeTitles.service } = sections;
  const Container = showGradient ? DiagonalGradient : View;

  return (
    <View>
      <SectionHeader title={title ?? headlineService} />
      <Container style={styles.padding}>
        <Service
          data={data}
          staticJsonName={publicJsonFile}
          hasDiagonalGradientBackground={showGradient}
        />
      </Container>
    </View>
  );
};

const styles = StyleSheet.create({
  padding: {
    padding: normalize(14)
  }
});

HomeService.propTypes = {
  publicJsonFile: PropTypes.string.isRequired,
  showGradient: PropTypes.bool,
  title: PropTypes.string
};
