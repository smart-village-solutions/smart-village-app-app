jest.mock('react-apollo', () => ({
  useQuery: jest.fn()
}));

jest.mock('../../src/hooks/TimeHooks', () => ({
  useRefreshTime: jest.fn()
}));

jest.mock('../../src/helpers', () => ({
  graphqlFetchPolicy: jest.fn()
}));

jest.mock('../../src/queries', () => ({
  QUERY_TYPES: {
    PUBLIC_HTML_FILE: 'PUBLIC_HTML_FILE',
    PUBLIC_JSON_FILE: 'PUBLIC_JSON_FILE'
  },
  getQuery: jest.fn()
}));

import { NavigationContext } from 'expo-router/react-navigation';
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { useQuery } from 'react-apollo';

import { clearIssues, getIssues } from '../../src/jsonValidation/remote/diagnostics';
import { graphqlFetchPolicy } from '../../src/helpers';
import { NetworkContext } from '../../src/NetworkProvider';
import { initialContext, SettingsContext } from '../../src/SettingsProvider';
import { getQuery } from '../../src/queries';
import { useRefreshTime } from '../../src/hooks/TimeHooks';
import { useStaticContent } from '../../src/hooks/staticContent';

const mockedUseQuery = jest.mocked(useQuery);
const mockedUseRefreshTime = jest.mocked(useRefreshTime);
const mockedGraphqlFetchPolicy = jest.mocked(graphqlFetchPolicy);
const mockedGetQuery = jest.mocked(getQuery);

const parseFromJson = (json: unknown) => json;

let latestResult:
  | {
      data?: unknown;
      error: boolean;
      loading: boolean;
      refetch: () => Promise<unknown>;
    }
  | undefined;

const Probe = ({
  onResult,
  ...props
}: {
  name: string;
  onResult: (result: typeof latestResult) => void;
  parseFromJson: (json: unknown) => unknown;
  type: 'json';
}) => {
  const result = useStaticContent(props);

  React.useEffect(() => {
    onResult(result);
  }, [onResult, result]);

  return null;
};

describe('useStaticContent', () => {
  beforeEach(() => {
    clearIssues();
    latestResult = undefined;
    mockedUseRefreshTime.mockReturnValue(1);
    mockedGraphqlFetchPolicy.mockReturnValue('network-only');
    mockedGetQuery.mockReturnValue('QUERY');
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    { managed: false, partial: false },
    { managed: true, partial: false },
    { managed: true, partial: true }
  ])('validates cached JSON with managed=$managed and partial=$partial', ({ managed, partial }) => {
    const content = [{ ...(partial && { title: 'Rathaus' }), visibility: { weekdays: [8] } }];
    mockedUseQuery.mockReturnValue({
      data: { publicJsonFile: { content } },
      loading: false,
      refetch: jest.fn()
    } as unknown as ReturnType<typeof useQuery>);
    const settings = managed ? { remoteConfiguration: { refreshOnHomeRefresh: true } } : {};
    const value = {
      ...initialContext,
      globalSettings: { ...initialContext.globalSettings, settings }
    };
    act(() => {
      renderer.create(
        <SettingsContext.Provider value={value}>
          <Probe
            name="homeService"
            type="json"
            parseFromJson={parseFromJson}
            onResult={(result) => {
              latestResult = result;
            }}
          />
        </SettingsContext.Provider>
      );
    });
    expect(latestResult?.error).toBe(managed && !partial);
    const expected = partial ? [{ title: 'Rathaus' }] : undefined;
    expect(latestResult?.data).toEqual(managed ? expected : content);
    const context = mockedUseQuery.mock.calls[0][1]?.context;
    expect(!!context?.validatePublicJson).toBe(managed);
    expect(getIssues()).toContainEqual(
      expect.objectContaining({
        path: 'homeService[0].visibility',
        fallback: managed ? 'default' : 'observed'
      })
    );
  });

  it('recomputes parse errors when loading changes without changing data identity', () => {
    const sharedData = {
      publicJsonFile: {
        content: null
      }
    };
    const refetch = jest.fn();

    mockedUseQuery
      .mockReturnValueOnce({
        data: sharedData,
        error: undefined,
        loading: true,
        refetch
      })
      .mockReturnValueOnce({
        data: sharedData,
        error: undefined,
        loading: false,
        refetch
      });

    let tree: renderer.ReactTestRenderer;

    act(() => {
      tree = renderer.create(
        <NetworkContext.Provider value={{ isConnected: true, isMainserverUp: true }}>
          <Probe
            name="bus-top10"
            type="json"
            parseFromJson={parseFromJson}
            onResult={(result) => {
              latestResult = result;
            }}
          />
        </NetworkContext.Provider>
      );
    });

    expect(latestResult?.error).toBe(false);
    expect(latestResult?.loading).toBe(true);

    act(() => {
      tree.update(
        <NetworkContext.Provider value={{ isConnected: true, isMainserverUp: true }}>
          <Probe
            name="bus-top10"
            type="json"
            parseFromJson={parseFromJson}
            onResult={(result) => {
              latestResult = result;
            }}
          />
        </NetworkContext.Provider>
      );
    });

    expect(latestResult?.error).toBe(true);
    expect(latestResult?.loading).toBe(false);
  });
});

