import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { decodeHTMLStrict } from 'entities';
import { useFocusEffect } from 'expo-router/react-navigation';
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  DeviceEventEmitter,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions
} from 'react-native';
import { Divider, ListItem } from 'react-native-elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from 'react-query';

import { Icon, consts, normalize, texts } from '../config';
import { SETTINGS_SCREENS } from '../config/settingsScreens';
import { parseListItemsFromQuery } from '../helpers';
import {
  CategorySubscription,
  EventReminderModes,
  EventReminderSettingsState,
  defaultEventReminderRule,
  previewCategoryReminders,
  summarizeCategoryPlan
} from '../helpers/eventReminderPlan';
import {
  EVENT_REMINDER_TIME_ZONE,
  EventOccurrence,
  EventReminderCategory,
  EventReminderListDetails,
  EventReminderRule,
  RelativeEventReminderRule,
  eventLocalTimestamp,
  eventOccurrenceKey,
  getEventOccurrences,
  getEventReminderCategories,
  getEventLocalDateTime,
  getReminderTimestamp,
  isValidReminderTimestamp,
  occurrenceEndForReminders,
  shiftEventCalendarDate
} from '../helpers/eventReminderTime';
import { useTheme } from '../hooks/useTheme';
import { NetworkContext } from '../NetworkProvider';
import {
  EVENT_REMINDERS_CHANGED,
  SingleEventReminder,
  getEventReminderModes,
  getEventReminderPermission,
  pauseEventCategorySubscription,
  pauseEventReminder,
  readEventReminderSettings,
  saveEventCategorySubscription,
  saveEventReminder,
  setEventCategoryExclusion
} from '../pushNotifications/EventReminderLocalNotifications';
import {
  fetchEventCategorySnapshot,
  fetchEventReminderCategories
} from '../queries/eventReminderRecords';
import { QUERY_TYPES } from '../queries/types';
import { SettingsContext } from '../SettingsProvider';
import { ScreenName } from '../types';

import type { BookmarkPress } from './bookmarks/BookmarkHeader';
import { Button } from './Button';
import { EmptyMessage } from './EmptyMessage';
import { ListComponent } from './ListComponent';
import { Modal } from './Modal';
import { Radiobutton } from './Radiobutton';
import { SectionHeader } from './SectionHeader';
import { ReminderLeadDaysPicker } from './ReminderLeadDaysPicker';
import { SettingsToggle } from './SettingsToggle';
import { BoldText, RegularText } from './Text';
import { TextListItem } from './TextListItem';
import { Wrapper, WrapperHorizontal, WrapperRow } from './Wrapper';

const copy = texts.eventReminders;
const timeFormat = new Intl.DateTimeFormat('de-DE', {
  timeZone: EVENT_REMINDER_TIME_ZONE,
  dateStyle: 'medium',
  timeStyle: 'short'
});
const formatTime = (timestamp: number) => timeFormat.format(timestamp);
const formatDate = (date: string) => date.split('-').reverse().join('.');

const formatOccurrence = ({ date, time }: EventOccurrence) =>
  `${formatDate(date)}, ${time ?? copy.noTime}`;

const describeReminder = ({ occurrence, rule, status }: SingleEventReminder) =>
  status === 'scheduled'
    ? copy.scheduled(formatTime(getReminderTimestamp(occurrence, rule)))
    : copy[status];

const defaultRule = defaultEventReminderRule;
const maxEventLeadDays = 14;

const presetRule = (occurrence: EventOccurrence, leadDays: number): EventReminderRule => {
  if (leadDays !== 0 || !occurrence.time) return { kind: 'relative', leadDays };
  const start = eventLocalTimestamp(occurrence.date, occurrence.time);
  const midnight = eventLocalTimestamp(occurrence.date, '00:00');
  const { time } = getEventLocalDateTime(Math.max(midnight, start - 60 * 60 * 1000));
  return { kind: 'relative', leadDays, time };
};

type ListNavigation = React.ComponentProps<typeof TextListItem>['navigation'];
const emptySingles: EventReminderSettingsState['singles'] = {};

const useEventReminders = ({ singleEnabled, categoryEnabled }: EventReminderModes) => {
  const [settings, setSettings] = useState<EventReminderSettingsState>();
  const [readFailed, setReadFailed] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let requestId = 0;
    const read = async () => {
      const id = ++requestId;
      try {
        const records = await readEventReminderSettings();
        if (requestId === id) {
          setSettings(records);
          setReadFailed(false);
          setNow(Date.now());
        }
      } catch {
        if (requestId === id) setReadFailed(true);
      }
    };
    const listener = DeviceEventEmitter.addListener(EVENT_REMINDERS_CHANGED, () => void read());
    void read();
    return () => {
      ++requestId;
      listener.remove();
    };
  }, []);
  return {
    settings: categoryEnabled ? settings : undefined,
    reminders: (singleEnabled ? settings?.singles : undefined) ?? emptySingles,
    readFailed,
    now
  };
};

