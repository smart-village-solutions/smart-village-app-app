import { act, renderHook } from '@testing-library/react-native';
import React, { useContext } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';

import appJson from '../../app.json';
import { SettingsContext, SettingsProvider } from '../../src/SettingsProvider';
import { createSettingsWriter } from '../../src/helpers/globalSettings';
import { storageHelper } from '../../src/helpers/storageHelper';
import { HOME_MANUAL_REFRESH_EVENT, HOME_REFRESH_EVENT } from '../../src/hooks/HomeRefresh';
import { useRemoteConfiguration } from '../../src/hooks/useRemoteConfiguration';
import { RefreshPolicy, refreshPolicy } from '../../src/jsonValidation/globalSettings';

const mockAuth = jest.fn();
jest.mock('../../src/auth', () => ({ auth: () => mockAuth() }));
const mockClient = { query: jest.fn() };
jest.mock('react-apollo', () => ({ useApolloClient: () => mockClient }));
jest.mock('../../src/queries', () => ({ QUERY_TYPES: {} }));

const payload = (content: unknown) => ({ data: { publicJsonFile: { content } } });
const manual = () => DeviceEventEmitter.emit(HOME_MANUAL_REFRESH_EVENT);
const all = { refreshOnAppForeground: true, refreshOnHomeRefresh: true, refreshIntervalMinutes: 2 };
const setup = (policy?: RefreshPolicy, online = true) => {
  const persist = jest.fn(async () => undefined);
  const publish = jest.fn();
  const { applyRemoteSettings } = createSettingsWriter({ widgets: ['weather'] }, persist, publish);
  const tree = renderHook(
    (config: { policy?: RefreshPolicy; online: boolean }) =>
      useRemoteConfiguration(config.policy, config.online, applyRemoteSettings),
    { initialProps: { policy, online } }
  );
  return { ...tree, persist, publish };
};

