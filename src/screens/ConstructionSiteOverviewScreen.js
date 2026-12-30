import PropTypes from 'prop-types';
import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl } from 'react-native';

import { Filter, RegularText, SafeAreaViewFlex, TextListItem, Wrapper } from '../components';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { consts, normalize, texts } from '../config';
import { ConfigurationsContext } from '../ConfigurationsProvider';
import { useFilterDiagnostics } from '../hooks/useModuleDiagnostics';
import { filterTypesHelper, momentFormat, updateResourceFiltersStateHelper } from '../helpers';
import { useConstructionSites, useMatomoTrackScreenView } from '../hooks';
import { PermanentFilterContext } from '../PermanentFilterProvider';
import { GenericType } from '../types';
import { useThemeStyles } from '../hooks/useThemeStyles';
import { useTheme } from '../hooks/useTheme';

const { MATOMO_TRACKING } = consts;

const keyExtractor = (item, index) => index + item.title + item.startDate;

export const ConstructionSiteOverviewScreen = ({ navigation }) => {
  const { colors: colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const initialQueryVariables = {};
  const { resourceFiltersState = {}, resourceFiltersDispatch } = useContext(PermanentFilterContext);
  const { resourceFilters } = useContext(ConfigurationsContext);
  useFilterDiagnostics(resourceFilters, GenericType.ConstructionSite);
  const [queryVariables, setQueryVariables] = useState({
    ...initialQueryVariables,
    ...resourceFiltersState[GenericType.ConstructionSite]
  });
  const { constructionSites, loading, refresh, refreshing } = useConstructionSites(queryVariables);
  useMatomoTrackScreenView(MATOMO_TRACKING.SCREEN_VIEW.CONSTRUCTION_SITES);

  const renderItem = useCallback(
    ({ item }) => {
      const { category, endDate, startDate, title } = item;

      const formattedStartDate = momentFormat(startDate);

      const formattedEndDate = endDate ? momentFormat(endDate) : undefined;
      const formattedDates =
        !formattedEndDate || formattedEndDate === formattedStartDate
          ? formattedStartDate
          : `${formattedStartDate} - ${formattedEndDate}`;

      const propItem = {
        title,
        subtitle: formattedDates + (category ? ` | ${category}` : ''),
        params: { id: item.id },
        routeName: 'ConstructionSiteDetail'
      };

      return <TextListItem item={propItem} navigation={navigation} />;
    },
    [navigation]
  );

  const filterTypes = useMemo(() => {
    return filterTypesHelper({
      data: constructionSites,
      query: GenericType.ConstructionSite,
      queryVariables,
      resourceFilters
    });
  }, [constructionSites]);

  useEffect(() => {
    updateResourceFiltersStateHelper({
      query: GenericType.ConstructionSite,
      queryVariables,
      resourceFiltersDispatch,
      resourceFiltersState
    });
  }, [constructionSites]);

  if (loading && !refreshing) {
    return <LoadingSpinner loading />;
  }

  if (!constructionSites.length) {
    return (
      <SafeAreaViewFlex>
        <Wrapper>
          <RegularText>{texts.constructionSites.noInformationGiven}</RegularText>
        </Wrapper>
      </SafeAreaViewFlex>
    );
  }

  return (
    <SafeAreaViewFlex>
      <Filter
        filterTypes={filterTypes}
        initialQueryVariables={initialQueryVariables}
        isOverlay
        queryVariables={queryVariables}
        setQueryVariables={setQueryVariables}
      />

      <FlatList
        data={constructionSites}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            colors={[colors.refreshControl]}
            tintColor={colors.refreshControl}
          />
        }
        style={styles.container}
      />
    </SafeAreaViewFlex>
  );
};

const createStyles = () => ({
  container: {
    paddingHorizontal: normalize(16)
  }
});

ConstructionSiteOverviewScreen.propTypes = {
  navigation: PropTypes.object.isRequired
};
