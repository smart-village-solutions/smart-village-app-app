import { useNavigation, type NavigationProp } from 'expo-router/react-navigation';
import React, { useCallback, useContext } from 'react';
import { useQuery } from 'react-apollo';

import { consts, Icon, texts } from '../../config';
import { graphqlFetchPolicy } from '../../helpers';
import { useRefreshTime } from '../../hooks';
import { NetworkContext } from '../../NetworkProvider';
import { QUERY_TYPES } from '../../queries';
import { GET_VOUCHERS } from '../../queries/vouchers';
import { ScreenName, WidgetProps } from '../../types';

import { DefaultWidget } from './DefaultWidget';

const { REFRESH_INTERVALS } = consts;

export const voucherIndexParams = () => ({
  query: QUERY_TYPES.VOUCHERS,
  title: texts.screenTitles.voucher.index
});

export const useVoucherWidgetData = () => {
  const refreshTime = useRefreshTime('voucher-widget', REFRESH_INTERVALS.ONCE_A_DAY);
  const { isConnected, isMainserverUp } = useContext(NetworkContext);

  const fetchPolicy = graphqlFetchPolicy({ isConnected, isMainserverUp, refreshTime });

  return useQuery(GET_VOUCHERS, {
    fetchPolicy,
    skip: !refreshTime
  });
};

export const VoucherWidget = ({ text, additionalProps, widgetStyle }: WidgetProps) => {
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const { data, loading } = useVoucherWidgetData();

  const onPress = useCallback(() => {
    navigation.navigate(ScreenName.VoucherIndex, voucherIndexParams());
  }, [navigation]);

  const count = data?.genericItems?.length || 0;

  return (
    <DefaultWidget
      count={loading ? undefined : count}
      Icon={Icon.Voucher}
      onPress={onPress}
      svg={additionalProps?.svg}
      text={text ?? texts.widgets.vouchers}
      widgetStyle={widgetStyle}
    />
  );
};
