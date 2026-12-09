/* eslint-disable react/prop-types */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { DeviceEventEmitter } from 'react-native';

import { SettingsContext } from '../../../src/SettingsProvider';
import { useOpenWebScreen } from '../../../src/hooks';
import { DETAIL_REFRESH_EVENT } from '../../../src/hooks/DetailRefresh';
import { AUTH_MODE_USER, getApolloAuthContext } from '../../../src/graphqlAuth';
import { parseListItemsFromQuery } from '../../../src/helpers';
import { EventRecord } from '../../../src/components/screens/EventRecord';
import { NewsItem } from '../../../src/components/screens/NewsItem';
import { PointOfInterest } from '../../../src/components/screens/PointOfInterest';
import { NoticeboardDetail } from '../../../src/components/screens/noticeboard/NoticeboardDetail';
import { DELETE_EVENT_RECORD } from '../../../src/queries/eventRecords';
import { DELETE_NEWS_ITEM } from '../../../src/queries/newsItems';
import { DELETE_POINT_OF_INTEREST } from '../../../src/queries/pointsOfInterest';
import { DELETE_GENERIC_ITEM } from '../../../src/queries/genericItem';

const mockUseMutation = jest.fn();
const mockUseQuery = jest.fn();
const mockUseProfileContext = jest.fn();
const mockUseFocusEffect = jest.fn();
const mockVoucherListItem = jest.fn();

jest.mock('react-apollo', () => ({
  useMutation: (...args) => mockUseMutation(...args),
  useQuery: (...args) => mockUseQuery(...args)
}));

jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (...args) => mockUseFocusEffect(...args)
}));

jest.mock('../../../src/ProfileProvider', () => ({
  useProfileContext: () => mockUseProfileContext()
}));

jest.mock('../../../src/SettingsProvider', () => {
  const React = require('react');

  return {
    SettingsContext: React.createContext({
      globalSettings: {
        settings: {},
        showImageRights: {}
      }
    })
  };
});

jest.mock('../../../src/NetworkProvider', () => {
  const React = require('react');

  return {
    NetworkContext: React.createContext({
      isConnected: true,
      isMainserverUp: true
    })
  };
});

jest.mock('../../../src/hooks', () => ({
  useDetailRefresh: jest.fn(),
  useMatomoTrackScreenView: jest.fn(),
  useOpenWebScreen: jest.fn(() => jest.fn())
}));

jest.mock('../../../src/helpers', () => ({
  filterGenericItems: jest.fn(() => true),
  getGenericItemMatomoName: jest.fn(() => 'noticeboard'),
  isValidGeoLocation: jest.fn(() => false),
  isTodayOrLater: jest.fn(() => true),
  isValidGeoLocation: jest.fn(() => false),
  matomoTrackingString: jest.fn(() => 'tracking'),
  momentFormatUtcToLocal: jest.fn(() => ''),
  openLink: jest.fn(),
  parseListItemsFromQuery: jest.fn(() => []),
  trimNewLines: jest.fn((value) => value)
}));

jest.mock('../../../src/config', () => ({
  colors: {},
  consts: {
    MAP: {
      DEFAULT_PIN: 'default-pin'
    },
    MATOMO_TRACKING: {
      SCREEN_VIEW: {
        EVENT_RECORDS: 'event-records',
        NEWS_ITEMS: 'news-items',
        POINTS_OF_INTEREST: 'points-of-interest'
      }
    }
  },
  Icon: {
    Mail: () => null,
    Pencil: () => null,
    Trash: () => null
  },
  normalize: (value) => value,
  texts: {
    noticeboard: {
      abort: 'Abort',
      alerts: {
        delete: 'Delete',
        hint: 'Hint'
      },
      backToConversation: 'Back',
      delete: 'Delete',
      description: 'Description',
      drivingDays: 'Driving days',
      drivingFrequency: 'Driving frequency',
      edit: 'Edit',
      inputAvailablePlaces: 'Places',
      inputCarBrand: 'Brand',
      inputCarColor: 'Color',
      inputComments: 'Comments',
      inputDepartureAddress: 'Departure address',
      inputDepartureDate: 'Departure date',
      inputDepartureTime: 'Departure time',
      inputDestinationAddress: 'Destination address',
      inputLicensePlate: 'License plate',
      member: 'Member',
      myNoticeboard: 'My noticeboard',
      toConversation: 'Conversation',
      weekDay: {},
      weekday: {},
      writeMessage: 'Write'
    },
    eventRecord: {
      appointments: 'Appointments',
      description: 'Description',
      details: 'Details',
      operatingCompany: 'Operating company',
      prices: 'Prices'
    },
    pointOfInterest: {
      loadMoreVouchers: 'Load more',
      openingTime: 'Opening time',
      overview: 'Overview',
      prices: 'Prices',
      vouchers: 'Vouchers'
    }
  }
}));

