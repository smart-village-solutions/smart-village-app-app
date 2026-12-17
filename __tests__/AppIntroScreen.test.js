/* eslint-disable @typescript-eslint/no-var-requires */
import React from 'react';
import { Alert, TouchableOpacity } from 'react-native';
import AppIntroSlider from 'react-native-app-intro-slider';
import renderer from 'react-test-renderer';

const mockUseStaticContent = jest.fn();
jest.mock('../src/components', () => {
  const ReactLocal = require('react');
  const Stub = ({ children, ...props }) => ReactLocal.createElement('mock-view', props, children);

  return {
    AppStatusBar: Stub,
    BoldText: Stub,
    Checkbox: (props) => ReactLocal.createElement('mock-checkbox', props),
    Image: Stub,
    RegularText: Stub,
    SafeAreaViewFlex: Stub,
    Wrapper: Stub
  };
});

jest.mock('../src/config', () => ({
  consts: { a11yLabel: { button: 'button' } },
  device: { platform: 'ios' },
  Icon: { Square: () => null, SquareCheckFilled: () => null, Close: () => null },
  normalize: (value) => value,
  texts: {
    appIntro: { continue: 'Weiter', skip: 'Überspringen', retry: 'Erneut versuchen' },
    profile: {
      termsAndConditionsAlertTitle: 'Bedingungen',
      termsAndConditionsAlertMessage: 'Bitte akzeptieren',
      termsAndConditionsAlertOk: 'OK'
    }
  }
}));

jest.mock('../src/helpers', () => ({
  Initializers: {},
  Initializer: { TermsAndConditions: 'terms-and-conditions' }
}));

jest.mock('../src/hooks', () => ({
  useStaticContent: (...args) => mockUseStaticContent(...args)
}));

jest.mock('../src/hooks/useTheme', () => ({
  useTheme: () => ({ colors: { surface: '#fff', darkText: '#000' } })
}));

jest.mock('../src/hooks/useThemeStyles', () => ({
  useThemeStyles: (createStyles) => createStyles({ surface: '#fff', darkText: '#000' })
}));

jest.mock('../src/jsonValidation', () => ({ parseIntroSlides: jest.fn() }));
jest.mock('../src/queries', () => ({ QUERY_TYPES: {} }));
jest.mock('../src/AccessibilityProvider', () => {
  const ReactLocal = require('react');

  return { AccessibilityContext: ReactLocal.createContext({ isReduceMotionEnabled: false }) };
});
jest.mock('../src/screens/HtmlScreen', () => ({ HtmlScreen: () => null }));

import { parseIntroSlides } from '../src/jsonValidation/appIntroValidator';
import { AppIntroScreen } from '../src/screens/AppIntroScreen';

const first = { title: 'Hallo' };
const terms = { title: 'Datenschutz', onLeaveSlideName: 'terms-and-conditions' };
const last = { title: 'Bereit?' };

describe('AppIntroScreen', () => {
  let tree;
  const finish = jest.fn();
  const render = async (data, props = {}, response = {}) => {
    mockUseStaticContent.mockReturnValue({ data, loading: false, error: false, ...response });
    await renderer.act(async () => {
      tree = renderer.create(<AppIntroScreen setOnboardingComplete={finish} {...props} />);
    });
  };
  const controls = () => tree.root.findAllByType(TouchableOpacity);
  const index = () => tree.root.findByType(AppIntroSlider).instance.state.activeIndex;
  const press = (button) =>
    renderer.act(() => {
      controls()[button].props.onPress?.();
    });
  const toggle = () =>
    renderer.act(() => {
      tree.root.findByType('mock-checkbox').props.onPress();
    });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    renderer.act(() => tree.unmount());
    jest.restoreAllMocks();
  });

  it('renders only the visible actions with the real slider and blocks unchecked terms', async () => {
    await render([first, terms, last]);
    expect(controls().map(({ props }) => props.accessibilityLabel)).toEqual([
      'Weiter button',
      'Überspringen button'
    ]);
    press(0);
    expect(index()).toBe(1);
    expect(controls()[0].props.disabled).toBe(true);
    expect(controls()[0].props.onPress).toBeUndefined();
    press(0);
    expect(index()).toBe(1);
    toggle();
    expect(controls()[0].props.disabled).toBe(false);
    toggle();
    expect(controls()[0].props.disabled).toBe(true);
    toggle();
    press(0);
    expect(index()).toBe(2);
    expect(controls()).toHaveLength(1);
    press(0);
    expect(finish).toHaveBeenCalledWith('accepted');
  });

  it('keeps skip and the final action behind the same consent check', async () => {
    await render([first, terms, last]);
    press(1);
    expect(index()).toBe(1);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    press(1);
    expect(index()).toBe(1);
    renderer.act(() => {
      tree.root.findByType(AppIntroSlider).instance.goToSlide(2);
    });
    press(0);
    expect(index()).toBe(1);
    expect(finish).not.toHaveBeenCalled();
    toggle();
    press(1);
    expect(finish).toHaveBeenCalledWith('accepted');
  });

  it('requires approval on a single terms slide', async () => {
    await render([first, terms], { onlyTermsAndConditions: true });
    expect(controls()).toHaveLength(1);
    expect(controls()[0].props.disabled).toBe(true);
    toggle();
    press(0);
    expect(finish).toHaveBeenCalledWith('accepted');
  });

  it('retains slide actions and completion for tenants without a terms slide', async () => {
    const onLeaveSlide = jest.fn();
    await render([{ ...first, onLeaveSlide }, last]);
    press(0);
    expect(onLeaveSlide).toHaveBeenCalledWith(true);
    press(0);
    expect(finish).toHaveBeenCalledWith('notRequired');
  });

  it.each([
    ['network error', [first], {}, { error: true }],
    ['empty response', [], {}, {}],
    ['missing policy after revocation', [first], { onlyTermsAndConditions: true }, {}],
    ['previously required policy', [first], { termsRequired: true }, {}]
  ])('offers retry without completing on %s', async (_, data, props, response) => {
    const refetch = jest.fn().mockRejectedValue(new Error('offline'));
    await render(data, props, { ...response, refetch });
    expect(controls()[0].props.accessibilityLabel).toBe('Erneut versuchen button');
    press(0);
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(finish).not.toHaveBeenCalled();
  });

  it('keeps a malformed policy from being silently filtered out', async () => {
    const parsed = parseIntroSlides([
      { ...first, image: '', text: 'Welcome' },
      { title: 'Policy', onLeaveSlide: 'terms-and-conditions' }
    ]);
    await render(parsed);
    expect(controls()[0].props.accessibilityLabel).toBe('Erneut versuchen button');
    expect(finish).not.toHaveBeenCalled();
  });
});
