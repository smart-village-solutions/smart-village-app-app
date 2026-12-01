import PropTypes from 'prop-types';
import React, { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert, DeviceEventEmitter, ScrollView } from 'react-native';

import {
  BoldText,
  Button,
  ButtonVariants,
  DateTimeInput,
  DefaultKeyboardAvoidingView,
  HtmlView,
  Input,
  LoadingSpinner,
  RegularText,
  SafeAreaViewFlex,
  Wrapper
} from '../components';
import { texts } from '../config/texts';
import { GIFT_SERIES_REFRESHED } from '../giftSeries/GiftSeriesRuntime';
import { localDateKey, nextBirthday, nextGiftAge, parseBirthDate } from '../giftSeries/plan';
import { addGiftSeries, deleteGiftSeries, refreshGiftSeries } from '../giftSeries/reminders';
import { useGiftSeriesConfig } from '../giftSeries/useGiftSeriesConfig';
import { formatDate } from '../helpers/formatHelper';
import { useStaticContent } from '../hooks/staticContent';
import { showSystemPermissionMissingDialog } from '../pushNotifications/PermissionHandling';

const copy = texts.giftSeries;
const cancel = texts.accessibilityLabels.actions.cancel;

const GiftSeriesForm = ({ onSave, onCancel, busy }) => {
  const {
    control,
    setValue,
    handleSubmit,
    formState: { errors }
  } = useForm({
    defaultValues: { firstName: '', birthDate: null }
  });
  const birthDate = useWatch({ control, name: 'birthDate' });
  return (
    <Wrapper>
      <BoldText accessibilityRole="header">{copy.add}</BoldText>
      <Input
        name="firstName"
        control={control}
        label={texts.profile.firstName}
        rules={{ required: true, validate: (value) => !!value.trim() }}
        autoCapitalize="words"
        autoCorrect={false}
        errorMessage={errors.firstName && copy.firstNameRequired}
      />
      <DateTimeInput
        name="birthDate"
        control={control}
        errors={errors}
        required
        mode="date"
        label={texts.profile.birthday}
        placeholder={texts.profile.birthday}
        maximumDate={new Date()}
        value={birthDate}
        onChange={(date) => setValue('birthDate', date, { shouldValidate: true })}
      />
      <Button title={copy.save} disabled={busy} onPress={handleSubmit(onSave)} />
      <Button title={cancel} disabled={busy} invert onPress={onCancel} />
    </Wrapper>
  );
};

GiftSeriesForm.propTypes = {
  busy: PropTypes.bool.isRequired,
  onCancel: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired
};

const ChildRow = ({ child, config, onDelete, busy }) => {
  const next = nextBirthday(child.birthDate, new Date(), config.hour);
  return (
    <Wrapper>
      <BoldText accessibilityRole="header">{child.firstName}</BoldText>
      <RegularText>
        {texts.profile.birthday}: {formatDate(parseBirthDate(child.birthDate).toDate())}
      </RegularText>
      <RegularText>
        {copy.nextBirthday}: {formatDate(next.date)}
      </RegularText>
      {nextGiftAge(child.firstGiftAge, next.age, config.intervalYears) > config.maxAge && (
        <RegularText>{copy.ended}</RegularText>
      )}
      <Button
        title={copy.remove}
        accessibilityLabel={copy.deleteLabel(child.firstName)}
        disabled={busy}
        small
        invert
        variant={ButtonVariants.DELETE}
        onPress={() =>
          Alert.alert(copy.deleteTitle, copy.deleteBody(child.firstName), [
            { text: cancel, style: 'cancel' },
            { text: copy.remove, style: 'destructive', onPress: () => onDelete(child.id) }
          ])
        }
      />
    </Wrapper>
  );
};