jest.mock('../../../src/queries', () => ({
  QUERY_TYPES: {
    EVENT_RECORD: 'eventRecord',
    GENERIC_ITEMS: 'genericItems',
    NEWS_ITEM: 'newsItem',
    POINT_OF_INTEREST: 'pointOfInterest',
    PROFILE: {
      GET_CONVERSATIONS: 'getConversations',
      GET_MESSAGES: 'getMessages'
    }
  },
  getQuery: jest.fn((query) => `query:${query}`)
}));

jest.mock('../../../src/types', () => ({
  ScreenName: {
    NoticeboardForm: 'NoticeboardForm',
    NoticeboardMemberIndex: 'NoticeboardMemberIndex',
    ProfileCreateContentForm: 'ProfileCreateContentForm',
    ProfileMessaging: 'ProfileMessaging',
    ProfileUpdate: 'ProfileUpdate'
  }
}));

jest.mock('../../../src/components/Button', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    Button: ({ children }) => <View>{children}</View>
  };
});

jest.mock('../../../src/components/DataProviderButton', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    DataProviderButton: () => <View />
  };
});

jest.mock('../../../src/components/DataProviderNotice', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    DataProviderNotice: () => <View />
  };
});

jest.mock('../../../src/components/HtmlView', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    HtmlView: () => <View />
  };
});

jest.mock('../../../src/components/ImageSection', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    ImageSection: () => <View />
  };
});

jest.mock('../../../src/components/LoadingContainer', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    LoadingContainer: ({ children }) => <View>{children}</View>
  };
});

jest.mock('../../../src/components/LoadingSpinner', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    LoadingSpinner: () => <View />
  };
});

jest.mock('../../../src/components/SectionHeader', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    SectionHeader: () => <View />
  };
});

jest.mock('../../../src/components/StorySection', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    StorySection: () => <View />
  };
});

jest.mock('../../../src/components/Text', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    BoldText: ({ children }) => <View>{children}</View>,
    HeadlineText: ({ children }) => <View>{children}</View>,
    RegularText: ({ children }) => <View>{children}</View>
  };
});

jest.mock('../../../src/components/TextListItem', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    TextListItem: () => <View />
  };
});

jest.mock('../../../src/components/Wrapper', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    Wrapper: ({ children }) => <View>{children}</View>,
    WrapperHorizontal: ({ children }) => <View>{children}</View>,
    WrapperRow: ({ children }) => <View>{children}</View>,
    WrapperVertical: ({ children }) => <View>{children}</View>
  };
});

jest.mock('../../../src/components/infoCard', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    InfoCard: () => <View />
  };
});

jest.mock('../../../src/components/map', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    MapLibre: () => <View />
  };
});

jest.mock('../../../src/components/volunteer', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    VolunteerAvatar: () => <View />
  };
});

jest.mock('../../../src/components/vouchers', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    VoucherListItem: (props) => {
      mockVoucherListItem(props);
      return <View />;
    }
  };
});

jest.mock('../../../src/components/screens/AvailableVehicles', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    AvailableVehicles: () => <View />,
    fetchAvailableVehicles: jest.fn(),
    getVehicleMarkerConfig: jest.fn(() => ({
      activeIconName: 'active',
      iconName: 'default',
      status: 'unknown'
    }))
  };
});

