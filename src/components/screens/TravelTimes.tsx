import moment from 'moment';
import React, { Fragment, useContext, useState } from 'react';
import { useQuery } from 'react-apollo';
import { ActivityIndicator, TextStyle, View } from 'react-native';
import { Divider, ListItem } from 'react-native-elements';

import { Icon, IconUrl, normalize, texts } from '../../config';
import { momentFormat, normalizeTime } from '../../helpers';
import { useDetailRefresh } from '../../hooks';
import { NetworkContext } from '../../NetworkProvider';
import { QUERY_TYPES, getQuery } from '../../queries';
import { SettingsContext } from '../../SettingsProvider';
import { Button } from '../Button';
import { LoadingContainer } from '../LoadingContainer';
import { SectionHeader } from '../SectionHeader';
import { BoldText, HeadlineText, RegularText } from '../Text';
import { Wrapper } from '../Wrapper';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { useTheme } from '../../hooks/useTheme';
import { ThemeColorPalette } from '../../types/Theme';

const MAX_INITIAL_NUM_TO_RENDER = 15;

type RoutePresentation = {
  icon?: string;
  label?: string;
  color?: string;
  textColor?: string;
};

const defaultRouteTypes: Record<string, RoutePresentation> = {
  '0': { icon: 'tram', label: texts.pointOfInterest.routeTypes.tram, color: '#D02E26' },
  '1': { icon: 'metro', label: texts.pointOfInterest.routeTypes.metro, color: '#FFCC14' },
  '2': { icon: 'railway', label: texts.pointOfInterest.routeTypes.railway, color: '#52267D' },
  '3': { icon: 'bus', label: texts.pointOfInterest.routeTypes.bus, color: '#265BA4' }
};

const configuredString = (value: unknown, fallback?: string) =>
  typeof value === 'string' ? value : fallback;

const resolveRoutePresentation = (
  routeType: string,
  configured: RoutePresentation | undefined,
  primaryColor: string
) => {
  const defaults = defaultRouteTypes[routeType] ?? {};
  const overrides = configured ?? {};
  const icon = configuredString(overrides.icon, defaults.icon);

  return {
    icon,
    label: configuredString(overrides.label, defaults.label),
    color: configuredString(overrides.color, defaults.color) ?? (icon ? primaryColor : undefined),
    textColor: configuredString(overrides.textColor)
  };
};

type TravelTimeProps = {
  departureTime: string;
  estimatedDepartureTime?: string | null;
  departureDelaySeconds?: number | null;
  route: {
    routeShortName: string;
    routeType: string;
  };
  trip: { tripHeadsign: string };
};

const minutesFromDelay = (seconds: number) => Math.max(1, Math.round(Math.abs(seconds) / 60));

const delayLabel = (seconds: number) =>
  `${seconds > 0 ? '+' : '−'}${minutesFromDelay(seconds)} Min.`;

