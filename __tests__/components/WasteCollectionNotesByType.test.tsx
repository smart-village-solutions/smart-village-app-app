import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { RegularText } from '../../src/components/Text';
import { WasteCalendarLegend } from '../../src/components/waste/WasteCalendarLegend';
import { WasteCollectionListItem } from '../../src/components/waste/WasteCollectionListItem';
import { parseListItemsFromQuery } from '../../src/helpers/parser/listItemParser';
import { useWasteMarkedDates } from '../../src/hooks/waste';
import { QUERY_TYPES } from '../../src/queries';

jest.mock('react-native-elements', () => ({ Divider: () => null }));
jest.mock('../../src/AccessibilityProvider', () => ({
  AccessibilityContext: jest.requireActual('react').createContext({ isBoldTextEnabled: false })
}));
jest.mock('../../src/components', () => ({}));
jest.mock('../../src/NetworkProvider', () => ({}));
jest.mock('../../src/SettingsProvider', () => ({}));
jest.mock('../../src/screens', () => ({}));
jest.mock('../../src/hooks/staticContent', () => ({}));
jest.mock('../../src/queries', () => ({
  QUERY_TYPES: { WASTE_ADDRESSES: 'wasteAddresses', WASTE_STREET: 'wasteStreet' }
}));
jest.mock('../../src/config', () => ({
  colors: { darkText: '#111111', error: '#b00020', primary: '#007c8c', surface: '#ffffff' },
  device: { platform: 'ios' },
  secrets: {},
  consts: jest.requireActual('../../src/config/consts').consts,
  normalize: (value) => value,
  styles: {
    baseFontStyle: { fontFamily: 'regular', fontSize: 16 },
    html: { a: { color: '#007c8c', fontFamily: 'bold' } }
  }
}));
jest.mock('../../src/helpers', () => ({
  imageWidth: () => 390,
  momentFormat: (value) => value,
  openLink: jest.requireActual('../../src/helpers/linkHelper').openLink
}));

const pickupDate = '2026-12-07';
const bioLabel = 'Biogut Typ B';
const paperLabel = 'Papier, Pappe, Kartonagen';
const usedTypes = {
  'BIO B': { label: bioLabel, color: '#72b82c', selected_color: '#72b82c', icon: '' },
  PPK: { label: paperLabel, color: '#72b82c', selected_color: '#72b82c', icon: '' },
  other: { label: 'Hausmüll', color: '#72b82c', selected_color: '#72b82c', icon: '' }
};
const listOptions = { groupKey: 'listDate', usedTypes } as const;

const CollectionDay = ({ kind, paperNote }: { kind: string; paperNote: string | null }) => {
  const markedDates = useWasteMarkedDates({
    streetData: {
      wasteAddresses: [
        {
          wasteLocationTypes: [
            { wasteType: 'BIO B', pickUpTimes: [{ pickupDate, note: 'Bitte vorher anmelden' }] },
            { wasteType: 'PPK', pickUpTimes: [{ pickupDate, note: paperNote }] }
          ]
        }
      ]
    },
    selectedTypes: usedTypes
  });

  return kind === 'list' ? (
    <WasteCollectionListItem
      item={parseListItemsFromQuery(QUERY_TYPES.WASTE_STREET, markedDates)}
      options={listOptions}
    />
  ) : (
    <WasteCalendarLegend data={usedTypes} selectedDay={markedDates[pickupDate]} />
  );
};

describe.each(['list', 'calendar'])('same-day collections in %s', (kind) => {
  it.each([null, 'Papier gebündelt bereitstellen'])(
    'keeps notes with the matching collection type (paper note: %s)',
    async (paperNote) => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<CollectionDay kind={kind} paperNote={paperNote} />);
      });

      if (kind === 'list') {
        expect(tree.root.findByType(WasteCollectionListItem).props.item).toHaveLength(1);
      }

      const rowText = (label: string) => {
        const labelNode = tree.root.find(
          (node) =>
            node.type === RegularText && [node.props.children].flat().join('').trim() === label
        );
        if (!labelNode.parent) throw new Error(`Missing collection row for ${label}`);

        return labelNode.parent
          .findAllByType(Text)
          .map(({ props }) => props.children)
          .flat(Infinity)
          .filter((value) => typeof value === 'string')
          .join(' ');
      };

      expect(JSON.stringify(tree.toJSON())).not.toContain('Hausmüll');
      expect(rowText(bioLabel)).toContain('Bitte vorher anmelden');
      expect(rowText(paperLabel)).not.toContain('Bitte vorher anmelden');
      if (paperNote) {
        expect(rowText(paperLabel)).toContain(paperNote);
        expect(rowText(bioLabel)).not.toContain(paperNote);
      } else {
        expect(rowText(paperLabel).trim()).toBe(paperLabel);
      }
      await act(async () => tree.unmount());
    }
  );
});
