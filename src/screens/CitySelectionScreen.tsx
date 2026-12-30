import _kebabCase from 'lodash/kebabCase';
import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { TouchableOpacity } from 'react-native';

import {
  Button,
  DropdownSelect,
  HtmlView,
  LoadingSpinner,
  ReadAloudContent,
  SafeAreaViewFlex,
  ServiceTiles,
  Title,
  Wrapper,
  WrapperRow
} from '../components';
import { consts, Icon, normalize, texts } from '../config';
import { readFromStore, SELECTED_CITY, storeSelectedCity } from '../helpers';
import { useStaticContent } from '../hooks';
import { useReadAloudPlayerBottomSpacing } from '../ReadAloudAvailabilityProvider';
import { SettingsContext } from '../SettingsProvider';
import { DropdownProps } from '../types';
import { useThemeStyles } from '../hooks/useThemeStyles';
import { useTheme } from '../hooks/useTheme';

export const CitySelectionScreen = () => {
  const { colors: colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const readAloudPlayerBottomSpacing = useReadAloudPlayerBottomSpacing();
  const { globalSettings } = useContext(SettingsContext);
  const { settings = {} } = globalSettings;
  const { citySelection = {} } = settings;

  const { data: citiesData, loading: citiesLoading } = useStaticContent<Array<string>>({
    refreshTimeKey: `publicJsonFile-${citySelection.cityListName}`,
    name: `${citySelection.cityListName}`,
    configKind: 'cities',
    type: 'json'
  });

  const { data: htmlContent, loading: htmlLoading } = useStaticContent<string>({
    refreshTimeKey: `publicHtmlFile-${citySelection.htmlFileName}`,
    name: `${citySelection.htmlFileName}`,
    type: 'html'
  });

  const [dropdownData, setDropdownData] = useState<DropdownProps[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [storedCity, setStoredCity] = useState<string | null>(null);

  const contentName = useMemo(
    () => (storedCity ? `city-${_kebabCase(storedCity)}` : null),
    [storedCity]
  );

  useEffect(() => {
    const fetchStoredCity = async () => {
      const city = await readFromStore(SELECTED_CITY);
      setStoredCity(city);
      setLoading(false);
    };

    fetchStoredCity();
  }, []);

  const updateDropdownData = useCallback(() => {
    const items =
      citiesData?.map((city, index) => ({
        id: index,
        index: index,
        value: city,
        // Select the stored city if present; otherwise select the first item
        selected: storedCity ? city === storedCity : index === 0
      })) || [];

    setDropdownData(items);
  }, [citiesData, storedCity]);

  useEffect(() => {
    if (citiesData?.length) {
      updateDropdownData();
    }
  }, [citiesData, updateDropdownData]);

  useEffect(() => {
    setSelectedCity(
      dropdownData?.[0]?.selected
        ? null
        : dropdownData[dropdownData.findIndex((item) => item.selected)]?.value
    );
  }, [dropdownData]);

  const onResetPress = useCallback(async () => {
    setSelectedCity(null);
    setStoredCity(null);
    await storeSelectedCity(null);
    updateDropdownData();
  }, [updateDropdownData]);

  if (loading || htmlLoading || citiesLoading) {
    return <LoadingSpinner loading />;
  }

  if (!storedCity && !contentName) {
    return (
      <SafeAreaViewFlex style={{ paddingBottom: readAloudPlayerBottomSpacing }}>
        <Wrapper>
          <ReadAloudContent content={htmlContent} contentId="city-selection-content" />
          <HtmlView html={htmlContent} />

          {!!dropdownData?.length && (
            <DropdownSelect data={dropdownData} setData={setDropdownData} />
          )}
        </Wrapper>
        <Wrapper noPaddingTop>
          <Button
            disabled={!selectedCity}
            title={texts.citySelection.next}
            onPress={() => {
              storeSelectedCity(selectedCity);
              setStoredCity(selectedCity);
            }}
          />
        </Wrapper>
      </SafeAreaViewFlex>
    );
  }

  return (
    <SafeAreaViewFlex>
      <Wrapper noPaddingBottom>
        <WrapperRow itemsCenter>
          <Title>{storedCity}</Title>

          <TouchableOpacity
            accessibilityLabel={`${texts.citySelection.alerts.resetAlertTitle} ${consts.a11yLabel.button}`}
            accessibilityRole="button"
            onPress={onResetPress}
          >
            <Icon.Pen color={colors.darkText} size={normalize(18)} style={styles.paddingLeft} />
          </TouchableOpacity>
        </WrapperRow>
      </Wrapper>

      {!!contentName && <ServiceTiles staticJsonName={contentName} />}
    </SafeAreaViewFlex>
  );
};

const createStyles = () => ({
  paddingLeft: {
    paddingLeft: normalize(16)
  }
});
