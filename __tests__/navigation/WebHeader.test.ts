import { defaultStackConfig } from '../../src/config/navigation/defaultStackConfig';
import { ScreenName } from '../../src/types/Navigation';

jest.mock('../../src/components', () => ({}));
jest.mock('../../src/screens', () => ({}));
jest.mock('../../src/screens/BUS', () => ({}));
jest.mock('../../src/screens/TilesScreen', () => ({ getTilesScreen: jest.fn() }));
jest.mock('../../src/queries', () => ({ QUERY_TYPES: { SUE: {} } }));
jest.mock('../../src/types', () => jest.requireActual('../../src/types/Navigation'));
jest.mock('../../src/navigation/screenOptions', () => ({
  getScreenOptions: (options: object) => options
}));

it.each([true, false])('keeps sharing out of Web headers with drawer = %s', (isDrawer) => {
  const stack = defaultStackConfig({
    initialParams: { shareContent: { message: 'From a widget or carousel' } },
    initialRouteName: ScreenName.Web,
    isDrawer
  });
  const options = (name: ScreenName) => {
    const screen = stack.screenConfigs.find(({ routeName }) => routeName === name);
    expect(screen).toBeDefined();
    return screen?.screenOptions ?? stack.screenOptions;
  };

  expect(options(ScreenName.Web)).toMatchObject({ withDrawer: isDrawer });
  expect(options(ScreenName.Web)).not.toHaveProperty('withShare', true);
  expect(options(ScreenName.BusDetail)).toMatchObject({ withShare: true });
});
