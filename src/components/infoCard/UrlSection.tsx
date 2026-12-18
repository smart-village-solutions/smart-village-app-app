import React, { Fragment } from 'react';
import { TouchableOpacity } from 'react-native';
import { Divider } from 'react-native-elements';

import { consts, Icon } from '../../config';
import { openLink } from '../../helpers';
import { WebUrl } from '../../types';
import { RegularText } from '../Text';
import { DetailRow } from '../detail/DetailRow';
import { useThemeStyles } from '../../hooks/useThemeStyles';

type Props = {
  webUrls: WebUrl[];
};

export const UrlSection = ({ webUrls }: Props) => {
  const styles = useThemeStyles(createStyles);

  return (
    <>
      {webUrls.map((item, index) => {
        const { url, description } = item;
        const a11yText = consts.a11yLabel;

        if (!url) {
          return null;
        }

        const label = !description?.trim() || description.startsWith('url') ? url : description;

        return (
          <Fragment key={index}>
            <TouchableOpacity
              accessibilityLabel={`
              ${a11yText.website} (${label}) ${a11yText.button} ${a11yText.webViewHint}
            `}
              accessibilityRole="link"
              onPress={() => openLink(url)}
            >
              <DetailRow renderIcon={(size) => <Icon.Url size={size} />}>
                <RegularText primary numberOfLines={2} ellipsizeMode="tail">
                  {label}
                </RegularText>
              </DetailRow>
            </TouchableOpacity>

            <Divider style={styles.divider} />
          </Fragment>
        );
      })}
    </>
  );
};

const createStyles = (colors) => ({
  divider: {
    backgroundColor: colors.placeholder
  }
});
