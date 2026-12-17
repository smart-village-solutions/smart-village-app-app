import React, { useContext, useRef, useState } from 'react';
import {
  Alert,
  ListRenderItem,
  Modal,
  ScrollView,
  StyleProp,
  TouchableOpacity,
  View,
  ViewStyle
} from 'react-native';
import AppIntroSlider from 'react-native-app-intro-slider';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getStatusBarHeight } from 'react-native-status-bar-height';

import {
  AppStatusBar,
  BoldText,
  Checkbox,
  Image,
  RegularText,
  SafeAreaViewFlex,
  Wrapper
} from '../components';
import { consts, device, Icon, normalize, texts } from '../config';
import { Initializer } from '../helpers';
import { useStaticContent } from '../hooks';
import { useTheme } from '../hooks/useTheme';
import { useThemeStyles } from '../hooks/useThemeStyles';
import { parseIntroSlides } from '../jsonValidation';
import { QUERY_TYPES } from '../queries';
import { AppIntroSlide } from '../types';
import type { ThemeColorPalette } from '../types/Theme';
import { AccessibilityContext } from '../AccessibilityProvider';

import { HtmlScreen } from './HtmlScreen';

const keyExtractor = (slide: AppIntroSlide, index: number) => `index${index}-text${slide.text}`;

type SliderButtonProps = {
  label: string;
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  isDisabled?: boolean;
  isLightest?: boolean;
};

const SliderButton = ({
  label,
  onPress,
  style,
  isDisabled = false,
  isLightest = false
}: SliderButtonProps) => {
  const styles = useThemeStyles(createStyles);
  const buttonStyle = isDisabled ? [style, styles.sliderButtonDisabled] : style;

  return (
    <TouchableOpacity
      accessibilityLabel={`${label} ${consts.a11yLabel.button}`}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={isDisabled ? undefined : onPress}
      style={buttonStyle}
    >
      <BoldText lightest={isLightest}>{label.toUpperCase()}</BoldText>
    </TouchableOpacity>
  );
};

const goToIntroSlide = (
  sliderRef: React.RefObject<AppIntroSlider<AppIntroSlide> | null>,
  pageNum: number,
  reduceMotion = false
) => {
  const slider = sliderRef.current;
  if (!slider) return;

  if (!reduceMotion) {
    slider.goToSlide(pageNum);
    return;
  }

  slider.setState({ activeIndex: pageNum });

  const width = slider.state.width;

  slider.getListRef()?.scrollToOffset({
    animated: false,
    offset: slider._rtlSafeIndex(pageNum) * width
  });
};