ChildRow.propTypes = {
  config: PropTypes.shape({
    hour: PropTypes.number.isRequired,
    intervalYears: PropTypes.number.isRequired,
    maxAge: PropTypes.number.isRequired
  }).isRequired,
  child: PropTypes.shape({
    id: PropTypes.string.isRequired,
    firstName: PropTypes.string.isRequired,
    birthDate: PropTypes.string.isRequired,
    firstGiftAge: PropTypes.number.isRequired
  }).isRequired,
  busy: PropTypes.bool.isRequired,
  onDelete: PropTypes.func.isRequired
};

const GiftSeriesManager = ({ config }) => {
  const { data: content } = useStaticContent({ name: config.contentName, type: 'json' });
  const [state, setState] = useState();
  const [storageError, setStorageError] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  useEffect(() => {
    let active = true;
    const update = (result) => {
      if (active) {
        if (result) setState(result);
        setStorageError(!result);
      }
    };
    const subscription = DeviceEventEmitter.addListener(GIFT_SERIES_REFRESHED, update);
    void refreshGiftSeries().then(update, () => update(undefined));
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const run = async (operation, afterSuccess) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try {
      const result = await operation();
      setState(result);
      setStorageError(false);
      afterSuccess?.(result);
    } catch {
      setStorageError(true);
    } finally {
      setBusy(false);
      working.current = false;
    }
  };

  const retry = () => run(refreshGiftSeries);
  const save = ({ firstName, birthDate }) =>
    run(
      () => addGiftSeries(firstName, localDateKey(birthDate)),
      (result) => {
        setAdding(false);
        if (result.status === 'permission') showSystemPermissionMissingDialog();
      }
    );

  return (
    <SafeAreaViewFlex>
      <DefaultKeyboardAvoidingView>
        <ScrollView keyboardShouldPersistTaps="handled">
          {!!content?.forAbove && (
            <Wrapper>
              <HtmlView html={content.forAbove} />
            </Wrapper>
          )}
          {storageError && (
            <Wrapper>
              <RegularText accessibilityRole="alert">{copy.storageError}</RegularText>
              <Button title={copy.retry} onPress={retry} disabled={busy} />
            </Wrapper>
          )}
          <LoadingSpinner loading={!state && !storageError} />
          {state &&
            (adding ? (
              <GiftSeriesForm onSave={save} onCancel={() => setAdding(false)} busy={busy} />
            ) : (
              <>
                {!state.children.length && (
                  <Wrapper>
                    <RegularText>{copy.empty}</RegularText>
                  </Wrapper>
                )}
                {state.children.map((child) => (
                  <ChildRow
                    key={child.id}
                    child={child}
                    config={config}
                    busy={busy}
                    onDelete={(id) => run(() => deleteGiftSeries(id))}
                  />
                ))}
                {state.status !== 'ready' && (
                  <Wrapper>
                    <RegularText accessibilityRole="alert">{copy[state.status]}</RegularText>
                    {state.status === 'permission' && (
                      <Button
                        title={texts.pushNotifications.settings}
                        onPress={showSystemPermissionMissingDialog}
                      />
                    )}
                    {state.status === 'failed' && (
                      <Button title={copy.retry} disabled={busy} onPress={retry} />
                    )}
                  </Wrapper>
                )}
                <Wrapper>
                  <Button title={copy.add} disabled={busy} onPress={() => setAdding(true)} />
                </Wrapper>
              </>
            ))}
          {!!content?.forBelow && (
            <Wrapper>
              <HtmlView html={content.forBelow} />
            </Wrapper>
          )}
        </ScrollView>
      </DefaultKeyboardAvoidingView>
    </SafeAreaViewFlex>
  );
};

GiftSeriesManager.propTypes = {
  config: PropTypes.shape({ contentName: PropTypes.string.isRequired }).isRequired
};

export const GiftSeriesScreen = () => {
  const config = useGiftSeriesConfig();
  if (config) return <GiftSeriesManager config={config} />;
  return (
    <SafeAreaViewFlex>
      <Wrapper>
        <RegularText>{copy.disabled}</RegularText>
      </Wrapper>
    </SafeAreaViewFlex>
  );
};
