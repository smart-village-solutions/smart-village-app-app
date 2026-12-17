import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { QueryClient, QueryClientProvider } from 'react-query';

import { getQuery } from '../../src/queries';
import { SueDetailScreen } from '../../src/screens/SUE/SueDetailScreen';

jest.mock('@react-navigation/bottom-tabs', () => ({ useBottomTabBarHeight: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 })
}));
jest.mock('../../src/ConfigurationsProvider', () => ({
  ConfigurationsContext: jest.requireActual('react').createContext({})
}));
jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: jest.requireActual('react').createContext({ isConnected: true })
}));
jest.mock('../../src/ReadAloudAvailabilityProvider', () => ({
  useReadAloudScrollContentContainerStyle: () => undefined
}));
jest.mock('../../src/components', () => {
  const { Text, View, Button } = jest.requireActual('react-native');
  return {
    BoldText: Text,
    Button,
    EmptyMessage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
      <View>
        <Text>{title}</Text>
        {children}
      </View>
    ),
    ImageSection: () => null,
    LoadingContainer: View,
    SafeAreaViewFlex: View,
    Wrapper: View,
    WrapperHorizontal: View
  };
});
jest.mock('../../src/config', () => ({
  device: { width: 300 },
  normalize: (value: number) => value,
  texts: {
    empty: { content: 'Keine Inhalte' },
    sue: { detailLoadFailed: 'Meldung nicht geladen', retryDetail: 'Erneut versuchen' }
  }
}));
jest.mock('../../src/helpers', () => ({ readFromStore: jest.fn(async () => null) }));
jest.mock('../../src/hooks/useTheme', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('../../src/hooks/useThemeStyles', () => ({ useThemeStyles: () => ({}) }));
jest.mock('../../src/queries', () => ({
  getQuery: jest.fn(),
  QUERY_TYPES: {
    SUE: {
      REQUESTS_WITH_SERVICE_REQUEST_ID: 'requestsWithServiceRequestId',
      MY_REQUEST_WITH_SERVICE_REQUEST_ID: 'myRequestWithServiceRequestId'
    }
  }
}));
jest.mock('../../src/types', () => ({ ScreenName: { Detail: 'Detail' } }));

const renderReport = (lookup: jest.Mock) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  jest.mocked(getQuery).mockReturnValue(lookup);
  const screen = render(
    <QueryClientProvider client={client}>
      <SueDetailScreen
        navigation={{} as never}
        route={{ params: { queryVariables: { id: 123 } } } as never}
      />
    </QueryClientProvider>
  );
  return { ...screen, client };
};

it('retries a failed public lookup without leaving the report screen', async () => {
  const lookup = jest.fn().mockRejectedValueOnce(new Error('HTTP 503')).mockResolvedValueOnce({
    serviceRequestId: 123,
    title: 'Testmeldung'
  });
  const logger = jest.spyOn(console, 'error').mockImplementation(() => {});
  const screen = renderReport(lookup);

  try {
    await screen.findByText('Meldung nicht geladen');
    fireEvent.press(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('#123 Testmeldung')).toBeTruthy();
    expect(lookup).toHaveBeenCalledTimes(2);
  } finally {
    screen.unmount();
    screen.client.clear();
    logger.mockRestore();
  }
});

it('shows the empty state for a definitively missing report', async () => {
  const screen = renderReport(jest.fn().mockResolvedValue(null));

  try {
    expect(await screen.findByText('Keine Inhalte')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
  } finally {
    screen.unmount();
    screen.client.clear();
  }
});