export const TravelTimes = ({ id }: { id: string }) => {
  const { colors: colors } = useTheme();
  const { globalSettings } = useContext(SettingsContext);
  const iconSettings = globalSettings?.settings as
    | { icons?: { routeTypes?: Record<string, RoutePresentation> } }
    | undefined;
  const configuredRouteTypes = iconSettings?.icons?.routeTypes;

  const styles = useThemeStyles(createStyles);
  const [today, setToday] = useState<string>(moment().format('YYYY-MM-DDTHH:mm'));
  const [moreData, setMoreData] = useState(1);
  const [timeColumnWidth, setTimeColumnWidth] = useState<number>();

  const realtimeSettings = useContext(SettingsContext).globalSettings?.settings as
    | { travelTimesRealtime?: boolean }
    | undefined;
  const travelTimesRealtime = realtimeSettings?.travelTimesRealtime === true;
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const canFetchDepartures = isConnected && isMainserverUp;
  const realtimeFetchPolicy = canFetchDepartures ? 'cache-and-network' : 'cache-only';

  const { data, error, loading, refetch } = useQuery(
    getQuery(QUERY_TYPES.POINT_OF_INTEREST_TRAVEL_TIMES, { travelTimesRealtime }),
    {
      variables: { id, date: today },
      fetchPolicy: travelTimesRealtime ? realtimeFetchPolicy : undefined
    }
  );

  useDetailRefresh(() => {
    if (travelTimesRealtime && !canFetchDepartures) return;

    const date = moment().format('YYYY-MM-DDTHH:mm');

    setToday(date);
    void refetch({ id, date }).catch(() => {
      // Apollo exposes the refresh error through the query result.
    });
  });

  if (loading) {
    return (
      <>
        <SectionHeader title={texts.pointOfInterest.departureTimes} />

        <LoadingContainer>
          <ActivityIndicator color={colors.refreshControl} />
        </LoadingContainer>
      </>
    );
  }

  const travelTimes: TravelTimeProps[] | undefined = data?.pointOfInterest?.travelTimes;
  const paginatedData = travelTimes?.slice(0, moreData * MAX_INITIAL_NUM_TO_RENDER);

  const delayLabels = travelTimesRealtime
    ? Array.from(
        new Set(
          travelTimes
            ?.filter(
              (item) =>
                item.departureDelaySeconds && (item.estimatedDepartureTime || item.departureTime)
            )
            .map((item) => delayLabel(item.departureDelaySeconds ?? 0))
        )
      )
    : [];

  const renderDepartureTime = (item: TravelTimeProps) => {
    const departureTime = normalizeTime(item.estimatedDepartureTime || item.departureTime);
    const delaySeconds = item.departureDelaySeconds ?? 0;
    const isLate = delaySeconds > 0;

    if (!departureTime && !travelTimesRealtime) return null;

    return (
      <View style={[styles.timeColumn, travelTimesRealtime && { width: timeColumnWidth }]}>
        {!!departureTime && (
          <>
            <RegularText style={styles.time}>
              {momentFormat(departureTime, 'HH:mm', 'HH:mm:ss')}
            </RegularText>
            {delaySeconds !== 0 && (
              <RegularText
                smallest
                accessibilityLabel={texts.pointOfInterest.departureDeviation(
                  minutesFromDelay(delaySeconds),
                  isLate
                )}
                style={isLate ? styles.lateDeparture : styles.earlyDeparture}
              >
                {delayLabel(delaySeconds)}
              </RegularText>
            )}
          </>
        )}
      </View>
    );
  };

  return (
    <>
      <SectionHeader title={texts.pointOfInterest.departureTimes} />

      <Wrapper style={styles.noPaddingBottom}>
        <HeadlineText>
          {texts.pointOfInterest.today} {momentFormat(today, 'dd, DD.MM.YYYY')}
        </HeadlineText>
      </Wrapper>

      <Divider style={[styles.divider, { marginTop: normalize(12) }]} />

      {!error && travelTimes?.length === 0 && (
        <Wrapper>
          <RegularText style={styles.emptyStateText}>
            {texts.pointOfInterest.noMoreDeparturesToday}
          </RegularText>
        </Wrapper>
      )}

      {travelTimesRealtime && !!travelTimes?.length && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onLayout={({ nativeEvent }) => setTimeColumnWidth(Math.ceil(nativeEvent.layout.width))}
          pointerEvents="none"
          style={styles.timeColumnMeasurement}
        >
          <RegularText style={styles.time}>00:00</RegularText>
          {delayLabels.map((label) => (
            <RegularText key={label} smallest>
              {label}
            </RegularText>
          ))}
        </View>
      )}

      {paginatedData?.map((item: TravelTimeProps, index: number) => {
        const { route, trip } = item;
        const { routeShortName, routeType } = route;
        const { tripHeadsign } = trip;

        const { icon, label, color, textColor } = resolveRoutePresentation(
          routeType,
          configuredRouteTypes?.[routeType],
          colors.primary
        );

        return (
          <Fragment key={index}>
            <ListItem style={styles.container} containerStyle={styles.container}>
              <ListItem.Content style={styles.itemRow}>
                {renderDepartureTime(item)}

                {!!routeShortName && (
                  <View style={styles.typeDirection}>
                    {!!icon && (
                      <View style={[styles.typeIconContainer, { backgroundColor: color }]}>
                        <IconUrl
                          iconName={icon}
                          color={textColor ?? colors.lightestText}
                          size={normalize(16)}
                        />
                      </View>
                    )}
                    <View style={[styles.typeView, { backgroundColor: color }]}>
                      <BoldText
                        lightest={!!color}
                        style={textColor ? { color: textColor } : undefined}
                        small
                        center
                      >
                        {label ? `${label} ${routeShortName}` : routeShortName}
                      </BoldText>
                    </View>
                  </View>
                )}

                <Icon.ArrowRight2
                  size={normalize(16)}
                  color={colors.darkText}
                  style={styles.icon}
                />

                {!!tripHeadsign && (
                  <RegularText style={styles.headSign}>{tripHeadsign}</RegularText>
                )}
              </ListItem.Content>
            </ListItem>
            <Divider style={styles.divider} />
          </Fragment>
        );
      })}
      {paginatedData?.length !== travelTimes?.length && (
        <Wrapper>
          <Button
            invert
            notFullWidth
            onPress={() => setMoreData((prev) => prev + 1)}
            title={texts.pointOfInterest.departureTimesShowMoreButton}
          />
        </Wrapper>
      )}
    </>
  );
};

const createStyles = (colors: ThemeColorPalette) =>
  ({
    container: {
      backgroundColor: colors.transparent,
      paddingVertical: normalize(8)
    },

    divider: {
      backgroundColor: colors.placeholder,
      marginHorizontal: normalize(16)
    },

    earlyDeparture: {
      color: colors.calendarTodayText
    },
    emptyStateText: {
      color: colors.placeholder
    },
    headSign: {
      flexShrink: 1
    },

    icon: {
      marginHorizontal: normalize(8)
    },

    itemRow: {
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'flex-start'
    },

    lateDeparture: {
      color: colors.error
    },
    noPaddingBottom: {
      paddingBottom: 0
    },

    time: {
      fontFamily: 'bold',
      fontSize: normalize(14),
      fontVariant: ['tabular-nums'] as TextStyle['fontVariant'],
      lineHeight: normalize(20)
    },
    timeColumn: {
      marginRight: normalize(8)
    },

    timeColumnMeasurement: {
      alignItems: 'flex-start',
      left: 0,
      maxWidth: '35%',
      opacity: 0,
      position: 'absolute',
      top: 0
    },
    typeDirection: {
      alignItems: 'center',
      flexDirection: 'row'
    },

    typeIconContainer: {
      alignItems: 'center',
      borderRadius: normalize(20),
      height: normalize(22),
      justifyContent: 'center',
      marginRight: normalize(5),
      width: normalize(22)
    },

    typeView: {
      alignItems: 'center',
      borderRadius: normalize(4),
      height: normalize(22),
      justifyContent: 'center',
      paddingHorizontal: normalize(4)
    }
  } as const);
