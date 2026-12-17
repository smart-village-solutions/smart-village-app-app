import React from 'react';
import renderer from 'react-test-renderer';

import { AccessibilityContext } from '../src/AccessibilityProvider';
import { ConfigurationsProvider } from '../src/ConfigurationsProvider';
import { SettingsContext, initialContext } from '../src/SettingsProvider';

const mockApolloUseQuery = jest.fn();
const mockReactQueryUseQuery = jest.fn();
const mockSetConfigurations = jest.fn();
const mockFetchSueConfiguration = jest.fn();
const mockUseHomeRefresh = jest.fn();
const mockUseStaticContent = jest.fn();

jest.mock('react-apollo', () => ({
  useQuery: (...args) => mockApolloUseQuery(...args)
}));

jest.mock('react-query', () => ({
  useQuery: (...args) => mockReactQueryUseQuery(...args)
}));

jest.mock('../src/helpers', () => ({
  hasSueApiConfiguration: jest.requireActual('../src/helpers/sueHelper').hasSueApiConfiguration,
  resolveAppDesignSystem: jest.requireActual('../src/helpers/appDesignSystemHelper')
    .resolveAppDesignSystem,
  resolveGrayscaleConfiguration: jest.requireActual('../src/helpers/themeHelper')
    .resolveGrayscaleConfiguration,
  storageHelper: {
    setConfigurations: (...args) => mockSetConfigurations(...args)
  }
}));

jest.mock('../src/hooks', () => ({
  useHomeRefresh: (...args) => mockUseHomeRefresh(...args),
  useStaticContent: (...args) => mockUseStaticContent(...args)
}));

jest.mock('../src/queries', () => ({
  QUERY_TYPES: {
    RESOURCE_FILTERS: 'resource-filters',
    SUE: {
      CONFIGURATIONS: 'sue-configurations'
    }
  },
  getQuery: (query: string) =>
    query === 'sue-configurations' ? mockFetchSueConfiguration : jest.fn()
}));

const renderProvider = (
  sueSettings = {},
  { appDesignSystem = {}, isGrayscaleEnabled = false } = {}
) => {
  let testRenderer;

  renderer.act(() => {
    testRenderer = renderer.create(
      <SettingsContext.Provider
        value={{
          ...initialContext,
          globalSettings: {
            ...initialContext.globalSettings,
            appDesignSystem,
            settings: {
              sue: sueSettings
            }
          }
        }}
      >
        <AccessibilityContext.Provider value={{ isGrayscaleEnabled } as never}>
          <ConfigurationsProvider>
            <></>
          </ConfigurationsProvider>
        </AccessibilityContext.Provider>
      </SettingsContext.Provider>
    );
  });

  return testRenderer;
};

describe('ConfigurationsProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockApolloUseQuery.mockReturnValue({
      data: {
        resourceFilters: []
      }
    });

    mockUseHomeRefresh.mockImplementation(() => undefined);
    mockReactQueryUseQuery.mockReturnValue({ data: undefined, refetch: jest.fn() });
    mockUseStaticContent.mockReturnValue({ data: undefined, refetch: jest.fn() });
  });

  it('uses tenant settings before the first configuration cache write', () => {
    const apiConfig = { apiKey: 'fixture', serverUrl: 'https://example.com' };
    mockReactQueryUseQuery.mockImplementationOnce((_, query, { enabled }) => {
      expect(enabled).toBe(true);
      expect(mockSetConfigurations).not.toHaveBeenCalled();
      query();
      return {};
    });

    renderProvider({ apiConfig });
    expect(mockFetchSueConfiguration).toHaveBeenCalledWith(apiConfig);
  });

  it('skips the SUE request when only display settings are configured', () => {
    renderProvider({ showInternalPendingStatus: false });
    expect(mockReactQueryUseQuery.mock.calls[0][2].enabled).toBe(false);
  });

  it('converts configured design-system colors while grayscale mode is enabled', () => {
    renderProvider(
      {},
      {
        appDesignSystem: {
          widgets: {
            fontStyle: { color: '#C44D36' }
          }
        },
        isGrayscaleEnabled: true
      }
    );

    expect(mockSetConfigurations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        appDesignSystem: expect.objectContaining({
          widgets: expect.objectContaining({
            fontStyle: { color: expect.stringMatching(/^rgb\((\d+), \1, \1\)$/) }
          })
        })
      })
    );
  });

  it('refetches SUE configuration on home refresh when base apiConfig is complete and whichApi is invalid', async () => {
    const refetchSueConfig = jest.fn().mockResolvedValue(undefined);
    const refetchSueProgress = jest.fn().mockResolvedValue(undefined);

    mockReactQueryUseQuery.mockReturnValue({
      data: undefined,
      refetch: refetchSueConfig
    });

    mockUseStaticContent.mockReturnValue({
      data: undefined,
      refetch: refetchSueProgress
    });

    renderProvider({
      apiConfig: {
        whichApi: 'typoed-api',
        apiKey: 'base-api-key',
        serverUrl: 'https://example.com'
      }
    });

    const onRefresh = mockUseHomeRefresh.mock.calls[0][0];

    await renderer.act(async () => {
      await onRefresh();
    });

    expect(refetchSueConfig).toHaveBeenCalledTimes(1);
    expect(refetchSueProgress).toHaveBeenCalledTimes(1);
  });
});
