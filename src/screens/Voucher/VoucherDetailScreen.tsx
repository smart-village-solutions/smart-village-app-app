import { StackScreenProps } from 'expo-router/js-stack';
import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useQuery as RQuseQuery } from 'react-query';

import { ReactQueryClient } from '../../ReactQueryClient';
import {
  BoldText,
  Button,
  Discount,
  HtmlView,
  INCREMENT_VOUCHER_COUNT,
  INITIAL_VOUCHER_COUNT,
  ImageSection,
  LoadingSpinner,
  OperatingCompany,
  ReadAloudContent,
  RegularText,
  SectionHeader,
  VoucherListItem,
  VoucherRedeem,
  Wrapper
} from '../../components';
import { texts } from '../../config';
import { KlimaTalerVoucherRedeem } from '../../components/vouchers/KlimaTalerVoucherRedeem';
import { isImportedKlimaTalerVoucher } from '../../klimaTaler/importedVoucher';
import { dateOfAvailabilityText, parseListItemsFromQuery } from '../../helpers';
import { getActiveVoucherDateRange } from '../../helpers/voucherAvailability';
import { getVoucherPartnerAddress } from '../../helpers/voucherAddress';
import { hasVoucherDiscount } from '../../helpers/voucherDiscount';
import { useOpenWebScreen, useVoucher } from '../../hooks';
import { QUERY_TYPES, getQuery } from '../../queries';
import { useReadAloudScrollContentContainerStyle } from '../../ReadAloudAvailabilityProvider';
import { ScreenName, TVoucherContentBlock, TVoucherItem } from '../../types';
import { useTheme } from '../../hooks/useTheme';

