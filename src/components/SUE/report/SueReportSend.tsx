/* eslint-disable complexity */
import React, { useContext, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, Keyboard, ScrollView, View } from 'react-native';
import { Divider, Rating } from 'react-native-elements';

import { ConfigurationsContext } from '../../../ConfigurationsProvider';
import { device, normalize, texts } from '../../../config';
import { useAppInfo, useKeyboardHeight } from '../../../hooks';
import { sendUserFeedback } from '../../../queries/SUE';
import { ScreenName } from '../../../types';
import { SueDeliveryStatus } from '../../../helpers/sueReportStorage';
import { Button } from '../../Button';
import { DefaultKeyboardAvoidingView } from '../../DefaultKeyboardAvoidingView';
import { Image } from '../../Image';
import { BoldText, RegularText } from '../../Text';
import { Wrapper } from '../../Wrapper';
import { Input } from '../../form';
import { useThemeStyles } from '../../../hooks/useThemeStyles';
import { useTheme } from '../../../hooks/useTheme';
import { QUERY_TYPES as SUE_NAVIGATION_QUERY_TYPES } from '../../../queries/types';

type TNewContent = {
  message: string;
  rating: number;
};

export const SueReportSend = ({
  isDone,
  isLoading,
  navigation,
  deliveryStatus
}: {
  isDone: boolean;
  isLoading: boolean;
  navigation: any;
  deliveryStatus?: SueDeliveryStatus;
}) => {
  const { colors: colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const { sueConfig = {} } = useContext(ConfigurationsContext);
  const { sueReportScreen = {} } = sueConfig;
  const {
    defaultRating = 0,
    feedbackFormTexts = texts.sue.report.sendReportDone,
    reportSendDone = {},
    reportSendLoading = {},
    showFeedbackSection: feedbackSection
  } = sueReportScreen;
  const { title: loadingTitle = '', subtitle: loadingSubtitle = '' } = reportSendLoading;
  const { title: doneTitle = '', subtitle: doneSubtitle = '' } = reportSendDone;
  const { feedbackHeader, ratingTitle, messageTitle, messagePlaceholder } = feedbackFormTexts;
  const [showFeedbackSection, setShowFeedbackSection] = useState(feedbackSection);
  const [rating, setRating] = useState(defaultRating);
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  const appInfo = useAppInfo();
  const keyboardHeight = useKeyboardHeight();
  const scrollViewRef = useRef(null);

  const { control, reset, handleSubmit } = useForm({
    defaultValues: {
      message: '',
      rating
    }
  });

  const isQueued = isDone && deliveryStatus && deliveryStatus !== 'sent';
  const title = isQueued
    ? texts.sue.delivery.labels[deliveryStatus]
    : isDone
    ? doneTitle
    : loadingTitle;
  const subtitle = isQueued
    ? texts.sue.delivery.messages[deliveryStatus]
    : isDone
    ? doneSubtitle
    : loadingSubtitle;

  const onSubmit = async (data: TNewContent) => {
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    Keyboard.dismiss();

    try {
      await sendUserFeedback({ ...data, appVersion: appInfo.appVersion });

      Alert.alert(texts.feedbackScreen.alert.title, texts.feedbackScreen.alert.message, [
        {
          onPress: () => {
            reset();
            setShowFeedbackSection(false);
          }
        }
      ]);
    } catch {
      // Keep the feedback for retry and show a generic failure without logging private transport details.
      Alert.alert(texts.feedbackScreen.alert.errorTitle, texts.feedbackScreen.alert.errorMessage);
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <DefaultKeyboardAvoidingView>
      <ScrollView keyboardShouldPersistTaps="handled" ref={scrollViewRef}>
        <Wrapper>
          <BoldText big center>
            {title}
          </BoldText>
        </Wrapper>
        <Wrapper>
          <RegularText center>{subtitle}</RegularText>
        </Wrapper>

        <Wrapper>
          <Image
            source={require('../../../../assets/lottie/SUE/cleaning.gif')}
            style={styles.image}
            resizeMode="contain"
          />
        </Wrapper>

        {!isLoading && isDone && (
          <Wrapper>
            <Button
              invert
              notFullWidth
              onPress={() =>
                navigation.navigate(ScreenName.SueList, {
                  query: SUE_NAVIGATION_QUERY_TYPES.SUE.MY_REQUESTS,
                  title: texts.sue.myReports
                })
              }
              title={texts.sue.viewMyReports}
            />

            {showFeedbackSection && !isQueued && (
              <>
                <Divider />

                <View style={styles.feedbackContainer}>
                  <View style={styles.headerContainer}>
                    <BoldText>{feedbackHeader}</BoldText>
                  </View>

                  <View style={styles.ratingContainer}>
                    <RegularText small style={styles.labelText}>
                      {ratingTitle}
                    </RegularText>

                    <Controller
                      name="rating"
                      render={({ field: { onChange, value } }) => (
                        <Rating
                          imageSize={normalize(24)}
                          onFinishRating={(value: number) => {
                            onChange(value);
                            setRating(value);
                          }}
                          ratingColor={colors.primary}
                          startingValue={value}
                          style={styles.rating}
                          tintColor={colors.lighterPrimary}
                          type="custom"
                        />
                      )}
                      control={control}
                    />
                  </View>

                  <View style={styles.headerContainer}>
                    <RegularText small style={styles.labelText}>
                      {messageTitle}
                    </RegularText>

                    <Input
                      control={control}
                      inputContainerStyle={styles.inputContainer}
                      inputStyle={styles.textArea}
                      multiline
                      name="message"
                      onFocus={() =>
                        scrollViewRef.current?.scrollTo({ x: 0, y: 250, animated: true })
                      }
                      placeholder={messagePlaceholder}
                      textAlignVertical="top"
                    />
                  </View>

                  <Button
                    disabled={loading || rating === 0}
                    onPress={() => handleSubmit(onSubmit)()}
                    title={
                      loading
                        ? texts.feedbackScreen.sendButton.disabled
                        : texts.sue.report.sendReportDone.sendButton
                    }
                  />
                </View>

                {device.platform === 'android' && (
                  <View style={{ height: normalize(keyboardHeight) * 0.8 }} />
                )}
              </>
            )}
          </Wrapper>
        )}
      </ScrollView>
    </DefaultKeyboardAvoidingView>
  );
};

const createStyles = (colors) => ({
  feedbackContainer: {
    backgroundColor: colors.lighterPrimary,
    borderRadius: normalize(8),
    flex: 1,
    marginTop: normalize(24),
    padding: normalize(24)
  },

  headerContainer: {
    marginBottom: normalize(24)
  },

  image: {
    alignSelf: 'center',
    height: normalize(50),
    width: '100%'
  },

  inputContainer: {
    borderColor: colors.transparent
  },

  labelText: {
    marginBottom: normalize(8)
  },

  rating: {
    alignSelf: 'flex-start'
  },

  ratingContainer: {
    marginBottom: normalize(8)
  },

  textArea: {
    backgroundColor: colors.surface,
    borderRadius: normalize(8),
    height: normalize(168)
  }
});
