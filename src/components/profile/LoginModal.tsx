import { StackNavigationProp } from 'expo-router/js-stack';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, TouchableOpacity } from 'react-native';
import { Overlay } from 'react-native-elements';
import { useQuery } from 'react-query';

import { Icon, normalize, texts } from '../../config';
import {
  isValidThemeColor,
  resolveThemeOverrides,
  storeProfileUserData,
  storeTokens
} from '../../helpers';
import { useStaticContent } from '../../hooks';
import { useProfileContext } from '../../ProfileProvider';
import { QUERY_TYPES } from '../../queries';
import { member } from '../../queries/profile';
import { ProfileMember, ScreenName } from '../../types';
import { Button } from '../Button';
import { Image } from '../Image';
import { HeadlineText, RegularText } from '../Text';
import { Wrapper, WrapperHorizontal, WrapperVertical } from '../Wrapper';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { useTheme } from '../../hooks/useTheme';

export const LOGIN_MODAL = 'loginModal';

type TLoginModal = {
  navigation: StackNavigationProp<any>;
  publicJsonFile: string;
};

interface LoginPicture {
  aspectRatio?: { HEIGHT: number; WIDTH: number };
  dark?: Partial<LoginPicture>;
  uri: string;
}

interface DataItem {
  backgroundColor?: string;
  dark?: { backgroundColor?: string; picture?: Partial<LoginPicture> };
  description: string;
  headline?: string;
  picture?: LoginPicture;
  title: string;
}

/* eslint-disable complexity */
export const LoginModal = ({ navigation, publicJsonFile }: TLoginModal) => {
  const { colors, mode } = useTheme();

  const styles = useThemeStyles(createStyles);
  const { isLoading, isLoggedIn, currentUserData, refresh } = useProfileContext();
  const [isVisible, setIsVisible] = useState(false);
  const isProfileUpdated =
    !!Object.keys(currentUserData?.member?.preferences || {}).length &&
    !!currentUserData?.member?.first_name &&
    !!currentUserData?.member?.last_name;

  const { data: contentData, loading: contentLoading } = useStaticContent<DataItem>({
    refreshTimeKey: `publicJsonFile-${publicJsonFile}`,
    name: publicJsonFile,
    type: 'json'
  });

  const themedContent = useMemo(
    () => resolveThemeOverrides(contentData, mode),
    [contentData, mode]
  );

  const { data: memberData } = useQuery(QUERY_TYPES.PROFILE.MEMBER, member, {
    enabled: isLoggedIn,
    onSuccess: (responseData: ProfileMember) => {
      if (!responseData?.member || !responseData.member.keycloak_refresh_token) {
        storeTokens();
        refresh();

        return;
      }

      storeProfileUserData(responseData);
    }
  });

  useEffect(() => {
    if (!isLoading && (!isLoggedIn || !isProfileUpdated)) {
      setIsVisible(true);
    }
  }, [isLoading]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!isLoggedIn || !isProfileUpdated) {
        setIsVisible(true);
      }
    });

    return unsubscribe;
  }, [navigation, isLoading]);

  if (isLoading || contentLoading) {
    return null;
  }

  const memberForUpdate = memberData?.member ?? currentUserData?.member;
  const { description, headline, picture, title } = themedContent || {};
  // A legacy light background can hide dark-mode text. Only use explicit dark overrides.
  const backgroundColor =
    mode === 'dark' && !isValidThemeColor(contentData?.dark?.backgroundColor)
      ? colors.surface
      : themedContent?.backgroundColor || colors.surface;
  const uri =
    typeof picture?.uri === 'string' && picture.uri.trim()
      ? picture.uri
      : contentData?.picture?.uri;

  return (
    <Overlay
      animationType="fade"
      isVisible={isVisible}
      onBackdropPress={() => {
        setIsVisible(false);
        navigation.pop();
      }}
      overlayStyle={[styles.overlayWidth, { backgroundColor }]}
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
    >
      <ScrollView style={[styles.containerRadius, { backgroundColor }]}>
        <>
          <TouchableOpacity
            accessibilityLabel={texts.accessibilityLabels.actions.close}
            accessibilityRole="button"
            onPress={() => {
              setIsVisible(false);
              navigation.pop();
            }}
            style={styles.closeButton}
          >
            <Icon.Close color={colors.text} size={normalize(16)} />
          </TouchableOpacity>

          {!!picture && (
            <Image
              source={{ ...picture, uri }}
              borderRadius={normalize(8)}
              aspectRatio={picture.aspectRatio || { HEIGHT: 0.7, WIDTH: 1 }}
              resizeMode="cover"
            />
          )}

          {!!headline && (
            <Wrapper style={styles.smallPaddingBottom}>
              <WrapperHorizontal>
                <HeadlineText center uppercase style={styles.headlineText}>
                  {headline}
                </HeadlineText>
              </WrapperHorizontal>
            </Wrapper>
          )}

          {!!title && (
            <Wrapper noPaddingTop>
              <WrapperHorizontal>
                <HeadlineText center big>
                  {title}
                </HeadlineText>
              </WrapperHorizontal>
            </Wrapper>
          )}

          {!!description && (
            <Wrapper noPaddingTop>
              <WrapperHorizontal>
                <RegularText center big>
                  {description}
                </RegularText>
              </WrapperHorizontal>
            </Wrapper>
          )}

          {!isLoggedIn ? (
            <Wrapper>
              <WrapperHorizontal>
                <Button
                  big
                  title={texts.profile.register}
                  onPress={() => {
                    setIsVisible(false);
                    navigation.navigate(ScreenName.ProfileRegistration, { from: LOGIN_MODAL });
                  }}
                />
              </WrapperHorizontal>

              <WrapperVertical noPaddingTop>
                <RegularText center>oder</RegularText>
              </WrapperVertical>

              <WrapperHorizontal>
                <Button
                  big
                  invert
                  title={texts.profile.login}
                  onPress={() => {
                    setIsVisible(false);
                    navigation.navigate(ScreenName.ProfileLogin, { from: LOGIN_MODAL });
                  }}
                />
              </WrapperHorizontal>
            </Wrapper>
          ) : (
            <Wrapper>
              <WrapperHorizontal>
                <Button
                  big
                  disabled={!memberForUpdate}
                  invert
                  title={texts.profile.update}
                  onPress={() => {
                    if (!memberForUpdate) {
                      return;
                    }

                    setIsVisible(false);
                    navigation.navigate(ScreenName.ProfileUpdate, {
                      from: LOGIN_MODAL,
                      member: memberForUpdate
                    });
                  }}
                />
              </WrapperHorizontal>
            </Wrapper>
          )}
        </>
      </ScrollView>
    </Overlay>
  );
};
/* eslint-enable complexity */

const createStyles = (colors) => ({
  closeButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 25,
    height: normalize(32),
    justifyContent: 'center',
    position: 'absolute',
    right: normalize(16),
    top: normalize(16),
    width: normalize(32),
    zIndex: 1
  },

  containerRadius: {
    borderRadius: normalize(8)
  },

  overlayWidth: {
    borderRadius: normalize(8),
    height: 'auto',
    padding: 0,
    width: '95%'
  },

  headlineText: {
    fontSize: normalize(14),
    fontWeight: '700',
    lineHeight: normalize(16)
  },

  smallPaddingBottom: {
    paddingBottom: normalize(8)
  }
});
