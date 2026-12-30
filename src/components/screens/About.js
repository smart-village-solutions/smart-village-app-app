import PropTypes from 'prop-types';
import React, { useContext, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList } from 'react-native';

import { normalize, texts } from '../../config';
import { useHomeRefresh, useRenderItem, useStaticContent } from '../../hooks';
import { NetworkContext } from '../../NetworkProvider';
import { QUERY_TYPES } from '../../queries';
import { SettingsContext } from '../../SettingsProvider';
import { LoadingContainer } from '../LoadingContainer';
import { SectionHeader } from '../SectionHeader';
import { VersionNumber } from '../VersionNumber';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { useVisibleItems } from '../../hooks/useVisibility';
import { useTheme } from '../../hooks/useTheme';

export const About = ({
  navigation,
  publicJsonFile = 'about',
  showVersionNumber = true,
  title,
  withHomeRefresh,
  withSettings
}) => {
  const { colors: colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const { data, loading, refetch } = useStaticContent({
    name: publicJsonFile,
    configKind: 'homeAbout',
    type: 'json',
    refreshTimeKey: `publicJsonFile-${publicJsonFile}`
  });
  const { isConnected } = useContext(NetworkContext);
  const { globalSettings } = useContext(SettingsContext);
  const [refreshing, setRefreshing] = useState(false);

  useHomeRefresh(withHomeRefresh ? refetch : undefined);

  const refresh = async (refetch) => {
    if (withHomeRefresh) {
      return;
    }

    setRefreshing(true);
    isConnected && (await refetch());
    setRefreshing(false);
  };

  const renderItem = useRenderItem(QUERY_TYPES.PUBLIC_JSON_FILE, navigation);

  const visibleItems = useVisibleItems(data);

  if (loading)
    return withHomeRefresh ? null : (
      <LoadingContainer>
        <ActivityIndicator color={colors.refreshControl} />
      </LoadingContainer>
    );

  const versionNumber = showVersionNumber ? <VersionNumber /> : null;
  if (!data?.length) return versionNumber;

  const { sections = {} } = globalSettings;
  const { headlineAbout = texts.homeTitles.about } = sections;

  // A home section and the standalone About screen can share the same cached JSON.
  const items = visibleItems.map((item) => ({ ...item, isHeadlineTitle: false }));
  if (withSettings && !items.some((item) => item.routeName === 'Settings')) {
    items.push({
      bottomDivider: true,
      isHeadlineTitle: false,
      routeName: 'Settings',
      title: texts.screenTitles.appSettings
    });
  }

  if (!items.length) return versionNumber;

  const sectionData = [
    {
      title: title ?? headlineAbout,
      data: items
    }
  ];

  return (
    <SectionList
      initialNumToRender={100}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => refresh(refetch)}
          colors={[colors.refreshControl]}
          tintColor={colors.refreshControl}
        />
      }
      sections={sectionData}
      renderSectionHeader={({ section: { title } }) =>
        !!title && <SectionHeader title={title} containerStyle={styles.sectionHeader} />
      }
      renderItem={renderItem}
      keyExtractor={(item) => item.title}
      ListFooterComponent={versionNumber}
      style={styles.container}
    />
  );
};

const createStyles = () => ({
  container: {
    paddingHorizontal: normalize(16)
  },

  sectionHeader: {
    paddingLeft: 0,
    paddingRight: 0
  }
});

About.propTypes = {
  navigation: PropTypes.object.isRequired,
  sectionData: PropTypes.array,
  publicJsonFile: PropTypes.string,
  showVersionNumber: PropTypes.bool,
  title: PropTypes.string,
  withHomeRefresh: PropTypes.bool,
  withSettings: PropTypes.bool
};
