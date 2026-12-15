import React from 'react';
import { View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';

import { normalize } from '../config';
import { momentFormat, removeHtml } from '../helpers';
import { dividerStyle, ListStyle } from '../helpers/listStyle';
import type { ThemeColorPalette } from '../types/Theme';
import { ScreenName } from '../types';
import { useThemeStyles } from '../hooks/useThemeStyles';

import { BoldText, HeadlineText, RegularText } from './Text';
import { Wrapper, WrapperHorizontal, WrapperRow } from './Wrapper';

export const GroupedListItem = ({
  item: groupedItem,
  navigation,
  options,
  listStyle
}: {
  item: Array<{
    id: string;
    title: string;
    topTitle?: string;
    subtitle?: string;
    params: object;
    [key: string]: unknown;
  }>;
  navigation: { navigate: (screen: string, params: object) => void };
  options: { groupKey: string };
  listStyle?: ListStyle;
}) => {
  const styles = useThemeStyles(createStyles);
  const date = groupedItem[0][options.groupKey] as string | number;
  const sectionHeaderTop = momentFormat(date, 'dd');
  const sectionHeaderBottom = momentFormat(date, 'DD');

  return (
    <Wrapper style={listStyle ? [styles.cell, listStyle.containerStyle] : styles.cell}>
      <WrapperRow>
        <View style={styles.width15}>
          <RegularText lighter>{sectionHeaderTop}</RegularText>
          <HeadlineText big>{sectionHeaderBottom}</HeadlineText>
        </View>
        <WrapperHorizontal style={styles.width85}>
          {groupedItem.map((item, index) => (
            <View key={item.id}>
              <TouchableOpacity
                style={
                  listStyle && [
                    listStyle.contentContainerStyle,
                    styles.touchTarget,
                    listStyle.divider?.visible &&
                      index < groupedItem.length - 1 &&
                      dividerStyle(listStyle.divider)
                  ]
                }
                accessibilityLabel={item.topTitle ? `${item.topTitle} (${item.title})` : item.title}
                onPress={() => navigation.navigate(ScreenName.Detail, item.params)}
              >
                {!!item.topTitle && (
                  <BoldText small lighter listTextStyle={listStyle?.overtitleStyle}>
                    {item.topTitle}
                  </BoldText>
                )}
                {!!item.title && (
                  <BoldText listTextStyle={listStyle?.titleStyle} numberOfLines={2}>
                    {item.title}
                  </BoldText>
                )}
                {!!item.subtitle && (
                  <RegularText listTextStyle={listStyle?.subtitleStyle} numberOfLines={2}>
                    {removeHtml(item.subtitle)}
                  </RegularText>
                )}
              </TouchableOpacity>
              {index < groupedItem.length - 1 && <View style={styles.spacerTiny} />}
            </View>
          ))}
        </WrapperHorizontal>
      </WrapperRow>
    </Wrapper>
  );
};

const createStyles = (colors: ThemeColorPalette) => ({
  cell: {
    backgroundColor: colors.gray20
  },

  touchTarget: { minHeight: 48 },

  spacerTiny: {
    marginBottom: normalize(16)
  },

  width15: {
    width: '15%' as const
  },

  width85: {
    width: '85%' as const
  }
});
