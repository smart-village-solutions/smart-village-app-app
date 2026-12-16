import React, { forwardRef, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useController, UseControllerProps } from 'react-hook-form';
import { StyleSheet } from 'react-native';
import { InputProps, Input as RNEInput } from 'react-native-elements';

import { AccessibilityContext } from '../../AccessibilityProvider';
import { consts, device, Icon, normalize } from '../../config';
import { useTheme } from '../../hooks/useTheme';
import { Label } from '../Label';

import { RichTextInput } from './RichTextInput';

const { a11yLabel } = consts;

const getTextFromAccessibilitySource = (value?: React.ReactNode) => {
  if (typeof value !== 'string') {
    return '';
  }

  return value.replace(/\s*\*/g, '').trim();
};

const isRequiredRule = (required: unknown) => {
  if (typeof required === 'object' && required !== null && 'value' in required) {
    return Boolean(required.value);
  }

  return Boolean(required);
};

const getInputAccessibilityLabel = ({
  accessibilityLabel,
  fieldValue,
  label,
  name,
  placeholder,
  required
}: {
  accessibilityLabel?: string;
  fieldValue?: string;
  label?: React.ReactNode;
  name?: string;
  placeholder?: string;
  required?: unknown;
}) => {
  if (accessibilityLabel) {
    return accessibilityLabel;
  }

  const descriptiveLabel =
    getTextFromAccessibilitySource(label) ||
    getTextFromAccessibilitySource(placeholder) ||
    a11yLabel[name];
  const requiredSuffix = isRequiredRule(required) ? ` ${a11yLabel.required}` : '';

  const valueSuffix = fieldValue ? `: ${fieldValue}` : '';

  return `${descriptiveLabel}${requiredSuffix} ${a11yLabel.textInput}${valueSuffix}`.trim();
};

type Props = InputProps &
  UseControllerProps & {
    validate?: boolean;
    hidden?: boolean;
    row?: boolean;
    chat?: boolean;
    boldLabel?: boolean;
    regularTextSize?: boolean;
    richText?: boolean;
  };

/* eslint-disable complexity */
export const Input = forwardRef(
  (
    {
      control,
      name,
      rules,
      label,
      boldLabel = true,
      regularTextSize = false,
      validate = false,
      disabled = false,
      hidden = false,
      errorMessage,
      row = false,
      multiline = false,
      rightIcon,
      chat = false,
      richText = false,
      inputContainerStyle,
      inputStyle,
      containerStyle,
      accessibilityLabel,
      ...furtherProps
    }: Props,
    ref
  ) => {
    const { isReduceTransparencyEnabled, textScaleMultiplier = 1 } =
      useContext(AccessibilityContext);
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const regularTextStyle = regularTextSize
      ? {
          fontSize: normalize(16) * textScaleMultiplier,
          lineHeight: normalize(22) * textScaleMultiplier,
          paddingVertical: 0
        }
      : undefined;

    const { field } = control
      ? useController({
          control,
          name,
          rules
        })
      : {
          field: {
            value: furtherProps.value,
            onChange: furtherProps.onChange,
            onBlur: furtherProps.onBlur
          }
        };
    const inputRef = ref || useRef(null);
    const [isActive, setIsActive] = useState(false);
    const { fontSize, lineHeight } = regularTextStyle ?? styles.input;

    useEffect(() => {
      // NOTE: need to set the font family for android explicitly on android, because password
      // placeholder font family appears wrong otherwise
      // => https://github.com/facebook/react-native/issues/30123
      if (device.platform === 'android') {
        inputRef?.current?.setNativeProps({
          style: { fontFamily: 'regular', fontSize, lineHeight }
        });
      }
    }, [fontSize, lineHeight]);

    const inputAccessibilityState = {
      disabled,
      ...(errorMessage ? { invalid: true } : {})
    };

    if (richText) {
      return (
        <RichTextInput
          accessibilityLabel={getInputAccessibilityLabel({
            accessibilityLabel,
            fieldValue: field.value,
            label,
            name,
            placeholder: furtherProps.placeholder,
            required: rules?.required
          })}
          accessibilityState={inputAccessibilityState}
          {...{
            boldLabel,
            containerStyle,
            disabled,
            errorMessage,
            field,
            inputContainerStyle,
            isReduceTransparencyEnabled,
            label,
            ...furtherProps
          }}
        />
      );
    }

    if (chat) {
      return (
        <RNEInput
          ref={inputRef}
          value={field.value}
          onChangeText={field.onChange}
          multiline={multiline}
          {...furtherProps}
          containerStyle={[styles.container, styles.chatContainer]}
          inputContainerStyle={[styles.inputContainer, multiline && styles.inputContainerMultiline]}
          inputStyle={[
            styles.input,
            styles.chatInput,
            multiline && device.platform === 'ios' && styles.chatMultiline
          ]}
          accessibilityLabel={getInputAccessibilityLabel({
            accessibilityLabel,
            fieldValue: field.value,
            label,
            name,
            placeholder: furtherProps.placeholder,
            required: rules?.required
          })}
          accessibilityState={inputAccessibilityState}
        />
      );
    }

    const isValid = !disabled && validate && !!field.value && !errorMessage;

    return (
      <RNEInput
        ref={inputRef}
        label={label && <Label bold={boldLabel}>{label}</Label>}
        value={field.value}
        onChangeText={field.onChange}
        onBlur={(e) => {
          field.onBlur(e);
          setIsActive(false);
        }}
        onFocus={() => {
          setIsActive(true);
        }}
        disabled={disabled}
        disableFullscreenUI
        multiline={multiline}
        {...furtherProps}
        errorMessage={!isValid ? errorMessage : ''}
        scrollEnabled={multiline}
        rightIcon={
          rightIcon ||
          (isValid ? (
            <Icon.Ok color={colors.primary} />
          ) : !isValid && !!errorMessage ? (
            <Icon.AlertHexagonFilled color={colors.error} size={normalize(16)} />
          ) : undefined)
        }
        containerStyle={[
          styles.container,
          row && styles.row,
          hidden && !errorMessage && styles.containerHidden,
          containerStyle
        ]}
        inputContainerStyle={[
          styles.inputContainer,
          disabled && styles.inputContainerDisabled,
          hidden && styles.inputContainerHidden,
          multiline && styles.inputContainerMultiline,
          isActive && styles.inputContainerSuccess,
          isValid && styles.inputContainerSuccess,
          !isValid && !!errorMessage && styles.inputContainerError,
          isReduceTransparencyEnabled && styles.inputAccessibilityBorderContrast,
          inputContainerStyle
        ]}
        rightIconContainerStyle={styles.rightIconContainer}
        inputStyle={[
          styles.input,
          multiline && device.platform === 'ios' && styles.multiline,
          !isValid && !!errorMessage && styles.inputError,
          regularTextStyle,
          inputStyle
        ]}
        errorStyle={[styles.inputError, !errorMessage && styles.inputErrorHeight]}
        placeholderTextColor={colors.placeholder}
        disabledInputStyle={styles.inputDisabled}
        accessibilityLabel={getInputAccessibilityLabel({
          accessibilityLabel,
          fieldValue: field.value,
          label,
          name,
          placeholder: furtherProps.placeholder,
          required: rules?.required
        })}
        accessibilityState={inputAccessibilityState}
      />
    );
  }
);
/* eslint-enable complexity */