/* eslint-disable complexity */
export const VoucherDetailScreen = ({ navigation, route }: StackScreenProps<any>) => {
  const { colors } = useTheme();
  const scrollContentContainerStyle = useReadAloudScrollContentContainerStyle();
  const [refreshing, setRefreshing] = useState(false);
  const [loadedVoucherDataCount, setLoadedVoucherDataCount] = useState(INITIAL_VOUCHER_COUNT);

  const query = route.params?.query ?? '';
  const queryVariables = route.params?.queryVariables ?? {};

  // action to open source urls
  const openWebScreen = useOpenWebScreen('Anbieter', undefined, route.params?.rootRouteName);

  const {
    data: publicData,
    isLoading: loading,
    refetch
  } = RQuseQuery([query, queryVariables], async () => {
    const client = await ReactQueryClient();

    return await client.request(getQuery(query), queryVariables);
  });

  // Classify public metadata before starting a local SVA voucher session. Only
  // ordinary vouchers subsequently request personalized quota information.
  const importedKlimaTalerVoucher = isImportedKlimaTalerVoucher(
    publicData?.[QUERY_TYPES.GENERIC_ITEM]?.payload
  );
  const {
    autoLogin,
    isLoading: isVoucherSessionLoading,
    isLoggedIn,
    memberId
  } = useVoucher(!!publicData && !importedKlimaTalerVoucher);
  const personalize = !!publicData && !importedKlimaTalerVoucher && !!memberId;
  const {
    data: memberData,
    isFetching: isFetchingMemberData,
    refetch: memberRefetch
  } = RQuseQuery(
    [query, { memberId, ...queryVariables }],
    async () => {
      const client = await ReactQueryClient();
      return await client.request(getQuery(query), { memberId, ...queryVariables });
    },
    { enabled: personalize }
  );
  const memberVoucher = personalize ? memberData?.[QUERY_TYPES.GENERIC_ITEM] : undefined;
  const needsMemberData = personalize && !memberVoucher;
  const voucher = memberVoucher ?? publicData?.[QUERY_TYPES.GENERIC_ITEM];

  const {
    contentBlocks,
    dataProvider,
    dates,
    discountType,
    id,
    mediaContents,
    payload,
    pointOfInterest,
    quota,
    subtitle,
    title
  } = voucher ?? {};

  const ids: string[] =
    pointOfInterest?.vouchers?.flatMap((voucher: TVoucherItem) =>
      voucher.id !== queryVariables?.id ? [voucher.id] : []
    ) ?? [];

  const { data: actualVouchersData, refetch: actualVouchersRefetch } = RQuseQuery(
    [QUERY_TYPES.VOUCHERS, { ids }],
    async () => {
      const client = await ReactQueryClient();

      return await client.request(getQuery(QUERY_TYPES.VOUCHERS), { ids });
    },
    {
      enabled: !!ids?.length
    }
  );

  const voucherListItems = useMemo(() => {
    return parseListItemsFromQuery(QUERY_TYPES.VOUCHERS, actualVouchersData, undefined, {
      withDate: false,
      queryKey: QUERY_TYPES.GENERIC_ITEMS
    });
  }, [actualVouchersData]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
      if (personalize) await memberRefetch();
      if (ids.length) await actualVouchersRefetch();
    } finally {
      setRefreshing(false);
    }
  }, [actualVouchersRefetch, ids.length, memberRefetch, personalize, refetch]);

  if (!publicData || loading) {
    return <LoadingSpinner loading />;
  }

  const activeDateRange = getActiveVoucherDateRange(dates) ?? dates?.[0];
  const availabilityText = dateOfAvailabilityText(
    activeDateRange?.dateStart,
    activeDateRange?.dateEnd
  );
  const dataProviderLogo = dataProvider?.logo?.url?.trim();
  const { availableQuantity, frequency, maxPerPerson, maxQuantity } = quota || {};
  const operatingCompany = pointOfInterest?.operatingCompany;
  const partner = pointOfInterest && {
    name: operatingCompany?.name || pointOfInterest.name,
    address: getVoucherPartnerAddress(operatingCompany?.address, pointOfInterest.addresses),
    contact: operatingCompany?.contact
  };

  // hide quota when more than 10% is still available (show only when 90%+ has been used)
  const shouldHideQuota =
    maxQuantity != null && availableQuantity != null && availableQuantity / maxQuantity > 0.1;

  return (
    <ScrollView
      contentContainerStyle={scrollContentContainerStyle}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          colors={[colors.refreshControl]}
          tintColor={colors.refreshControl}
        />
      }
    >
      <ImageSection mediaContents={mediaContents} />

      <Wrapper>
        {!!quota && !importedKlimaTalerVoucher && !shouldHideQuota && (
          <>
            {maxQuantity && frequency ? (
              <>
                <BoldText small primary={availableQuantity} placeholder={!availableQuantity}>
                  {texts.voucher.detailScreen.limit(availableQuantity, maxQuantity)}
                </BoldText>
                <RegularText small primary={availableQuantity} placeholder={!availableQuantity}>
                  {texts.voucher.detailScreen.frequency(maxPerPerson, frequency)}
                </RegularText>
              </>
            ) : maxQuantity ? (
              <BoldText small primary={availableQuantity} placeholder={!availableQuantity}>
                {texts.voucher.detailScreen.limit(availableQuantity, maxQuantity)}
              </BoldText>
            ) : (
              <BoldText small primary={availableQuantity} placeholder={!availableQuantity}>
                {texts.voucher.detailScreen.frequency(maxPerPerson, frequency)}
              </BoldText>
            )}
          </>
        )}

        {/* always show availability dates regardless of quota visibility */}
        {!!availabilityText && (
          <RegularText small primary={availableQuantity} placeholder={!availableQuantity}>
            {availabilityText}
          </RegularText>
        )}
      </Wrapper>

      {!!discountType && !importedKlimaTalerVoucher && (
        <Wrapper noPaddingTop>
          <Discount
            discount={discountType}
            id={id}
            payloadId={payload.id}
            query={QUERY_TYPES.VOUCHERS}
          />
        </Wrapper>
      )}

      {!!title && (
        <Wrapper noPaddingTop>
          <BoldText>{title}</BoldText>
        </Wrapper>
      )}

      {!!subtitle && (
        <Wrapper noPaddingTop>
          <RegularText>{subtitle}</RegularText>
        </Wrapper>
      )}

      {!!contentBlocks?.length &&
        contentBlocks.map((item: TVoucherContentBlock, index: number) => (
          <Wrapper key={index}>
            {!!item.title && <BoldText>{item.title}</BoldText>}
            {!!item.body && (
              <>
                <ReadAloudContent
                  content={item.body}
                  contentId={`voucher-detail-content-block-${id || 'unknown'}-${index}`}
                />
                <HtmlView html={item.body} />
              </>
            )}
          </Wrapper>
        ))}

      {needsMemberData && (
        <Wrapper noPaddingTop>
          {isFetchingMemberData ? (
            <LoadingSpinner loading />
          ) : (
            <>
              <RegularText accessibilityRole="alert">
                {texts.voucher.detailScreen.memberDataLoadError}
              </RegularText>
              <Button
                title={texts.voucher.detailScreen.retryMemberData}
                onPress={() => void memberRefetch()}
              />
            </>
          )}
        </Wrapper>
      )}

      {importedKlimaTalerVoucher ? (
        <Wrapper noPaddingTop>
          <KlimaTalerVoucherRedeem payload={payload} />
        </Wrapper>
      ) : (
        !needsMemberData &&
        (!!quota || hasVoucherDiscount(discountType)) && (
          <Wrapper noPaddingTop>
            <VoucherRedeem
              autoLogin={autoLogin}
              dates={dates}
              isLoggedIn={isLoggedIn}
              isSessionLoading={isVoucherSessionLoading}
              memberId={memberId}
              quota={quota}
              voucherId={id}
            />
          </Wrapper>
        )
      )}

      {!!pointOfInterest && (
        <>
          <OperatingCompany
            logo={dataProviderLogo}
            openWebScreen={openWebScreen}
            operatingCompany={partner}
            title={texts.pointOfInterest.operatingCompany}
          />

          <Wrapper>
            <Button
              title={texts.voucher.detailScreen.toPartnerButton}
              onPress={() =>
                navigation.push(ScreenName.Detail, {
                  query: QUERY_TYPES.POINT_OF_INTEREST,
                  title: texts.detailTitles.pointOfInterest,
                  queryVariables: {
                    id: pointOfInterest.id
                  }
                })
              }
              invert
            />
          </Wrapper>
        </>
      )}

      {!!voucherListItems?.length && (
        <>
          <SectionHeader title={texts.pointOfInterest.vouchersMore} />
          {voucherListItems.slice(0, loadedVoucherDataCount).map((item: TVoucherItem) => (
            <VoucherListItem key={item.id} item={item} navigation={navigation} />
          ))}
          {voucherListItems.length > loadedVoucherDataCount && (
            <Wrapper>
              <Button
                title={texts.pointOfInterest.loadMoreVouchers}
                onPress={() => setLoadedVoucherDataCount((prev) => prev + INCREMENT_VOUCHER_COUNT)}
              />
            </Wrapper>
          )}
        </>
      )}
    </ScrollView>
  );
};
/* eslint-enable complexity */