jest.mock('../../../src/components/screens/OpeningTimesCard', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    OpeningTimesCard: () => <View />
  };
});

jest.mock('../../../src/components/screens/OperatingCompany', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    OperatingCompany: () => <View />
  };
});

jest.mock('../../../src/components/screens/PriceCard', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    PriceCard: () => <View />
  };
});

jest.mock('../../../src/components/screens/TravelTimes', () => {
  const React = require('react');
  const { View } = require('react-native');

  return {
    TravelTimes: () => <View />
  };
});

const navigation = {
  goBack: jest.fn(),
  navigate: jest.fn(),
  push: jest.fn(),
  setOptions: jest.fn()
};

const route = { params: {} };

const renderComponent = async (component) => {
  await act(async () => {
    renderer.create(component);
  });
};

describe('content detail screen actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockUseMutation.mockImplementation(() => [jest.fn(), {}]);
    mockUseQuery.mockImplementation(() => ({
      data: {},
      loading: false,
      refetch: jest.fn()
    }));
    mockUseProfileContext.mockReturnValue({
      currentUserData: {
        member: { id: 'member-1' },
        user: { data_provider_id: 'provider-1' }
      },
      isLoading: false,
      isLoggedIn: true
    });
    mockUseFocusEffect.mockImplementation(() => undefined);
  });

  it.each([undefined, true, false])(
    'applies the news sharing setting (%s) when opening the source in the in-app browser',
    async (showShare) => {
      const shareContent = { message: 'Share this news item' };
      const url = 'https://example.com/news-1';

      await renderComponent(
        <SettingsContext.Provider value={{ globalSettings: { settings: { news: { showShare } } } }}>
          <NewsItem
            data={{ id: 'news-1', sourceUrl: { url } }}
            navigation={navigation}
            route={{ params: { title: 'News', rootRouteName: 'NewsItems', shareContent } }}
          />
        </SettingsContext.Provider>
      );

      expect(useOpenWebScreen).toHaveBeenCalledWith(
        'News',
        url,
        'NewsItems',
        showShare === false ? undefined : shareContent
      );
    }
  );

  it('passes user auth context to owner delete mutations for content detail screens', async () => {
    await renderComponent(
      <EventRecord
        data={{ id: 'event-1', dataProvider: { id: 'provider-1' } }}
        navigation={navigation}
        route={route}
      />
    );
    await renderComponent(
      <NewsItem
        data={{ id: 'news-1', contentBlocks: [], dataProvider: { id: 'provider-1' } }}
        navigation={navigation}
        route={route}
      />
    );
    await renderComponent(
      <PointOfInterest
        data={{ id: 'poi-1', dataProvider: { id: 'provider-1' }, payload: {} }}
        navigation={navigation}
        route={route}
      />
    );

    expect(mockUseMutation).toHaveBeenNthCalledWith(
      1,
      DELETE_EVENT_RECORD,
      expect.objectContaining({
        ...getApolloAuthContext(AUTH_MODE_USER),
        variables: { id: 'event-1' }
      })
    );
    expect(mockUseMutation).toHaveBeenNthCalledWith(
      2,
      DELETE_NEWS_ITEM,
      expect.objectContaining({
        ...getApolloAuthContext(AUTH_MODE_USER),
        awaitRefetchQueries: true,
        refetchQueries: ['NewsItems'],
        variables: { id: 'news-1' }
      })
    );
    expect(mockUseMutation).toHaveBeenNthCalledWith(
      3,
      DELETE_POINT_OF_INTEREST,
      expect.objectContaining({
        ...getApolloAuthContext(AUTH_MODE_USER),
        variables: { id: 'poi-1' }
      })
    );
  });

  it.each([
    [PointOfInterest, DELETE_POINT_OF_INTEREST],
    [NewsItem, DELETE_NEWS_ITEM],
    [EventRecord, DELETE_EVENT_RECORD],
    [NoticeboardDetail, DELETE_GENERIC_ITEM]
  ])(
    'invalidates loaded overview rows before returning after successful deletion (%#)',
    async (Component, mutation) => {
      const emit = jest.spyOn(DeviceEventEmitter, 'emit');
      const goBack = jest.fn(() => {
        expect(emit).toHaveBeenCalledWith(DETAIL_REFRESH_EVENT);
      });
      try {
        await renderComponent(
          <Component
            data={{ id: 'deleted' }}
            navigation={{ ...navigation, goBack }}
            route={route}
          />
        );
        expect(emit).not.toHaveBeenCalledWith(DETAIL_REFRESH_EVENT);
        const options = mockUseMutation.mock.calls.find(([query]) => query === mutation)[1];
        act(() => options.onCompleted());
        expect(emit).toHaveBeenCalledTimes(1);
        expect(goBack).toHaveBeenCalledTimes(1);
      } finally {
        emit.mockRestore();
      }
    }
  );

  it.each(['Home', 'Voucher'])(
    'enables direct KT coupon opening on the shared POI detail from %s',
    async (rootRouteName) => {
      const coupons = [{ id: 'imported-1' }, { id: 'ordinary-1' }];
      parseListItemsFromQuery.mockReturnValueOnce(coupons);

      await renderComponent(
        <PointOfInterest
          data={{ id: 'poi-kt', title: 'KT partner', vouchers: coupons }}
          navigation={navigation}
          route={{ params: { rootRouteName } }}
        />
      );

      expect(mockVoucherListItem).toHaveBeenCalledTimes(coupons.length);
      coupons.forEach((item) => {
        expect(mockVoucherListItem).toHaveBeenCalledWith(
          expect.objectContaining({ item, navigation, openKlimaTalerOffer: true })
        );
      });
    }
  );

  it('passes user auth context only to noticeboard conversation hooks', async () => {
    await renderComponent(
      <NoticeboardDetail
        data={{
          id: 'notice-1',
          categories: [],
          contacts: [],
          contentBlocks: [],
          genericType: 'Offer',
          mediaContents: [],
          memberId: 'member-1',
          payload: {}
        }}
        fetchPolicy="network-only"
        navigation={navigation}
        refetch={jest.fn()}
        route={route}
      />
    );

    expect(mockUseMutation).toHaveBeenCalledWith(
      DELETE_GENERIC_ITEM,
      expect.objectContaining({
        ...getApolloAuthContext(AUTH_MODE_USER),
        variables: { id: 'notice-1' }
      })
    );
    expect(mockUseQuery).toHaveBeenNthCalledWith(
      1,
      'query:genericItems',
      expect.objectContaining({
        fetchPolicy: 'network-only',
        skip: false,
        variables: {
          memberId: 'member-1'
        }
      })
    );
    expect(mockUseQuery).toHaveBeenNthCalledWith(
      2,
      'query:getConversations',
      expect.objectContaining({
        ...getApolloAuthContext(AUTH_MODE_USER),
        variables: {
          conversationableId: 'notice-1',
          conversationableType: 'GenericItem'
        }
      })
    );
  });

  it('keeps the public noticeboard member lookup available without a profile session', async () => {
    mockUseProfileContext.mockReturnValue({
      currentUserData: null,
      isLoading: false,
      isLoggedIn: false
    });

    await renderComponent(
      <NoticeboardDetail
        data={{
          id: 'notice-2',
          categories: [],
          contacts: [],
          contentBlocks: [],
          genericType: 'Offer',
          mediaContents: [],
          memberId: 'member-2',
          payload: {}
        }}
        fetchPolicy="network-only"
        navigation={navigation}
        refetch={jest.fn()}
        route={route}
      />
    );

    expect(mockUseQuery).toHaveBeenNthCalledWith(
      1,
      'query:genericItems',
      expect.objectContaining({
        fetchPolicy: 'network-only',
        skip: false,
        variables: {
          memberId: 'member-2'
        }
      })
    );
    expect(mockUseQuery).toHaveBeenNthCalledWith(
      2,
      'query:getConversations',
      expect.objectContaining({
        ...getApolloAuthContext(AUTH_MODE_USER),
        skip: true,
        variables: {
          conversationableId: 'notice-2',
          conversationableType: 'GenericItem'
        }
      })
    );
  });
});
