import { render } from '@testing-library/react-native';
import React from 'react';

import { HomeButtons } from '../../src/components/HomeButtons';
import DrawerNavigatorItems from '../../src/navigation/DrawerNavigatorItems';

const mockItems = [{ title: 'Intern', visibility: { enabled: false } }, { title: 'Kontakt' }];
const mockUseStaticContent = jest.fn();

jest.mock('expo-router/react-navigation', () => ({ useNavigation: () => ({}) }));
jest.mock('../../src/hooks', () => ({
  useHomeRefresh: jest.fn(),
  useStaticContent: () => mockUseStaticContent()
}));
jest.mock('../../src/helpers', () => ({ navigateToRoute: jest.fn() }));
jest.mock('../../src/config', () => ({
  normalize: (size: number) => size,
  texts: {
    homeTitles: { buttons: 'Dienste' },
    screenTitles: { settings: 'Einstellungen', appSettings: 'App-Einstellungen' }
  }
}));
jest.mock('../../src/components', () => {
  const { Text, View } = jest.requireActual('react-native');
  return { BoldText: Text, Wrapper: View, WrapperHorizontal: View };
});
jest.mock('../../src/components/Wrapper', () => ({
  Wrapper: jest.requireActual('react-native').View
}));
jest.mock('../../src/components/Button', () => {
  const { Text } = jest.requireActual('react-native');
  return { Button: ({ title }: { title: string }) => <Text>{title}</Text> };
});
jest.mock('../../src/components/SectionHeader', () => {
  const { Text } = jest.requireActual('react-native');
  return { SectionHeader: ({ title }: { title: string }) => <Text>{title}</Text> };
});
jest.mock('../../src/navigation/DrawerNavigatorItem', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    DrawerNavigatorItem: ({
      itemInfo
    }: {
      itemInfo: { params: { title: string }; label?: string };
    }) => <Text>{itemInfo.label ?? itemInfo.params.title}</Text>
  };
});

it('keeps the settings shortcut when drawer entries are hidden', () => {
  const drawerRoutes = Object.fromEntries(mockItems.map((item) => [item.title, { params: item }]));
  const menu = render(
    <DrawerNavigatorItems drawerRoutes={drawerRoutes} navigation={{}} state={{}} />
  );
  expect(menu.queryByText('Intern')).toBeNull();
  expect(menu.getByText('Kontakt')).toBeTruthy();
  expect(menu.getByText('App-Einstellungen')).toBeTruthy();
});

it('removes the home button heading when the last button becomes hidden', () => {
  mockUseStaticContent.mockReturnValue({ data: mockItems });
  const tree = render(<HomeButtons publicJsonFile="homeButtons" />);
  expect(tree.queryByText('Intern')).toBeNull();
  expect(tree.getByText('Kontakt')).toBeTruthy();
  expect(tree.getByText('Dienste')).toBeTruthy();
  mockUseStaticContent.mockReturnValue({ data: [mockItems[0]] });
  tree.rerender(<HomeButtons publicJsonFile="homeButtons" />);
  expect(tree.toJSON()).toBeNull();
});
