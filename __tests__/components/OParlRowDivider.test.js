import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';

import { Row } from '../../src/components/oParl/Row';

jest.mock('../../src/config', () => ({ normalize: (value) => value, Icon: {} }));
jest.mock('../../src/helpers', () => ({ parseMarkdownLink: () => null, openLink: jest.fn() }));
jest.mock('../../src/components/Text', () => ({ RegularText: 'Text', BoldText: 'Text' }));
jest.mock('../../src/components/Touchable', () => ({ Touchable: 'Touchable' }));
jest.mock('../../src/components/Wrapper', () => ({
  Wrapper: 'Wrapper',
  WrapperRow: 'WrapperRow',
  WrapperWrap: 'WrapperWrap'
}));

it.each([
  [undefined, false, StyleSheet.hairlineWidth, undefined],
  [true, true, StyleSheet.hairlineWidth, StyleSheet.hairlineWidth],
  [false, false, 0, undefined],
  [false, true, 0, StyleSheet.hairlineWidth]
])(
  'preserves the independent divider settings bottom=%s top=%s',
  (bottomDivider, topDivider, bottom, top) => {
    let tree;
    act(() => {
      tree = renderer.create(
        <Row left="Label" right="Value" bottomDivider={bottomDivider} topDivider={topDivider} />
      );
    });
    const style = StyleSheet.flatten(tree.root.findByType('WrapperRow').props.style);
    expect(style.borderBottomWidth).toBe(bottom);
    expect(style.borderTopWidth).toBe(top);
    expect(JSON.stringify(tree.toJSON())).toContain('Value');
    act(() => tree.unmount());
  }
);