it('scopes diagnostics to focused consumers, including custom file names and cached results', () => {
  clearIssues();
  mockedUseRefreshTime.mockReturnValue(1);
  const events = new Map<string, () => void>();
  let focused = false;
  const navigation = {
    isFocused: () => focused,
    addListener: (name: string, cb: () => void) => {
      events.set(name, cb);
      return () => {
        events.delete(name);
      };
    }
  } as unknown as React.ContextType<typeof NavigationContext>;
  const content = [{ title: 'Rathaus', isVisible: 'false' }];
  mockedUseQuery.mockReturnValue({
    data: { publicJsonFile: { content } },
    loading: false
  } as unknown as ReturnType<typeof useQuery>);
  const Screen = ({ skip = false }) => {
    const result = useStaticContent({
      type: 'json',
      name: 'stadtMenü',
      configKind: 'homeService',
      skip
    });
    expect(result.data).toEqual(content);
    return null;
  };
  const render = (skip = false) => (
    <NavigationContext.Provider value={navigation}>
      <Screen skip={skip} />
    </NavigationContext.Provider>
  );
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(render());
  });
  expect(getIssues()).toEqual([]);
  act(() => {
    focused = true;
    events.get('focus')?.();
  });
  expect(getIssues()).toEqual([
    expect.objectContaining({ path: 'stadtMenü[0].isVisible', fallback: 'observed' })
  ]);
  act(() => {
    focused = false;
    events.get('blur')?.();
  });
  expect(getIssues()).toEqual([]);
  act(() => {
    focused = true;
    events.get('focus')?.();
  });
  expect(getIssues()).toHaveLength(1);
  act(() => tree.update(render(true)));
  expect(getIssues()).toEqual([]);
  expect(events.size).toBe(0);
  act(() => tree.unmount());
});

it('reports parser and HTML type errors without exposing values or treating missing files as errors', () => {
  clearIssues();
  mockedUseRefreshTime.mockReturnValue(1);
  const Screen = ({ html = false }) => {
    useStaticContent(
      html
        ? { name: 'impressum', type: 'html' }
        : {
            name: 'custom',
            type: 'json',
            parseFromJson: () => {
              throw new Error('secret');
            }
          }
    );
    return null;
  };
  const setup = (data: unknown) =>
    mockedUseQuery.mockReturnValue({ data, loading: false } as unknown as ReturnType<
      typeof useQuery
    >);
  setup({ publicJsonFile: { content: { key: 'secret' } } });
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<Screen />);
  });
  expect(getIssues()).toEqual([
    expect.objectContaining({ path: 'custom', expected: 'parseable JSON' })
  ]);
  expect(JSON.stringify(getIssues())).not.toContain('secret');
  setup({ publicHtmlFile: { content: 42 } });
  act(() => tree.update(<Screen html />));
  expect(getIssues()).toEqual([expect.objectContaining({ path: 'impressum', expected: 'string' })]);
  setup({ publicHtmlFile: null });
  act(() => tree.update(<Screen html />));
  expect(getIssues()).toEqual([]);
  act(() => tree.unmount());
});