describe('useRemoteConfiguration', () => {
  const originalState = AppState.currentState;
  beforeEach(() => {
    AppState.currentState = 'active';
    jest.spyOn(AppState, 'addEventListener').mockClear().mockReturnValue({ remove: jest.fn() });
    jest.useFakeTimers();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockAuth.mockReset().mockResolvedValue(undefined);
    mockClient.query.mockReset().mockResolvedValue(payload({ widgets: ['survey'] }));
  });
  afterEach(() => {
    AppState.currentState = originalState;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('creates no listener, interval or query by default', () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const interval = jest.spyOn(global, 'setInterval');
    const tree = setup();
    manual();
    tree.rerender({ policy: undefined, online: false });
    tree.rerender({ policy: undefined, online: true });
    expect(mockAuth).not.toHaveBeenCalled();
    expect(listen).not.toHaveBeenCalled();
    expect(interval).not.toHaveBeenCalled();
    expect(mockClient.query).not.toHaveBeenCalled();
    tree.unmount();
  });

  it('publishes through SettingsProvider and stops when the server disables refresh', async () => {
    const initial = { settings: { remoteConfiguration: all }, waste: { streetId: 13 } };
    const persist = jest.spyOn(storageHelper, 'setGlobalSettings').mockResolvedValue(undefined);
    const update = { settings: { remoteConfiguration: {} }, widgets: ['event'] };
    mockClient.query.mockResolvedValueOnce(payload(update));
    const tree = renderHook(
      () => {
        const { globalSettings, applyRemoteSettings } = useContext(SettingsContext);
        useRemoteConfiguration(refreshPolicy(globalSettings), true, applyRemoteSettings);
        return globalSettings;
      },
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <SettingsProvider
            initialGlobalSettings={initial}
            initialListTypesSettings={{}}
            initialLocationSettings={{}}
            initialConversationSettings={{}}
          >
            {children}
          </SettingsProvider>
        )
      }
    );
    await act(async () => manual());
    expect(tree.result.current).toEqual({ ...initial, ...update });
    expect(persist).toHaveBeenCalledWith(tree.result.current);
    manual();
    jest.advanceTimersByTime(120000);
    expect(mockClient.query).toHaveBeenCalledTimes(1);
    tree.unmount();
  });

  it('ignores mount and focus events and coalesces concurrent pulls', async () => {
    const tree = setup({ refreshOnHomeRefresh: true });
    DeviceEventEmitter.emit(HOME_REFRESH_EVENT);
    expect(mockClient.query).not.toHaveBeenCalled();
    await act(async () => {
      manual();
      manual();
    });
    expect(mockClient.query).toHaveBeenCalledTimes(1);
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: { name: 'globalSettings', version: appJson.expo.version },
        fetchPolicy: 'no-cache'
      })
    );
    expect(tree.publish).toHaveBeenCalledWith({ widgets: ['survey'] });
    tree.unmount();
    manual();
    expect(mockClient.query).toHaveBeenCalledTimes(1);
  });

  it('pauses in background, resumes only once and follows changed intervals', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const tree = setup(all);
    const change = listen.mock.calls[0][1] as (status: string) => void;
    await act(async () => {
      jest.advanceTimersByTime(120000);
    });
    expect(mockClient.query).toHaveBeenCalledTimes(1);
    change('background');
    manual();
    jest.advanceTimersByTime(240000);
    expect(mockClient.query).toHaveBeenCalledTimes(1);
    await act(async () => {
      change('active');
      change('active');
    });
    expect(mockClient.query).toHaveBeenCalledTimes(2);
    tree.rerender({ policy: { refreshIntervalMinutes: 1 }, online: true });
    await act(async () => {
      manual();
      jest.advanceTimersByTime(60000);
    });
    expect(mockClient.query).toHaveBeenCalledTimes(3);
    tree.rerender({ policy: undefined, online: true });
    jest.advanceTimersByTime(120000);
    manual();
    expect(mockClient.query).toHaveBeenCalledTimes(3);
    tree.unmount();
  });

  it('waits for reconnect authentication and ignores it if the connection drops again', async () => {
    let finish!: () => void;
    mockAuth.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      })
    );
    const tree = setup(all, false);
    tree.rerender({ policy: all, online: true });
    manual();
    expect(mockAuth).toHaveBeenCalledTimes(1);
    expect(mockClient.query).not.toHaveBeenCalled();
    tree.rerender({ policy: all, online: false });
    await act(async () => finish());
    expect(mockClient.query).not.toHaveBeenCalled();
    await act(async () => {
      tree.rerender({ policy: all, online: true });
    });
    expect(mockAuth).toHaveBeenCalledTimes(2);
    expect(mockClient.query).toHaveBeenCalledTimes(1);
    tree.unmount();
  });

  it('retries failed authentication before refreshing and keeps the last settings', async () => {
    mockAuth.mockRejectedValueOnce(new Error('offline'));
    const tree = setup(all, false);
    await act(async () => {
      tree.rerender({ policy: all, online: true });
    });
    expect(mockClient.query).not.toHaveBeenCalled();
    expect(tree.persist).not.toHaveBeenCalled();
    await act(async () => manual());
    expect(mockAuth).toHaveBeenCalledTimes(2);
    expect(tree.publish).toHaveBeenCalledWith({ widgets: ['survey'] });
    tree.unmount();
  });

  it('keeps reconnect authentication after runtime refresh is switched off', async () => {
    const tree = setup(all);
    tree.rerender({ policy: undefined, online: true });
    tree.rerender({ policy: undefined, online: false });
    await act(async () => {
      tree.rerender({ policy: undefined, online: true });
    });
    expect(mockAuth).toHaveBeenCalledTimes(1);
    expect(mockClient.query).not.toHaveBeenCalled();
    tree.unmount();
  });

  it('discards late responses and rechecks on reconnect', async () => {
    let resolve!: (result: unknown) => void;
    mockClient.query.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    );
    const tree = setup(all);
    manual();
    tree.rerender({ policy: all, online: false });
    manual();
    expect(mockClient.query).toHaveBeenCalledTimes(1);
    expect(mockClient.query.mock.calls[0][0].context.fetchOptions.signal.aborted).toBe(true);
    await act(async () => {
      tree.rerender({ policy: all, online: true });
    });
    await act(async () => {
      resolve(payload({ widgets: ['old'] }));
    });
    expect(tree.persist).toHaveBeenCalledTimes(1);
    expect(tree.publish).toHaveBeenCalledWith({ widgets: ['survey'] });
    tree.unmount();
  });

  it('preserves the last valid copy on transport, GraphQL and validation errors', async () => {
    const tree = setup(all);
    mockClient.query
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ...payload({ widgets: [] }), errors: [{ message: 'error' }] })
      .mockResolvedValueOnce(payload({ homeScreenConfig: [null] }));
    for (let i = 0; i < 3; i++) await act(async () => manual());
    expect(tree.persist).not.toHaveBeenCalled();
    expect(tree.publish).not.toHaveBeenCalled();
    await act(async () => manual());
    expect(tree.publish).toHaveBeenCalledTimes(1);
    tree.unmount();
  });
});
