import React from 'react';
import { View } from 'react-native';
import { Divider } from 'react-native-elements';

import { normalize } from '../../config';
import { momentFormat } from '../../helpers';
import type { ListStyle } from '../../helpers/listStyle';
import type { ThemeColorPalette } from '../../types/Theme';
import { WasteMarkedDate, WasteTypeData } from '../../types';
import { HeadlineText, RegularText } from '../Text';
import { Wrapper, WrapperHorizontal, WrapperRow } from '../Wrapper';
import { useThemeStyles } from '../../hooks/useThemeStyles';

import { Dot } from './WasteCalendarLegendEntry';

export const WasteCollectionListItem = ({
  item: groupedItem,
  listStyle,
  options
}: {
  listStyle?: ListStyle;
  item: (Pick<WasteMarkedDate, 'notesByType'> & { listDate: string })[];
  options: { groupKey: 'listDate'; usedTypes: WasteTypeData };
}) => {
  const styles = useThemeStyles(createStyles);
  const { groupKey, usedTypes } = options;
  const sectionHeaderTop = momentFormat(groupedItem[0][groupKey], 'dd');
  const sectionHeaderBottom = momentFormat(groupedItem[0][groupKey], 'DD');

  return (
    <>
      <Wrapper style={listStyle ? [styles.cell, listStyle.containerStyle] : styles.cell}>
        <WrapperRow>
          <View style={styles.width15}>
            <RegularText placeholder>{sectionHeaderTop}</RegularText>
            <HeadlineText biggest>{sectionHeaderBottom}</HeadlineText>
          </View>
          <WrapperHorizontal style={styles.width85}>
            {groupedItem.map((item) => (
              <View key={item.listDate}>
                {Object.entries(usedTypes).map(([typeKey, type]) => {
                  const notes = item.notesByType[typeKey];
                  if (!type || !notes) return null;

                  return (
                    <View key={typeKey}>
                      <WrapperRow style={styles.container}>
                        <Dot color={type.color} />
                        {type.color !== type.selected_color && <Dot color={type.selected_color} />}
                        <View style={styles.labelContainer}>
                          <RegularText listTextStyle={listStyle?.titleStyle}>
                            {type.label}{' '}
                          </RegularText>
                          {!!notes.length && <RegularText error>{notes.join('\n')}</RegularText>}
                        </View>
                      </WrapperRow>
                    </View>
                  );
                })}
              </View>
            ))}
          </WrapperHorizontal>
        </WrapperRow>
      </Wrapper>
      {listStyle?.divider?.visible !== false && (
        <WrapperHorizontal>
          <Divider color={listStyle?.divider?.color} width={listStyle?.divider?.width} />
        </WrapperHorizontal>
      )}
    </>
  );
};

const createStyles = (colors: ThemeColorPalette) => ({
  cell: {
    backgroundColor: colors.surface
  },

  container: {
    marginBottom: normalize(8),
    alignItems: 'center' as const
  },

  labelContainer: {
    flex: 1,
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const
  },

  width15: {
    width: '15%' as const
  },

  width85: {
    width: '85%' as const
  }
});
