import PropTypes from 'prop-types';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, normalize } from '../config';
import { imageHeight, imageWidth } from '../helpers';
import { useTheme } from '../hooks/useTheme';

import { SafeAreaViewFlex } from './SafeAreaViewFlex';
import { RegularText } from './Text';
import { Wrapper } from './Wrapper';

export const EmptyMessage = ({ title, showIcon = true, children }) => {
  const { colors } = useTheme();

  return (
    <SafeAreaViewFlex>
      <Wrapper>
        {showIcon && (
          <View style={styles.paddingContainer}>
            <Icon.EmptySection color={colors.placeholder} size={imageHeight(imageWidth()) / 2} />
          </View>
        )}

        <RegularText placeholder small center>
          {title}
        </RegularText>
        {children}
      </Wrapper>
    </SafeAreaViewFlex>
  );
};

const styles = StyleSheet.create({
  paddingContainer: {
    alignItems: 'center',
    paddingVertical: normalize(20)
  }
});

EmptyMessage.propTypes = {
  title: PropTypes.string.isRequired,
  showIcon: PropTypes.bool,
  children: PropTypes.node
};
