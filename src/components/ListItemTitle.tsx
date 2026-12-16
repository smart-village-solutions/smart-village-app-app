import { Image as ExpoImage } from 'expo-image';
import React, { useState } from 'react';
import { StyleProp, StyleSheet, TextStyle, View } from 'react-native';

import { normalize } from '../config';
import { isValidThemeColor } from '../helpers/themeHelper';

import { BoldText, HeadlineText, Text } from './Text';

export type ListItemTitleOptions = {
  titleColor?: string;
  titleImage?: string;
  titlePrefix?: { text: string; color?: string };
};

type Props = {
  children: string;
  headline?: boolean;
  item: ListItemTitleOptions;
  numberOfLines?: number;
  small?: boolean;
  style?: StyleProp<TextStyle>;
};

const TitleImage = ({ uri }: { uri: string }) => {
  const [failed, setFailed] = useState(false);

  if (failed) return null;

  return (
    <ExpoImage
      accessible={false}
      contentFit="contain"
      onError={() => setFailed(true)}
      source={{ uri }}
      style={styles.image}
    />
  );
};

export const ListItemTitle = ({
  children = '',
  headline = true,
  item: { titleColor, titleImage, titlePrefix },
  numberOfLines,
  small,
  style
}: Props) => {
  const Title = headline ? HeadlineText : BoldText;
  const prefix = typeof titlePrefix?.text === 'string' ? titlePrefix.text.trim() : '';
  const uri = typeof titleImage === 'string' ? titleImage.trim() : '';
  const hasImage = /^https?:\/\/\S+$/i.test(uri);
  const title = (
    <Title
      numberOfLines={numberOfLines}
      small={small}
      style={[
        style,
        isValidThemeColor(titleColor) && { color: titleColor },
        hasImage && styles.text
      ]}
    >
      {prefix ? (
        <>
          <Text
            style={isValidThemeColor(titlePrefix?.color) ? { color: titlePrefix.color } : undefined}
          >
            {prefix}
          </Text>
          <Text>
            {children.startsWith(prefix) ? children.slice(prefix.length) : ` ${children}`}
          </Text>
        </>
      ) : (
        children
      )}
    </Title>
  );

  if (!hasImage) return title;

  return (
    <View style={styles.row}>
      <TitleImage key={uri} uri={uri} />
      {title}
    </View>
  );
};

const styles = StyleSheet.create({
  image: {
    height: normalize(22),
    width: normalize(22)
  },
  row: {
    alignItems: 'center',
    columnGap: normalize(8),
    flexDirection: 'row'
  },
  text: {
    flexShrink: 1
  }
});