const useCategoryPreview = (
  categoryId: string | undefined,
  rule: RelativeEventReminderRule,
  now: number,
  subscription?: CategorySubscription
) => {
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const online = Boolean(isConnected && isMainserverUp);
  const { data, isFetching } = useQuery(
    ['event-reminder-category-preview', categoryId],
    () => fetchEventCategorySnapshot(categoryId as string),
    { enabled: !!categoryId && online, retry: false, staleTime: 15000 }
  );
  const occurrences = useMemo(() => {
    if (!data) return Object.values(subscription?.occurrences ?? {});
    const matched = data.records.filter((record) =>
      getEventReminderCategories(record).some(({ id }) => id === categoryId)
    );
    return matched.flatMap(getEventOccurrences);
  }, [categoryId, data, subscription]);

  const through = data?.coverageThrough ?? subscription?.sourceCoverageThrough;
  const preview = useMemo(
    () => previewCategoryReminders(occurrences, rule, now, through),
    [occurrences, rule, now, through]
  );
  return { data, preview, isFetching, known: !!through };
};

const joinStatusLines = (...lines: (string | undefined)[]) => lines.filter(Boolean).join('\n');

const describeCategoryPreview = (
  { known, preview, isFetching }: ReturnType<typeof useCategoryPreview>,
  category?: EventReminderCategory
) => {
  if (!category) return copy.selectCategory;
  if (!known) return isFetching ? copy.categoryPreviewLoading : copy.categoryPreviewUnavailable;
  return joinStatusLines(
    copy.categoryPreviewCount(preview.count),
    preview.next ? copy.categoryNext(formatTime(preview.next)) : undefined
  );
};

type MissingPermission = 'system' | 'app';

const getPermissionSettingsAction = (permission: MissingPermission, navigation: ListNavigation) =>
  permission === 'app'
    ? {
        text: copy.appSettings,
        onPress: () =>
          navigation.navigate(ScreenName.Settings, {
            setting: SETTINGS_SCREENS.PERSONALIZED_PUSH,
            title: texts.settingsTitles.pushNotifications
          })
      }
    : {
        text: copy.systemSettings,
        onPress: () => void Linking.openSettings().catch(() => undefined)
      };

const getPermissionMessage = (permission: MissingPermission) =>
  permission === 'app' ? copy.appPermission : copy.systemPermission;

const notifyPermissionMissing = (permission: MissingPermission, navigation: ListNavigation) => {
  Alert.alert(copy.title, getPermissionMessage(permission), [
    { text: copy.cancel, style: 'cancel' },
    getPermissionSettingsAction(permission, navigation)
  ]);
};

type BookmarkEditor = {
  isNew: boolean;
  occurrences: EventOccurrence[];
  reminders: EventReminderSettingsState['singles'];
  listsWithoutArrows?: boolean;
  readFailed: boolean;
  remove: () => void;
};

type EditorProps = {
  modes: EventReminderModes;
  occurrence?: EventOccurrence;
  reminder?: SingleEventReminder;
  details?: EventReminderListDetails;
  categories?: EventReminderCategory[];
  category?: EventReminderCategory;
  settings?: EventReminderSettingsState;
  navigation: ListNavigation;
  close: () => void;
  presentation?: 'modal' | 'category';
  bookmark?: BookmarkEditor;
  notificationsAllowed?: boolean;
};

const categoryTimeReference = (now: number, time = '12:00') =>
  eventLocalTimestamp(shiftEventCalendarDate(getEventLocalDateTime(now).date, 1), time);

