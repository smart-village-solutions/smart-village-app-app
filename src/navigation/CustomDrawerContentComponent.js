import PropTypes from 'prop-types';
import React, { useContext } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Icon } from 'react-native-elements';

import { DiagonalGradient, SafeAreaViewFlex } from '../components';
import { consts } from '../config';
import { getHeaderHeight, statusBarHeight } from '../helpers';
import { OrientationContext } from '../OrientationProvider';
import { useTheme } from '../hooks/useTheme';

import DrawerNavigatorItems from './DrawerNavigatorItems';

/**
 * based on the default content component from React Navigation:
 *   https://github.com/react-navigation/drawer/blob/c5954d744f463e7f1c67941b8eb6914c0101e56c/src/navigators/createDrawerNavigator.tsx
 */
export const CustomDrawerContentComponent = ({ navigation, drawerRoutes, state }) => {
  const { colors } = useTheme();

  const { orientation } = useContext(OrientationContext);
  const a11yText = consts.a11yLabel;
  const styles = stylesWithProps({ colors, orientation });

  return (
    <DiagonalGradient>
      <SafeAreaViewFlex style={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity
            accessibilityLabel={a11yText.closeMenuIcon}
            accessibilityHint={a11yText.closeMenuHint}
            onPress={() => navigation.closeDrawer()}
            delayPressIn={0}
          >
            <Icon
              name="close"
              type="ionicon"
              color={colors.onPrimary}
              containerStyle={styles.icon}
            />
          </TouchableOpacity>
        </View>
        <DrawerNavigatorItems navigation={navigation} state={state} drawerRoutes={drawerRoutes} />
      </SafeAreaViewFlex>
    </DiagonalGradient>
  );
};

/* eslint-disable react-native/no-unused-styles */
/* this works properly, we do not want that warning */
const stylesWithProps = ({ colors, orientation }) => {
  return StyleSheet.create({
    content: {
      backgroundColor: colors.transparent
    },
    header: {
      alignItems: 'flex-end',
      flexDirection: 'row',
      justifyContent: 'flex-end',
      height: getHeaderHeight(orientation) + statusBarHeight(orientation)
    },
    icon: {
      paddingHorizontal: 24,
      ...Platform.select({
        android: {
          paddingVertical: 17
        },
        ios: {
          paddingVertical: orientation === 'landscape' && !Platform.isPad ? 5 : 8
        }
      })
    }
  });
};
/* eslint-enable react-native/no-unused-styles */

CustomDrawerContentComponent.propTypes = {
  drawerRoutes: PropTypes.object.isRequired,
  navigation: PropTypes.object.isRequired,
  state: PropTypes.object.isRequired
};