const TermsAndConditionsSection = ({
  backgroundColor,
  contentName,
  hasAcceptedTerms,
  onTermsAcceptanceChange,
  reduceMotion
}: {
  backgroundColor?: string;
  contentName?: string;
  hasAcceptedTerms: boolean;
  onTermsAcceptanceChange: (value: boolean) => void;
  reduceMotion: boolean;
}) => {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const [isModalVisibleDataPrivacy, setModalVisibleDataPrivacy] = useState(false);

  return (
    <View style={styles.termsSection}>
      <Wrapper>
        <Checkbox
          containerStyle={{ backgroundColor }}
          boldTitle={false}
          center={false}
          checked={hasAcceptedTerms}
          checkedIcon={<Icon.SquareCheckFilled />}
          navigate={() => setModalVisibleDataPrivacy(true)}
          linkDescription={texts.profile.privacyCheckLink}
          onPress={() => onTermsAcceptanceChange(!hasAcceptedTerms)}
          title={texts.profile.privacyChecked}
          uncheckedIcon={<Icon.Square color={colors.placeholder} />}
        />
      </Wrapper>

      <Modal
        animationType={reduceMotion ? 'none' : 'slide'}
        onRequestClose={() => setModalVisibleDataPrivacy(false)}
        presentationStyle="pageSheet"
        visible={isModalVisibleDataPrivacy}
      >
        <SafeAreaView style={styles.flex}>
          <View style={styles.spacer}>
            <TouchableOpacity
              accessibilityLabel={consts.a11yLabel.closeIcon}
              accessibilityRole="button"
              onPress={() => setModalVisibleDataPrivacy(false)}
              style={styles.termsAndConditionsCloseButton}
            >
              <Icon.Close />
            </TouchableOpacity>
          </View>
          <HtmlScreen
            navigation={undefined}
            route={{
              params: {
                title: texts.profile.privacyCheckLink,
                query: QUERY_TYPES.PUBLIC_HTML_FILE,
                queryVariables: { name: contentName }
              }
            }}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const termsAndConditionsAlert = () =>
  Alert.alert(
    texts.profile.termsAndConditionsAlertTitle,
    texts.profile.termsAndConditionsAlertMessage,
    [{ text: texts.profile.termsAndConditionsAlertOk }]
  );

type Props = {
  backgroundColor?: string;
  onlyTermsAndConditions?: boolean;
  initialTermsAccepted?: boolean;
  termsRequired?: boolean;
  setOnboardingComplete: (result: 'accepted' | 'notRequired') => void;
};

const renderSlide = ({
  backgroundColor,
  hasAcceptedTerms,
  item,
  onTermsAcceptanceChange,
  reduceMotion,
  styles
}: {
  backgroundColor?: string;
  hasAcceptedTerms: boolean;
  item: AppIntroSlide;
  onTermsAcceptanceChange: (value: boolean) => void;
  reduceMotion: boolean;
  styles: ReturnType<typeof createStyles>;
}) => {
  const ImageComponent = () => (
    <Image
      source={{ uri: item.image }}
      containerStyle={styles.imageContainer}
      resizeMode="contain"
    />
  );

  const TitleComponent = () => (
    <Wrapper noPaddingBottom>
      <BoldText big style={styles.leftAligned}>
        {item.title?.toUpperCase()}
      </BoldText>
    </Wrapper>
  );

  const TextComponent = () => (
    <Wrapper>
      <RegularText style={styles.leftAligned}>{item.text}</RegularText>
    </Wrapper>
  );

  const getPropertyOrder = (obj: AppIntroSlide) => {
    const propertyMap = {
      image: ImageComponent,
      title: TitleComponent,
      text: TextComponent
    };

    return Object.keys(obj)
      .filter((key): key is keyof typeof propertyMap => Object.hasOwn(propertyMap, key))
      .filter((key) => !!obj[key])
      .map((key) => ({ key, Component: propertyMap[key] }));
  };

  const orderOfProperties = getPropertyOrder(item);

  return (
    <ScrollView contentContainerStyle={styles.slideContainer}>
      {orderOfProperties.map(({ key, Component }) => (
        <Component key={key} />
      ))}

      {item.onLeaveSlideName === Initializer.TermsAndConditions && (
        <TermsAndConditionsSection
          backgroundColor={backgroundColor}
          contentName={item.contentName}
          hasAcceptedTerms={hasAcceptedTerms}
          onTermsAcceptanceChange={onTermsAcceptanceChange}
          reduceMotion={reduceMotion}
        />
      )}
    </ScrollView>
  );
};

export const OnboardingRetry = ({ onRetry }: { onRetry: () => void }) => {
  const styles = useThemeStyles(createStyles);

  return (
    <SafeAreaViewFlex style={styles.retry}>
      <Wrapper>
        <RegularText>{texts.appIntro.error}</RegularText>
      </Wrapper>
      <SliderButton
        label={texts.appIntro.retry}
        onPress={onRetry}
        style={[styles.sliderButtonContainer, styles.retryButton]}
        isLightest
      />
    </SafeAreaViewFlex>
  );
};

export const AppIntroScreen = ({
  setOnboardingComplete,
  onlyTermsAndConditions,
  initialTermsAccepted = false,
  termsRequired = false,
  backgroundColor: backgroundColorProp
}: Props) => {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const backgroundColor = backgroundColorProp || colors.surface;
  const { isReduceMotionEnabled } = useContext(AccessibilityContext);
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(initialTermsAccepted);
  const sliderRef = useRef<AppIntroSlider<AppIntroSlide>>(null);

  const { data, error, loading, refetch } = useStaticContent({
    name: 'appIntroSlides',
    type: 'json',
    parseFromJson: parseIntroSlides,
    fetchPolicy: 'network-only'
  });

  let slides = data;

  if (onlyTermsAndConditions) {
    slides =
      slides?.filter((slide) => slide.onLeaveSlideName === Initializer.TermsAndConditions) || [];
  }

  const termsSlideIndex = (slides ?? []).findIndex(
    (slide) => slide.onLeaveSlideName === Initializer.TermsAndConditions
  );

  const renderItem: ListRenderItem<AppIntroSlide> = ({ item }) =>
    renderSlide({
      backgroundColor,
      hasAcceptedTerms,
      item,
      onTermsAcceptanceChange: setHasAcceptedTerms,
      reduceMotion: isReduceMotionEnabled,
      styles
    });

  if (loading) return null;

  if (error || !slides?.length || (termsRequired && termsSlideIndex === -1)) {
    return <OnboardingRetry onRetry={() => refetch().catch(() => undefined)} />;
  }

  const finish = () => {
    if (termsSlideIndex !== -1 && !hasAcceptedTerms) {
      goToIntroSlide(sliderRef, termsSlideIndex, isReduceMotionEnabled);
      termsAndConditionsAlert();
      return;
    }

    setOnboardingComplete(termsSlideIndex === -1 ? 'notRequired' : 'accepted');
  };

  // The slider wraps custom Next/Skip buttons in its own full-width touch targets.
  // Own the entire footer so only the visible controls can navigate.
  const renderPagination = (index: number) => {
    const isLast = index === slides.length - 1;
    const blocked = index === termsSlideIndex && !hasAcceptedTerms;

    const next = () => {
      if (blocked) return;
      if (isLast) return finish();

      slides[index]?.onLeaveSlide?.(true);
      goToIntroSlide(sliderRef, index + 1, isReduceMotionEnabled);
    };

    return (
      <View style={styles.pagination}>
        <View style={styles.dots}>
          {slides.length > 1 &&
            !onlyTermsAndConditions &&
            slides.map((slide, position) => (
              <View
                key={keyExtractor(slide, position)}
                style={index === position ? styles.activeDot : styles.inactiveDot}
              />
            ))}
        </View>
        <SliderButton
          label={texts.appIntro.continue}
          onPress={next}
          style={styles.sliderButtonContainer}
          isDisabled={blocked}
          isLightest={!blocked}
        />
        {!isLast && (
          <SliderButton
            label={texts.appIntro.skip}
            onPress={finish}
            style={[styles.sliderButtonContainer, styles.skipButton]}
          />
        )}
      </View>
    );
  };

  return (
    <SafeAreaViewFlex style={{ backgroundColor }} edges={['top', 'bottom']}>
      <AppStatusBar backgroundColor={backgroundColor} />
      <AppIntroSlider<AppIntroSlide>
        data={slides}
        extraData={hasAcceptedTerms}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ref={sliderRef}
        renderPagination={renderPagination}
        scrollEnabled={false}
        style={device.platform === 'android' && { paddingTop: getStatusBarHeight() }}
      />
    </SafeAreaViewFlex>
  );
};

const INACTIVE_DOT_SIZE = normalize(4);
const ACTIVE_DOT_SIZE = INACTIVE_DOT_SIZE * 2;

const createStyles = (colors: ThemeColorPalette) =>
  ({
    retry: {
      justifyContent: 'center',
      backgroundColor: colors.surface
    },
    retryButton: {
      width: 'auto',
      height: 'auto',
      padding: normalize(12)
    },
    termsSection: {
      position: 'absolute',
      bottom: normalize(180),
      width: '100%'
    },
    pagination: {
      position: 'absolute',
      bottom: 16,
      left: 16,
      right: 16
    },
    dots: {
      height: 16,
      margin: 16,
      gap: 8,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center'
    },
    activeDot: {
      backgroundColor: colors.darkText,
      borderRadius: normalize(ACTIVE_DOT_SIZE) / 2,
      height: ACTIVE_DOT_SIZE,
      width: ACTIVE_DOT_SIZE * 2
    },
    leftAligned: {
      paddingHorizontal: normalize(40),
      textAlign: 'left'
    },
    flex: {
      flex: 1
    },
    imageContainer: {
      width: '100%'
    },
    inactiveDot: {
      backgroundColor: colors.darkText,
      borderRadius: normalize(INACTIVE_DOT_SIZE) / 2,
      height: INACTIVE_DOT_SIZE,
      width: INACTIVE_DOT_SIZE
    },
    skipButton: {
      backgroundColor: colors.transparent,
      borderColor: colors.borderRgba,
      borderWidth: normalize(1)
    },
    sliderButtonContainer: {
      alignItems: 'center',
      alignSelf: 'center',
      backgroundColor: colors.primary,
      borderRadius: normalize(8),
      height: normalize(32),
      justifyContent: 'center',
      marginBottom: normalize(16),
      width: normalize(144)
    },
    sliderButtonDisabled: {
      backgroundColor: colors.borderRgba
    },
    slideContainer: {
      flexGrow: 1,
      marginTop: normalize(40)
    },
    spacer: {
      height: normalize(40)
    },
    termsAndConditionsCloseButton: {
      justifyContent: 'center',
      height: normalize(40),
      position: 'absolute',
      right: 0,
      width: normalize(40)
    }
  } as const);
