import { useNavigation } from 'expo-router/react-navigation';
import React, { useCallback, useContext } from 'react';
import { useQuery } from 'react-apollo';
import { StyleSheet, View } from 'react-native';

import { consts, normalize, texts } from '../../config';
import { graphqlFetchPolicy, normalizeStyleValues } from '../../helpers';
import { useHomeRefresh } from '../../hooks';
import { NetworkContext } from '../../NetworkProvider';
import { getQuery, QUERY_TYPES } from '../../queries';
import { WidgetProps } from '../../types';
import { Image } from '../Image';
import { BoldText, RegularText } from '../Text';
import { WrapperRow } from '../Wrapper';

import { WidgetContent } from './WidgetContent';
import { WidgetContainer } from './WidgetContainer';
import { WidgetLayoutContext } from './WidgetLayoutContext';

const { POLL_INTERVALS } = consts;

export const WeatherWidget = ({ text, widgetStyle }: WidgetProps) => {
  const navigation = useNavigation();
  const { mode } = useContext(WidgetLayoutContext);
  const isCompact = mode === 'compact';
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const fetchPolicy = graphqlFetchPolicy({ isConnected, isMainserverUp });
  const queryVariables =
    fetchPolicy === 'network-only'
      ? { fetchPolicy, pollInterval: POLL_INTERVALS.WEATHER }
      : { fetchPolicy };
  const { data, refetch } = useQuery(getQuery(QUERY_TYPES.WEATHER_MAP_CURRENT), queryVariables);

  const icon = data?.weatherMap?.current?.weather?.[0]?.icon ?? '02d';
  const description = data?.weatherMap?.current?.weather?.[0]?.description;
  const temperature = data?.weatherMap?.current?.temp;
  const roundedTemperature = temperature?.toFixed(0) ?? '—';

  const onPress = useCallback(
    () => navigation?.navigate('Weather', { title: text ?? texts.screenTitles.weather }),
    [navigation, text]
  );

  const { fontStyle = {}, iconStyle = {}, widgetStyle: customWidgetStyle } = widgetStyle || {};

  const normalizedFontStyle = normalizeStyleValues(fontStyle);
  const normalizedIconStyle = normalizeStyleValues(iconStyle);

  useHomeRefresh(refetch);

  const label = text ?? texts.widgets.weather;
  const weatherIcon = (
    <View style={[styles.iconContainer, normalizedIconStyle]}>
      <Image
        source={{
          uri: `https://openweathermap.org/img/wn/${icon}@2x.png`,
          captionText: description
        }}
        style={[styles.icon, isCompact && styles.compactIcon]}
        resizeMode="contain"
      />
    </View>
  );

  return (
    <WidgetContainer
      accessibilityLabel={`${label} (Aktuell ${roundedTemperature} °C) (Gehe zur Wetterübersicht) ${consts.a11yLabel.button}`}
      onPress={onPress}
      widgetStyle={customWidgetStyle}
    >
      {isCompact ? (
        <WrapperRow center itemsCenter>
          {weatherIcon}
          <View>
            <BoldText lighter big>
              {roundedTemperature}°C
            </BoldText>
            <RegularText lighter small style={normalizedFontStyle}>
              {label}
            </RegularText>
          </View>
        </WrapperRow>
      ) : (
        <WidgetContent
          label={label}
          labelStyle={normalizedFontStyle}
          visual={
            <WrapperRow center itemsCenter style={styles.visual}>
              {weatherIcon}
              <BoldText primary big style={styles.temperature}>
                {roundedTemperature}°C
              </BoldText>
            </WrapperRow>
          }
        />
      )}
    </WidgetContainer>
  );
};

const styles = StyleSheet.create({
  temperature: {
    flexShrink: 1,
    maxWidth: '100%'
  },
  visual: {
    flexWrap: 'wrap',
    maxWidth: '100%'
  },
  icon: {
    aspectRatio: 1,
    width: normalize(40)
  },
  compactIcon: {
    width: normalize(44)
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center'
  }
});