/* Dynamic theme styles cannot be resolved by react-native/no-unused-styles. */
/* eslint-disable react-native/no-unused-styles */
const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: 0
    },
    containerHidden: {
      height: 0
    },
    row: {
      width: '47%'
    },
    inputAccessibilityBorderContrast: {
      borderColor: colors.text
    },
    inputContainer: {
      borderBottomWidth: normalize(1),
      borderColor: colors.gray40,
      borderLeftWidth: normalize(1),
      borderRadius: normalize(8),
      borderRightWidth: normalize(1),
      borderTopWidth: normalize(1),
      height: normalize(42)
    },
    inputContainerDisabled: {
      backgroundColor: colors.gray20,
      borderColor: colors.gray60
    },
    inputContainerHidden: {
      borderBottomWidth: 0,
      borderLeftWidth: 0,
      borderRightWidth: 0,
      borderTopWidth: 0,
      display: 'none'
    },
    inputContainerMultiline: {
      height: 'auto'
    },
    inputContainerSuccess: {
      borderColor: colors.primary
    },
    inputContainerError: {
      borderColor: colors.error
    },
    rightIconContainer: {
      marginRight: 0,
      marginVertical: 0,
      paddingRight: normalize(12)
    },
    input: {
      color: colors.text,
      paddingLeft: normalize(12),
      paddingRight: normalize(6),
      paddingVertical: device.platform === 'ios' ? normalize(10) : normalize(8),
      fontFamily: 'regular',
      fontSize: normalize(14),
      lineHeight: normalize(20)
    },
    multiline: {
      paddingTop: normalize(12)
    },
    inputError: {
      color: colors.error,
      fontSize: normalize(14),
      lineHeight: normalize(20)
    },
    inputErrorHeight: {
      height: 0
    },
    inputDisabled: {
      color: colors.placeholder
    },
    chatContainer: {
      width: '90%'
    },
    chatMultiline: {
      paddingTop: normalize(8)
    },
    chatInput: {
      fontSize: normalize(12),
      paddingVertical: device.platform === 'ios' ? normalize(6) : normalize(4)
    }
  });
/* eslint-enable react-native/no-unused-styles */
