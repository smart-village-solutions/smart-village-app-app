import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { WasteReminderRuntime } from '../src/WasteReminderRuntime';
import { getNotificationNavigationTarget, getPushNotificationNavigationData } from '../src/helpers';
import { navigateToNotificationTarget } from '../src/helpers/notificationNavigationHelper';
import { usePushNotifications, useWasteReminderSync } from '../src/hooks';
import { SettingsContext, initialContext } from '../src/SettingsProvider';

jest.mock('../src/helpers', () => ({
  getNotificationNavigationTarget: jest.fn(),
  getPushNotificationNavigationData: jest.fn()
}));

jest.mock('../src/helpers/notificationNavigationHelper', () => ({
  navigateToNotificationTarget: jest.fn()
}));

jest.mock('../src/hooks', () => ({
  usePushNotifications: jest.fn(),
  useWasteReminderSync: jest.fn()
}));

const navigationTarget = {
  name: 'WasteCollection',
  params: { title: 'Abfallkalender' }
};

const settingsValue = (
  navigation: string,
  pushNotifications: boolean,
  giftSeriesEnabled = false
) => ({
  ...initialContext,
  globalSettings: {
    ...initialContext.globalSettings,
    navigation,
    settings: {
      ...initialContext.globalSettings.settings,
      pushNotifications,
      giftSeries: { enabled: giftSeriesEnabled }
    }
  }
});

const runtime = (navigation: string, pushNotifications: boolean, giftSeriesEnabled = false) => (
  <SettingsContext.Provider value={settingsValue(navigation, pushNotifications, giftSeriesEnabled)}>
    <WasteReminderRuntime />
  </SettingsContext.Provider>
);

describe('WasteReminderRuntime', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getPushNotificationNavigationData as jest.Mock).mockReturnValue(undefined);
  });

  it('installs reminder hooks and forwards recognized notification interactions', () => {
    (getNotificationNavigationTarget as jest.Mock).mockReturnValue(navigationTarget);

    act(() => {
      renderer.create(runtime('drawer', true));
    });

    expect(useWasteReminderSync).toHaveBeenCalledTimes(1);
    expect(usePushNotifications).toHaveBeenCalledWith(
      undefined,
      expect.any(Function),
      undefined,
      true,
      false,
      false
    );

    const interactionHandler = (usePushNotifications as jest.Mock).mock.calls[0][1];
    const data = { id: 'waste-1', query_type: 'wasteAddress' };

    act(() => {
      interactionHandler({ notification: { request: { content: { data } } } });
    });

    expect(getNotificationNavigationTarget).toHaveBeenCalledWith(data);
    expect(navigateToNotificationTarget).toHaveBeenCalledWith({
      navigationTarget,
      navigationType: 'drawer'
    });
  });

  it('normalizes Android cold-start payloads before resolving their navigation target', () => {
    const normalizedData = { id: 'news-1', query_type: 'NewsItem' };
    (getPushNotificationNavigationData as jest.Mock).mockReturnValue({ data: normalizedData });
    (getNotificationNavigationTarget as jest.Mock).mockReturnValue(navigationTarget);

    act(() => {
      renderer.create(runtime('tab', true));
    });

    const interactionHandler = (usePushNotifications as jest.Mock).mock.calls[0][1];
    const response = {
      notification: {
        request: { content: { body: JSON.stringify(normalizedData), data: {} } }
      }
    };

    expect(interactionHandler(response)).toBe(true);
    expect(getPushNotificationNavigationData).toHaveBeenCalledWith(response);
    expect(getNotificationNavigationTarget).toHaveBeenCalledWith(normalizedData);
  });

  it('ignores unknown data and uses rerendered navigation and push settings', () => {
    (getNotificationNavigationTarget as jest.Mock)
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce(navigationTarget);

    let testRenderer: renderer.ReactTestRenderer;
    act(() => {
      testRenderer = renderer.create(runtime('drawer', true));
    });

    const initialInteractionHandler = (usePushNotifications as jest.Mock).mock.calls[0][1];
    act(() => {
      initialInteractionHandler({ notification: { request: { content: { data: {} } } } });
    });

    expect(navigateToNotificationTarget).not.toHaveBeenCalled();

    act(() => {
      testRenderer.update(runtime('tab', false, true));
    });

    expect(usePushNotifications).toHaveBeenLastCalledWith(
      undefined,
      expect.any(Function),
      undefined,
      false,
      false,
      true
    );

    const currentInteractionHandler = (usePushNotifications as jest.Mock).mock.calls.at(-1)[1];
    act(() => {
      currentInteractionHandler({ notification: { request: { content: { data: {} } } } });
    });

    expect(navigateToNotificationTarget).toHaveBeenCalledWith({
      navigationTarget,
      navigationType: 'tab'
    });
  });
});