/* The same editor keeps the preview and picker in one place for both reminder scopes. */
/* eslint-disable complexity */
const EventReminderEditor = ({
  occurrence: initialOccurrence,
  reminder: initialReminder,
  details,
  categories = [],
  category,
  settings,
  modes,
  navigation,
  close,
  presentation = 'modal',
  bookmark,
  notificationsAllowed = false
}: EditorProps) => {
  const { colors, isDark } = useTheme();
  const { height } = useWindowDimensions();
  const { bottom, top } = useSafeAreaInsets();
  const scrollView = useRef<ScrollView>(null);
  const [bookmarkOccurrence, setBookmarkOccurrence] = useState(initialOccurrence);
  const [choosingOccurrence, setChoosingOccurrence] = useState(!!bookmark && !initialOccurrence);
  const occurrence = bookmark ? bookmarkOccurrence : initialOccurrence;
  const reminder =
    bookmark && occurrence ? bookmark.reminders[eventOccurrenceKey(occurrence)] : initialReminder;
  const [rule, setRule] = useState(reminder?.rule ?? defaultRule);
  const [selectedCategoryMode, setCategoryMode] = useState(false);
  const categoryMode =
    !!category ||
    (modes.categoryEnabled &&
      !!categories.length &&
      (!modes.singleEnabled || selectedCategoryMode));
  const initialCategory = category ?? (categories.length === 1 ? categories[0] : undefined);
  const initialRule =
    (initialCategory && settings?.subscriptions[initialCategory.id]?.rule) ?? defaultRule;
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [categoryTime, setCategoryTime] = useState(initialRule.time);
  const [leadDays, setLeadDays] = useState(initialRule.leadDays);
  const [picker, setPicker] = useState<'date' | 'time'>();
  const [saving, setSaving] = useState(false);
  const [showCategoryDetails, setShowCategoryDetails] = useState(false);
  const [message, setMessage] = useState<string>();
  const [missingPermission, setMissingPermission] = useState<MissingPermission>();
  const [now] = useState(Date.now);
  const subscription = selectedCategory && settings?.subscriptions[selectedCategory.id];
  const currentReminder = reminder?.status === 'elapsed' ? undefined : reminder;
  const categoryPage = presentation === 'category';
  const categoryActive = !!subscription && !subscription.paused;
  const showRuleControls = !categoryPage || (categoryActive && notificationsAllowed);
  const savedCategoryRule = subscription?.rule ?? defaultRule;
  const showCategoryPreview =
    !categoryPage ||
    leadDays !== savedCategoryRule.leadDays ||
    categoryTime !== savedCategoryRule.time;
  const permissionSettings =
    missingPermission && getPermissionSettingsAction(missingPermission, navigation);
  const categoryRule = useMemo<RelativeEventReminderRule>(
    () => ({
      kind: 'relative',
      leadDays,
      time: categoryTime
    }),
    [categoryTime, leadDays]
  );
  const preview = useCategoryPreview(
    categoryMode ? selectedCategory?.id : undefined,
    categoryRule,
    now,
    subscription
  );
  const when =
    occurrence && !categoryMode
      ? getReminderTimestamp(occurrence, rule)
      : categoryTimeReference(now, categoryTime);
  const valid = categoryMode
    ? !!selectedCategory
    : !!occurrence && isValidReminderTimestamp(occurrence, when, now);
  const saveLabel = !categoryMode && reminder?.status === 'paused' ? copy.resume : copy.save;
  const maxHeight = height - top - bottom - normalize(32);
  const isAndroidPickerOpen = presentation === 'modal' && Platform.OS === 'android' && !!picker;
  const selectedLeadDays = categoryMode
    ? leadDays
    : rule.kind === 'relative'
    ? rule.leadDays
    : undefined;
  const hasReminder = categoryMode ? categoryActive : !!currentReminder;
  const cancelLabel =
    bookmark && (bookmark.isNew || !hasReminder) ? copy.bookmarkReminderOnly : copy.cancel;
  const local = getEventLocalDateTime(when);
  const fields = [
    { mode: 'date', title: copy.date, label: copy.changeDate, value: formatDate(local.date) },
    { mode: 'time', title: copy.time, label: copy.changeTime, value: local.time }
  ] as const;
  const visibleFields = categoryMode
    ? fields.filter(({ mode }) => mode === 'time' && !!categoryTime)
    : fields;
  const feedback =
    message ?? (!choosingOccurrence && !categoryMode && !valid ? copy.invalid : undefined);
  const occurrenceKey = occurrence && eventOccurrenceKey(occurrence);
  const excluded = !!occurrenceKey && !!settings?.exclusions[occurrenceKey];
  const canExclude =
    modes.categoryEnabled &&
    !!occurrence &&
    (excluded || categories.some(({ id }) => !!settings?.subscriptions[id]));

  const chooseOccurrence = (next: EventOccurrence) => {
    setBookmarkOccurrence(next);
    setRule(bookmark?.reminders[eventOccurrenceKey(next)]?.rule ?? defaultRule);
    setPicker(undefined);
    setMessage(undefined);
    setChoosingOccurrence(false);
  };

  const chooseCategory = (category: EventReminderCategory) => {
    const next = settings?.subscriptions[category.id]?.rule ?? defaultRule;
    setSelectedCategory(category);
    setCategoryTime(next.time);
    setLeadDays(next.leadDays);
    setMessage(undefined);
  };

  const changeScope = (category: boolean) => {
    setCategoryMode(category);
    setPicker(undefined);
    setMessage(undefined);
  };

  const changePickedValue = (mode: 'date' | 'time', value: Date) => {
    setMessage(undefined);
    if (categoryMode) {
      setCategoryTime(getEventLocalDateTime(value.getTime()).time);
    } else if (mode === 'time' && rule.kind === 'relative') {
      setRule({ ...rule, time: getEventLocalDateTime(value.getTime()).time });
    } else {
      setRule({ kind: 'absolute', timestamp: Math.floor(value.getTime() / 60000) * 60000 });
    }
  };

  const openAndroidPicker = (mode: 'date' | 'time') => {
    DateTimePickerAndroid.open({
      mode,
      value: new Date(Math.max(now, when)),
      timeZoneName: EVENT_REMINDER_TIME_ZONE,
      onDismiss: () => setPicker(undefined),
      onValueChange: (_, value) => {
        changePickedValue(mode, value);
        setPicker(undefined);
      }
    });
  };

  const togglePicker = (mode: 'date' | 'time') => {
    if (Platform.OS === 'android' && presentation !== 'modal') openAndroidPicker(mode);
    else setPicker((current) => (current === mode ? undefined : mode));
  };

  const selectPreset = (days: number) => {
    setPicker(undefined);
    setMessage(undefined);
    if (categoryMode) setLeadDays(days);
    else if (occurrence) setRule(presetRule(occurrence, days));
  };

  const save = async ({ activateCategory = false } = {}) => {
    setSaving(true);
    setMessage(undefined);
    setMissingPermission(undefined);
    try {
      const status =
        categoryMode && selectedCategory
          ? await saveEventCategorySubscription(
              selectedCategory,
              activateCategory ? savedCategoryRule : categoryRule,
              preview.data,
              modes,
              {
                paused: false
              }
            )
          : occurrence
          ? await saveEventReminder(occurrence, rule, modes, details)
          : 'invalid';
      if (status === 'permission') {
        const permission = await getEventReminderPermission();
        const missing = permission === 'app' ? 'app' : 'system';
        if (bookmark) setMissingPermission(missing);
        else notifyPermissionMissing(missing, navigation);
      } else if (status === 'scheduled' || status === 'capacity' || status === 'saved') {
        if (!activateCategory) close();
      } else setMessage(copy[status]);
    } catch {
      setMessage(copy.failed);
    } finally {
      setSaving(false);
    }
  };

  const activateCategory = (revert: () => void) => {
    revert();
    setLeadDays(savedCategoryRule.leadDays);
    setCategoryTime(savedCategoryRule.time);
    setPicker(undefined);
    setShowCategoryDetails(false);
    void save({ activateCategory: true });
  };

  const removeLabel = categoryMode ? copy.categoryRemove : copy.remove;
  const confirmChange = (
    label: string,
    description: string,
    change: () => Promise<unknown>,
    closeOnSuccess = true
  ) => {
    Alert.alert(label, description, [
      { text: copy.cancel, style: 'cancel' },
      {
        text: label,
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          try {
            await change();
            if (closeOnSuccess) close();
          } catch {
            setMessage(copy.failed);
          } finally {
            setSaving(false);
          }
        }
      }
    ]);
  };

  const remove = () => {
    if (categoryMode && selectedCategory) {
      confirmChange(
        removeLabel,
        copy.categoryConfirmRemove,
        () => pauseEventCategorySubscription(selectedCategory.id, modes),
        !categoryPage
      );
    } else if (occurrence) {
      confirmChange(removeLabel, copy.confirmRemove, () => pauseEventReminder(occurrence, modes));
    }
  };

  const toggleExclusion = async () => {
    if (!occurrence) return;
    setSaving(true);
    try {
      await setEventCategoryExclusion(occurrence, !excluded, modes);
      close();
    } catch {
      setMessage(copy.failed);
    } finally {
      setSaving(false);
    }
  };

  const confirmedPlan =
    categoryPage && showRuleControls && categoryActive && settings
      ? summarizeCategoryPlan(settings.categoryPlan, subscription.category.id, now)
      : undefined;
  const confirmedNext = confirmedPlan?.next;
  const confirmedCoverage = confirmedPlan?.coverage;
  const confirmedStatus = confirmedPlan
    ? joinStatusLines(
        copy.categoryPlanned(confirmedPlan.scheduled),
        confirmedNext ? copy.categoryNext(formatTime(confirmedNext)) : undefined,
        confirmedPlan.pending ? copy.categoryNotPlanned(confirmedPlan.pending) : undefined
      )
    : undefined;
  const categorySyncStatus =
    showRuleControls && categoryActive
      ? subscription.syncStatus === 'failed'
        ? copy.categorySyncFailed
        : subscription.syncStatus === 'pending'
        ? copy.categorySyncPending
        : undefined
      : undefined;
  const categoryStatus = joinStatusLines(
    !showRuleControls
      ? notificationsAllowed
        ? undefined
        : copy.permission
      : showCategoryPreview
      ? describeCategoryPreview(preview, selectedCategory)
      : confirmedStatus,
    categoryPage ? categorySyncStatus : undefined
  );
  const categoryDetails = joinStatusLines(
    confirmedCoverage
      ? copy.categoryCoverage(formatTime(confirmedCoverage))
      : confirmedPlan?.scheduled || confirmedPlan?.pending
      ? copy.categoryNoCoverage
      : undefined,
    subscription?.syncedAt ? copy.categorySyncedAt(formatTime(subscription.syncedAt)) : undefined,
    copy.categoryUpdateHint
  );
  const DetailsIcon = showCategoryDetails ? Icon.ArrowUp : Icon.ArrowDown;

  const renderFooter = () => (
    <WrapperHorizontal style={styles.footer}>
      {!choosingOccurrence && (
        <>
          {categoryMode ? (
            !!categoryStatus && (
              <RegularText small lighter accessibilityLiveRegion="polite">
                {categoryStatus}
              </RegularText>
            )
          ) : (
            <BoldText small accessibilityLiveRegion="polite">
              {copy.preview(formatTime(when))}
            </BoldText>
          )}
          {categoryPage && showRuleControls && (
            <View>
              <ListItem
                accessibilityLabel={copy.categoryDetails}
                accessibilityRole="button"
                accessibilityState={{ expanded: showCategoryDetails }}
                containerStyle={[styles.field, { backgroundColor: colors.transparent }]}
                onPress={() => setShowCategoryDetails((value) => !value)}
                underlayColor={colors.background}
              >
                <WrapperRow itemsCenter style={styles.fieldContents}>
                  <ListItem.Content>
                    <RegularText small>{copy.categoryDetails}</RegularText>
                  </ListItem.Content>
                  <DetailsIcon color={colors.text} size={normalize(18)} />
                </WrapperRow>
              </ListItem>
              {showCategoryDetails && (
                <RegularText small lighter>
                  {categoryDetails}
                </RegularText>
              )}
            </View>
          )}
          {!!feedback && (
            <RegularText small error accessibilityLiveRegion="assertive" accessibilityRole="alert">
              {feedback}
            </RegularText>
          )}
          {missingPermission && permissionSettings && (
            <>
              <RegularText small accessibilityLiveRegion="assertive" accessibilityRole="alert">
                {getPermissionMessage(missingPermission)}
              </RegularText>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={permissionSettings.text}
                onPress={() => {
                  close();
                  permissionSettings.onPress();
                }}
                style={styles.removeLink}
              >
                <BoldText small primary>
                  {permissionSettings.text}
                </BoldText>
              </TouchableOpacity>
            </>
          )}
          {showRuleControls && (
            <Button
              accessibilityHint={undefined}
              accessibilityLabel={saveLabel}
              disabled={saving || !valid}
              onPress={() => void save()}
              small={false}
              smallest={false}
              title={saveLabel}
            />
          )}
        </>
      )}
      {showRuleControls && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={cancelLabel}
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={close}
          style={[styles.footerLink, choosingOccurrence && styles.occurrenceFooterLink]}
        >
          <BoldText small primary underline>
            {cancelLabel}
          </BoldText>
        </TouchableOpacity>
      )}
      {bookmark && !bookmark.isNew && (
        <WrapperRow center>{renderRemoveAction(copy.bookmarkRemove, bookmark.remove)}</WrapperRow>
      )}
    </WrapperHorizontal>
  );

  const renderInlinePicker = () =>
    picker &&
    Platform.OS !== 'android' && (
      <DateTimePicker
        key={picker}
        mode={picker}
        accessibilityLabel={picker === 'date' ? copy.changeDate : copy.changeTime}
        display="spinner"
        textColor={colors.text}
        themeVariant={isDark ? 'dark' : 'light'}
        value={new Date(when)}
        timeZoneName={EVENT_REMINDER_TIME_ZONE}
        onValueChange={(_, value) => changePickedValue(picker, value)}
      />
    );

  const renderScopeOptions = () => (
    <WrapperHorizontal style={styles.presets}>
      {!category && modes.singleEnabled && modes.categoryEnabled && !!categories.length && (
        <>
          <BoldText small>{copy.reminderScope}</BoldText>
          <View accessibilityLabel={copy.reminderScope} accessibilityRole="radiogroup">
            <Radiobutton
              containerStyle={styles.radio}
              disabled={saving}
              onPress={() => changeScope(false)}
              selected={!categoryMode}
              title={copy.singleScope}
            />
            <Radiobutton
              containerStyle={styles.radio}
              disabled={saving}
              onPress={() => changeScope(true)}
              selected={categoryMode}
              title={copy.categoryScope}
            />
          </View>
        </>
      )}
      {categoryMode && (
        <>
          {!categoryPage && !!selectedCategory && (
            <BoldText small>{copy.categoryName(decodeHTMLStrict(selectedCategory.name))}</BoldText>
          )}
          {categories.length > 1 && (
            <View accessibilityLabel={copy.selectCategory} accessibilityRole="radiogroup">
              {categories.map((category) => (
                <Radiobutton
                  key={category.id}
                  containerStyle={styles.radio}
                  disabled={saving}
                  onPress={() => chooseCategory(category)}
                  selected={category.id === selectedCategory?.id}
                  title={decodeHTMLStrict(category.name)}
                />
              ))}
            </View>
          )}
          {!categoryPage && (
            <RegularText small lighter>
              {copy.categoryUpdateHint}
            </RegularText>
          )}
        </>
      )}
    </WrapperHorizontal>
  );

  const renderCategoryTimeOptions = () => (
    <WrapperHorizontal>
      <SettingsToggle
        needsConnection={false}
        item={{
          bottomDivider: true,
          description: !categoryTime ? copy.categoryStartTime : undefined,
          isDisabled: saving,
          title: copy.categoryFixedTime,
          value: !!categoryTime,
          onActivate: () => setCategoryTime('12:00'),
          onDeactivate: () => {
            setCategoryTime(undefined);
            setPicker(undefined);
          }
        }}
      />
    </WrapperHorizontal>
  );

  const renderRemoveAction = (label: string, onPress: () => void) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: saving }}
      disabled={saving}
      onPress={onPress}
      style={styles.removeLink}
    >
      <BoldText small error>
        {label}
      </BoldText>
    </TouchableOpacity>
  );

  const renderOccurrenceActions = () => (
    <>
      {(categoryMode
        ? categoryActive && !categoryPage
        : !!currentReminder && currentReminder.status !== 'paused') &&
        renderRemoveAction(removeLabel, remove)}
      {(!categoryMode || !modes.singleEnabled) && canExclude && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={excluded ? copy.categoryIncludeAgain : copy.categoryExclude}
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={toggleExclusion}
          style={styles.removeLink}
        >
          <BoldText small primary>
            {excluded ? copy.categoryIncludeAgain : copy.categoryExclude}
          </BoldText>
        </TouchableOpacity>
      )}
    </>
  );

  const editor = (
    <>
      {!!occurrence && (
        <WrapperHorizontal style={styles.eventContext}>
          <BoldText>{occurrence.title}</BoldText>
          <RegularText small lighter>
            {formatOccurrence(occurrence)}
          </RegularText>
          {bookmark && bookmark.occurrences.length > 1 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={copy.occurrence}
              disabled={saving}
              accessibilityState={{ disabled: saving }}
              onPress={() => {
                setPicker(undefined);
                setChoosingOccurrence(true);
              }}
              style={styles.removeLink}
            >
              <BoldText small primary>
                {copy.occurrence}
              </BoldText>
            </TouchableOpacity>
          )}
        </WrapperHorizontal>
      )}
      {!categoryPage && (categoryMode || !!categories.length) && renderScopeOptions()}
      {!categoryMode && !!reminder && (
        <WrapperHorizontal style={styles.eventContext}>
          <RegularText small lighter accessibilityLiveRegion="polite">
            {describeReminder(reminder)}
          </RegularText>
        </WrapperHorizontal>
      )}
      <WrapperHorizontal>
        <ListItem
          bottomDivider
          containerStyle={[styles.field, { backgroundColor: colors.transparent }]}
        >
          <WrapperRow itemsCenter style={styles.fieldContents}>
            <ListItem.Content>
              <BoldText small>{categoryMode ? copy.categoryLeadTime : copy.leadTime}</BoldText>
            </ListItem.Content>
            <ReminderLeadDaysPicker
              isDisabled={saving || (categoryMode && !selectedCategory)}
              labels={{
                sameDay: copy.sameDay,
                oneDayBefore: copy.oneDay,
                xDaysBefore: copy.daysBefore
              }}
              maxLeadDays={maxEventLeadDays}
              onSelectLeadDays={selectPreset}
              selectedLeadDays={selectedLeadDays}
              unselectedLabel={copy.custom}
            />
          </WrapperRow>
        </ListItem>
      </WrapperHorizontal>
      {categoryMode && renderCategoryTimeOptions()}
      <WrapperHorizontal>
        {visibleFields.map(({ mode, title, label, value }) => (
          <ListItem
            key={mode}
            accessibilityLabel={`${label}, ${value}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, expanded: picker === mode }}
            bottomDivider
            containerStyle={[styles.field, { backgroundColor: colors.transparent }]}
            disabled={saving}
            onPress={() => togglePicker(mode)}
            underlayColor={colors.background}
          >
            <WrapperRow itemsCenter style={styles.fieldContents}>
              <ListItem.Content>
                <BoldText small>{title}</BoldText>
              </ListItem.Content>
              <RegularText small primary>
                {value}
              </RegularText>
              <Icon.ArrowRight color={colors.text} size={normalize(18)} />
            </WrapperRow>
          </ListItem>
        ))}
        {renderInlinePicker()}
        {renderOccurrenceActions()}
      </WrapperHorizontal>
    </>
  );

  if (categoryPage) {
    return (
      <ScrollView contentContainerStyle={styles.editorContent}>
        <WrapperHorizontal>
          <SettingsToggle
            needsConnection={false}
            item={{
              bottomDivider: true,
              isDisabled: saving || !settings || (!notificationsAllowed && !categoryActive),
              title: copy.categoryNotifications,
              value: categoryActive,
              onActivate: activateCategory,
              onDeactivate: (revert: () => void) => {
                revert();
                remove();
              }
            }}
          />
        </WrapperHorizontal>
        {showRuleControls && editor}
        {showRuleControls || categoryStatus || feedback ? renderFooter() : null}
      </ScrollView>
    );
  }

  return (
    <Modal
      contentStyle={[styles.dialog, { maxHeight }]}
      isBackdropPress={!saving}
      isListView={false}
      isVisible={!isAndroidPickerOpen}
      onModalHide={isAndroidPickerOpen ? () => openAndroidPicker(picker) : undefined}
      onModalVisible={close}
      overlayStyle={styles.overlay}
      closeButton={renderFooter()}
    >
      <SectionHeader
        title={
          choosingOccurrence
            ? copy.occurrence
            : categoryMode
            ? subscription
              ? copy.categoryEdit
              : copy.categoryCreate
            : reminder
            ? copy.edit
            : copy.action
        }
      />
      <ScrollView
        ref={scrollView}
        style={styles.editorScroll}
        contentContainerStyle={styles.editorContent}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          if (picker) scrollView.current?.scrollToEnd({ animated: false });
        }}
      >
        {bookmark?.readFailed && (
          <WrapperHorizontal>
            <RegularText small error style={styles.detailNote}>
              {copy.failed}
            </RegularText>
          </WrapperHorizontal>
        )}
        {choosingOccurrence ? (
          <WrapperHorizontal>
            <RegularText small lighter>
              {copy.selectOccurrence}
            </RegularText>
            {bookmark?.occurrences.map((date) => (
              <TextListItem
                key={date.occurrenceId}
                item={{
                  id: date.occurrenceId,
                  routeName: ScreenName.Detail,
                  params: {},
                  isHeadlineTitle: false,
                  title: formatOccurrence(date),
                  onPress: () => chooseOccurrence(date)
                }}
                listsWithoutArrows={bookmark.listsWithoutArrows}
                navigation={navigation}
              />
            ))}
          </WrapperHorizontal>
        ) : (
          editor
        )}
      </ScrollView>
      <Divider />
    </Modal>
  );
};
/* eslint-enable complexity */

export const EventBookmarkReminder = ({
  categories,
  details,
  modes,
  listsWithoutArrows,
  navigation,
  occurrences,
  selectedOccurrenceId,
  notificationOccurrenceId,
  renderActions
}: {
  categories: EventReminderCategory[];
  details?: EventReminderListDetails;
  modes: EventReminderModes;
  listsWithoutArrows?: boolean;
  navigation: ListNavigation;
  occurrences: EventOccurrence[];
  selectedOccurrenceId?: string | number | null;
  notificationOccurrenceId?: string;
  renderActions: (onBookmarkPress?: BookmarkPress) => React.ReactNode;
}) => {
  const { settings, reminders, readFailed, now } = useEventReminders(modes);
  const [editor, setEditor] = useState<Pick<BookmarkEditor, 'isNew' | 'remove'>>();
  const future = occurrences.filter(
    (occurrence) =>
      (modes.singleEnabled || !!categories.length) && occurrenceEndForReminders(occurrence) > now
  );
  const opened = occurrences.find(({ occurrenceId }) => occurrenceId === notificationOccurrenceId);
  const preferredId = notificationOccurrenceId ?? selectedOccurrenceId;
  const selected =
    future.find(({ occurrenceId }) => occurrenceId === String(preferredId)) ??
    (future.length === 1 ? future[0] : undefined);

  const onBookmarkPress: BookmarkPress = (isBookmarked, toggleBookmark) => {
    if (!isBookmarked) toggleBookmark(false);
    setEditor({
      isNew: !isBookmarked,
      remove: () => {
        setEditor(undefined);
        toggleBookmark();
      }
    });
  };

  return (
    <>
      {renderActions(future.length ? onBookmarkPress : undefined)}
      {!!notificationOccurrenceId && (
        <WrapperHorizontal>
          <RegularText small lighter style={styles.detailNote}>
            {opened ? copy.openedOccurrence(formatOccurrence(opened)) : copy.unavailable}
          </RegularText>
        </WrapperHorizontal>
      )}
      {editor && (
        <EventReminderEditor
          occurrence={selected}
          details={details}
          categories={categories}
          modes={modes}
          settings={settings}
          navigation={navigation}
          bookmark={{ ...editor, occurrences: future, reminders, listsWithoutArrows, readFailed }}
          close={() => setEditor(undefined)}
        />
      )}
    </>
  );
};

type SettingsProps = {
  embeddedCategories?: boolean;
  listsWithoutArrows?: boolean;
  navigation: ListNavigation;
};

export const EventReminderSettings = (props: SettingsProps) => {
  const { globalSettings } = useContext(SettingsContext);
  const modes = getEventReminderModes(globalSettings);
  if (props.embeddedCategories) {
    const settings = globalSettings.settings as
      | { personalizedPush?: { categories?: { eventSectionTitle?: string } } }
      | undefined;
    const title = settings?.personalizedPush?.categories?.eventSectionTitle;
    return modes.categoryEnabled ? (
      <EventCategoryReminderList
        modes={modes}
        navigation={props.navigation}
        listsWithoutArrows={props.listsWithoutArrows}
        title={title || texts.settingsContents.personalizedPush.eventSectionTitle}
      />
    ) : null;
  }
  return modes.singleEnabled ? (
    <EventReminderList modes={modes} navigation={props.navigation} />
  ) : null;
};

const useSettingsEventCategories = (
  enabled: boolean,
  subscriptions: EventReminderSettingsState['subscriptions'] | undefined
) => {
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const online = Boolean(isConnected && isMainserverUp);
  const { data, isFetching } = useQuery(
    ['event-reminder-categories'],
    fetchEventReminderCategories,
    { enabled: enabled && online, retry: false }
  );
  const categories = new Map<string, EventReminderCategory>();
  for (const { category } of Object.values(subscriptions ?? {}))
    categories.set(category.id, category);
  for (const category of data ?? []) categories.set(category.id, category);
  const hint = !data
    ? isFetching
      ? copy.categoriesLoading
      : copy.categoriesUnavailable
    : !categories.size
    ? copy.categoryEmpty
    : undefined;
  return {
    categories: [...categories.values()]
      .map((category) => ({ category, title: decodeHTMLStrict(category.name) }))
      .sort((left, right) => left.title.localeCompare(right.title)),
    hint
  };
};

const EventCategoryReminderList = ({
  modes,
  navigation,
  listsWithoutArrows,
  title
}: {
  modes: EventReminderModes;
  navigation: ListNavigation;
  listsWithoutArrows?: boolean;
  title: string;
}) => {
  const { settings, readFailed } = useEventReminders(modes);
  const { categories, hint } = useSettingsEventCategories(
    modes.categoryEnabled,
    settings?.subscriptions
  );

  const renderCategory = ({ category, title }: (typeof categories)[number]) => {
    const { id } = category;
    const subscription = settings?.subscriptions[id];
    const status = subscription && !subscription.paused ? copy.categoryOn : copy.categoryOff;
    return (
      <TextListItem
        key={id}
        accessibilityLabel={`${title}, ${status} ${consts.a11yLabel.button}`}
        item={{
          id,
          isHeadlineTitle: false,
          params: {
            setting: SETTINGS_SCREENS.EVENT_REMINDER_CATEGORY,
            title,
            eventCategory: category
          },
          rightIcon: (
            <RegularText small lighter>
              {status}
            </RegularText>
          ),
          routeName: ScreenName.Settings,
          title
        }}
        listsWithoutArrows={listsWithoutArrows}
        navigation={navigation}
      />
    );
  };

  return (
    <>
      <Wrapper noPaddingBottom>
        <RegularText small placeholder>
          {title}
        </RegularText>
      </Wrapper>
      <WrapperHorizontal style={styles.settingsList}>
        {readFailed && (
          <RegularText small error accessibilityRole="alert">
            {copy.failed}
          </RegularText>
        )}
        {hint && <RegularText small>{hint}</RegularText>}
        {categories.map(renderCategory)}
      </WrapperHorizontal>
    </>
  );
};

export const EventCategoryReminderSettings = ({
  category,
  navigation
}: {
  category: EventReminderCategory;
  navigation: ListNavigation;
}) => {
  const { globalSettings } = useContext(SettingsContext);
  const modes = getEventReminderModes(globalSettings);
  const { settings, readFailed } = useEventReminders(modes);
  const [notificationsAllowed, setNotificationsAllowed] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let requestId = 0;
      const checkPermission = () => {
        const id = ++requestId;
        void getEventReminderPermission().then(
          (permission) => {
            if (id === requestId) setNotificationsAllowed(permission === 'allowed');
          },
          () => {
            if (id === requestId) setNotificationsAllowed(false);
          }
        );
      };
      checkPermission();
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') checkPermission();
      });
      return () => {
        ++requestId;
        listener.remove();
      };
    }, [])
  );

  if (!modes.categoryEnabled) return null;
  if (readFailed) return <EmptyMessage title={copy.failed} showIcon />;
  if (!settings) return null;

  return (
    <EventReminderEditor
      category={category}
      close={() => navigation.goBack()}
      modes={modes}
      navigation={navigation}
      notificationsAllowed={notificationsAllowed}
      presentation="category"
      settings={settings}
    />
  );
};

const EventReminderList = ({
  modes,
  navigation
}: {
  modes: EventReminderModes;
  navigation: ListNavigation;
}) => {
  const { reminders, readFailed, now } = useEventReminders(modes);
  const [editedKey, setEditedKey] = useState<string>();
  const entries = Object.values(reminders).filter(
    ({ occurrence, rule, status }) =>
      status !== 'elapsed' &&
      status !== 'paused' &&
      occurrenceEndForReminders(occurrence) > now &&
      (status === 'scheduled' ||
        status === 'review' ||
        getReminderTimestamp(occurrence, rule) > now)
  );
  const events = entries.map(({ occurrence, details }) => ({
    ...details,
    id: occurrence.eventId,
    title: occurrence.title,
    listDate: occurrence.date,
    date: { timeFrom: occurrence.time }
  }));
  const parsed = parseListItemsFromQuery(
    QUERY_TYPES.EVENT_RECORDS,
    { [QUERY_TYPES.EVENT_RECORDS]: events },
    undefined,
    { withDate: false, withTime: true }
  );
  const listItems = entries.map(({ occurrence }, index) => {
    const id = eventOccurrenceKey(occurrence);
    return { ...parsed[index], id, onPress: () => setEditedKey(id) };
  });
  const edited = entries.find(({ occurrence }) => eventOccurrenceKey(occurrence) === editedKey);

  return (
    <>
      <SectionHeader title={copy.singles} />
      <ReminderListView
        query={QUERY_TYPES.EVENT_RECORDS}
        data={listItems}
        horizontal={false}
        navigation={navigation}
        sectionByDate
        ListEmptyComponent={
          readFailed ? (
            <Wrapper>
              <RegularText small error>
                {copy.failed}
              </RegularText>
            </Wrapper>
          ) : (
            <EmptyMessage title={copy.empty} showIcon />
          )
        }
      />
      {edited && (
        <EventReminderEditor
          modes={modes}
          occurrence={edited.occurrence}
          reminder={edited}
          navigation={navigation}
          close={() => setEditedKey(undefined)}
        />
      )}
    </>
  );
};

// The JavaScript list treats its presentation and pagination props as optional.
const ReminderListView = ListComponent as React.ComponentType<
  Pick<
    React.ComponentProps<typeof ListComponent>,
    'query' | 'data' | 'horizontal' | 'navigation' | 'sectionByDate' | 'ListEmptyComponent'
  >
>;

const styles = StyleSheet.create({
  dialog: { borderRadius: normalize(8), overflow: 'hidden' },
  detailNote: { paddingBottom: normalize(8), paddingTop: normalize(8) },
  editorContent: { paddingBottom: normalize(8) },
  editorScroll: { flexShrink: 1 },
  eventContext: { gap: normalize(4), paddingBottom: normalize(12), paddingTop: normalize(8) },
  field: { minHeight: normalize(48), paddingHorizontal: 0, paddingVertical: normalize(10) },
  fieldContents: { flex: 1, gap: normalize(12) },
  footer: { gap: normalize(8), paddingBottom: normalize(8), paddingTop: normalize(12) },
  footerLink: {
    alignSelf: 'center',
    justifyContent: 'center',
    marginTop: normalize(-16),
    minHeight: normalize(44)
  },
  occurrenceFooterLink: { marginTop: 0 },
  overlay: { maxWidth: normalize(520), padding: 0, width: '92%' },
  presets: { gap: normalize(6), paddingBottom: normalize(8), paddingTop: normalize(12) },
  radio: { minHeight: normalize(44) },
  removeLink: { justifyContent: 'center', minHeight: normalize(44) },
  settingsList: { paddingBottom: normalize(16) }
});
