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
import { ListItem } from 'react-native-elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from 'react-query';

import { Icon, consts, normalize, texts } from '../config';
import { SETTINGS_SCREENS } from '../config/settingsScreens';
import { parseListItemsFromQuery } from '../helpers';
import {
  CategorySourceSnapshot,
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
  pauseEventRemindersForEvent,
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

const defaultRule = defaultEventReminderRule;
const maxEventLeadDays = 14;

const presetRule = (occurrence: EventOccurrence, leadDays: number): RelativeEventReminderRule => {
  if (leadDays !== 0 || !occurrence.time) return { kind: 'relative', leadDays };
  const start = eventLocalTimestamp(occurrence.date, occurrence.time);
  const midnight = eventLocalTimestamp(occurrence.date, '00:00');
  const { time } = getEventLocalDateTime(Math.max(midnight, start - 60 * 60 * 1000));
  return { kind: 'relative', leadDays, time };
};

const initialSingleRule = (occurrence?: EventOccurrence, reminder?: SingleEventReminder) => {
  if (reminder) return reminder.rule;
  if (
    occurrence &&
    !isValidReminderTimestamp(occurrence, getReminderTimestamp(occurrence, defaultRule))
  ) {
    return presetRule(occurrence, 0);
  }
  return defaultRule;
};

const getSingleLeadDays = (occurrence: EventOccurrence, rule: EventReminderRule) => {
  if (rule.kind === 'relative') return rule.leadDays;
  const { date } = getEventLocalDateTime(rule.timestamp);
  const days = (Date.parse(occurrence.date) - Date.parse(date)) / 86_400_000;
  return days >= 0 ? days : undefined;
};

const isActiveSingle = (reminder?: SingleEventReminder) =>
  !!reminder && reminder.status !== 'elapsed' && reminder.status !== 'paused';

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
    loaded: !!settings,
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
  occurrences: EventOccurrence[];
  reminders: EventReminderSettingsState['singles'];
  listsWithoutArrows?: boolean;
  readFailed: boolean;
  loaded: boolean;
  remove: () => Promise<void>;
  removeLabel: string;
  removeConfirmation: string;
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
  bookmark?: BookmarkEditor;
  notificationsAllowed?: boolean;
};

const categoryTimeReference = (now: number, time = '12:00') =>
  eventLocalTimestamp(shiftEventCalendarDate(getEventLocalDateTime(now).date, 1), time);

const useOccurrenceSelection = ({
  occurrence: initialOccurrence,
  reminder: initialReminder,
  bookmark
}: Pick<EditorProps, 'occurrence' | 'reminder' | 'bookmark'>) => {
  const [bookmarkOccurrence, setBookmarkOccurrence] = useState(initialOccurrence);
  const [choosingOccurrence, setChoosingOccurrence] = useState(!!bookmark && !initialOccurrence);
  const occurrence = bookmark ? bookmarkOccurrence : initialOccurrence;
  const reminder =
    bookmark && occurrence ? bookmark.reminders[eventOccurrenceKey(occurrence)] : initialReminder;
  const [rule, setRule] = useState(() => initialSingleRule(occurrence, reminder));

  const chooseOccurrence = (next: EventOccurrence) => {
    setBookmarkOccurrence(next);
    setRule(initialSingleRule(next, bookmark?.reminders[eventOccurrenceKey(next)]));
    setChoosingOccurrence(false);
  };

  return {
    occurrence,
    reminder,
    rule,
    setRule,
    choosingOccurrence,
    setChoosingOccurrence,
    chooseOccurrence
  };
};

const useCategorySelection = ({
  category,
  categories,
  settings,
  modes
}: Pick<EditorProps, 'category' | 'settings' | 'modes'> & {
  categories: EventReminderCategory[];
}) => {
  const [selectedCategoryMode, setSelectedCategoryMode] = useState(false);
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
  const subscription = selectedCategory && settings?.subscriptions[selectedCategory.id];

  const chooseCategory = (nextCategory: EventReminderCategory) => {
    const nextRule = settings?.subscriptions[nextCategory.id]?.rule ?? defaultRule;
    setSelectedCategory(nextCategory);
    setCategoryTime(nextRule.time);
    setLeadDays(nextRule.leadDays);
  };

  return {
    categoryMode,
    setSelectedCategoryMode,
    selectedCategory,
    chooseCategory,
    subscription,
    categoryTime,
    setCategoryTime,
    leadDays,
    setLeadDays
  };
};

type ReminderSelection = ReturnType<typeof useOccurrenceSelection> &
  ReturnType<typeof useCategorySelection>;
const useReminderTiming = (
  selection: ReminderSelection,
  presentation: 'modal' | 'category',
  clearMessage: () => void
) => {
  const { occurrence, categoryMode, categoryTime, rule, setCategoryTime, setRule } = selection;
  const [now] = useState(Date.now);
  const [picker, setPicker] = useState(false);
  const closePicker = () => setPicker(false);
  const when =
    occurrence && !categoryMode
      ? getReminderTimestamp(occurrence, rule)
      : categoryTimeReference(now, categoryTime);
  const local = getEventLocalDateTime(when);
  const showTime = presentation === 'modal' || !categoryMode || !!categoryTime;
  const time = categoryMode && !categoryTime ? copy.categoryAutomaticTime : local.time;

  const changePickedValue = (value: Date) => {
    clearMessage();
    const { time } = getEventLocalDateTime(value.getTime());
    if (categoryMode) {
      setCategoryTime(time);
    } else if (occurrence) {
      setRule({ kind: 'relative', leadDays: getSingleLeadDays(occurrence, rule) ?? 0, time });
    }
  };

  const openAndroidPicker = () => {
    DateTimePickerAndroid.open({
      mode: 'time',
      value: new Date(when),
      timeZoneName: EVENT_REMINDER_TIME_ZONE,
      onDismiss: closePicker,
      onValueChange: (_, value) => {
        changePickedValue(value);
        closePicker();
      }
    });
  };

  const togglePicker =
    Platform.OS === 'android' && presentation === 'category'
      ? openAndroidPicker
      : () => setPicker((visible) => !visible);

  const selectPreset = (days: number) => {
    closePicker();
    clearMessage();
    if (categoryMode) selection.setLeadDays(days);
    else if (occurrence) {
      // Keep the chosen clock time when changing the calendar day.
      const time = rule.kind === 'relative' ? rule.time : local.time;
      setRule(time ? { kind: 'relative', leadDays: days, time } : presetRule(occurrence, days));
    }
  };

  return {
    now,
    picker,
    closePicker,
    when,
    showTime,
    time,
    changePickedValue,
    openAndroidPicker,
    togglePicker,
    selectPreset
  };
};

type ReminderTiming = ReturnType<typeof useReminderTiming>;

const confirmReminderChange = (label: string, description: string, change: () => void) => {
  Alert.alert(label, description, [
    { text: copy.cancel, style: 'cancel' },
    { text: label, style: 'destructive', onPress: change }
  ]);
};

const useReminderActions = ({
  selection,
  modes,
  details,
  isBookmarkEditor,
  navigation,
  close
}: Pick<EditorProps, 'modes' | 'details' | 'navigation' | 'close'> & {
  selection: ReminderSelection;
  isBookmarkEditor: boolean;
}) => {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const [missingPermission, setMissingPermission] = useState<MissingPermission>();
  const { categoryMode, selectedCategory, occurrence, rule } = selection;

  const runChange = async (change: () => Promise<unknown>, closeOnSuccess = true) => {
    setSaving(true);
    try {
      await change();
      if (closeOnSuccess) close();
      return true;
    } catch {
      setMessage(copy.failed);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const deactivate = () => {
    if (categoryMode && selectedCategory) {
      confirmReminderChange(copy.categoryRemove, copy.categoryConfirmRemove, () =>
        runChange(() => pauseEventCategorySubscription(selectedCategory.id, modes), false)
      );
    }
  };

  const toggleExclusion = (excluded: boolean) => {
    if (occurrence) return runChange(() => setEventCategoryExclusion(occurrence, !excluded, modes));
  };

  const persist = (categoryRule: RelativeEventReminderRule, snapshot?: CategorySourceSnapshot) => {
    if (categoryMode && selectedCategory) {
      return saveEventCategorySubscription(selectedCategory, categoryRule, snapshot, modes, {
        paused: false
      });
    }
    if (occurrence) return saveEventReminder(occurrence, rule, modes, details);
    return 'invalid' as const;
  };

  const explainPermission = async () => {
    const permission = await getEventReminderPermission();
    const missing = permission === 'app' ? 'app' : 'system';
    if (isBookmarkEditor) setMissingPermission(missing);
    else notifyPermissionMissing(missing, navigation);
  };

  const save = async (
    categoryRule: RelativeEventReminderRule,
    snapshot?: CategorySourceSnapshot,
    keepOpen = false
  ) => {
    setSaving(true);
    setMessage(undefined);
    setMissingPermission(undefined);
    try {
      const status = await persist(categoryRule, snapshot);
      if (status === 'permission') await explainPermission();
      else if (status === 'scheduled' || status === 'saved') {
        if (!keepOpen) close();
      } else setMessage(copy[status]);
    } catch {
      setMessage(copy.failed);
    } finally {
      setSaving(false);
    }
  };

  return {
    saving,
    message,
    setMessage,
    missingPermission,
    setMissingPermission,
    save,
    deactivate,
    runChange,
    toggleExclusion
  };
};

type ReminderActions = ReturnType<typeof useReminderActions>;

const describeCategorySync = (status?: CategorySubscription['syncStatus']) => {
  if (status === 'failed') return copy.categorySyncFailed;
  if (status === 'pending') return copy.categorySyncPending;
};

const describeConfirmedPlan = (plan?: ReturnType<typeof summarizeCategoryPlan>) => {
  if (!plan) return;
  return joinStatusLines(
    copy.categoryPlanned(plan.scheduled),
    plan.next ? copy.categoryNext(formatTime(plan.next)) : undefined,
    plan.pending ? copy.categoryNotPlanned(plan.pending) : undefined
  );
};

const describePlanningCoverage = (plan?: ReturnType<typeof summarizeCategoryPlan>) => {
  if (plan?.coverage) return copy.categoryCoverage(formatTime(plan.coverage));
  if (plan?.scheduled || plan?.pending) return copy.categoryNoCoverage;
};

const getCategoryPlanning = ({
  subscription,
  settings,
  categoryPage,
  showRuleControls,
  notificationsAllowed,
  selectedCategory,
  preview,
  showPreview,
  now
}: {
  subscription?: CategorySubscription;
  settings?: EventReminderSettingsState;
  categoryPage: boolean;
  showRuleControls: boolean;
  notificationsAllowed: boolean;
  selectedCategory?: EventReminderCategory;
  preview: ReturnType<typeof useCategoryPreview>;
  showPreview: boolean;
  now: number;
}) => {
  if (!showRuleControls) {
    return { status: notificationsAllowed ? '' : copy.permission, details: '' };
  }
  const activeSubscription = getActiveSubscription(subscription);
  const confirmedPlan =
    categoryPage && activeSubscription && settings
      ? summarizeCategoryPlan(settings.categoryPlan, activeSubscription.category.id, now)
      : undefined;
  const syncStatus = categoryPage
    ? describeCategorySync(activeSubscription?.syncStatus)
    : undefined;
  const planStatus = showPreview
    ? describeCategoryPreview(preview, selectedCategory)
    : describeConfirmedPlan(confirmedPlan);

  return {
    status: joinStatusLines(planStatus, syncStatus),
    details: joinStatusLines(
      describePlanningCoverage(confirmedPlan),
      subscription?.syncedAt ? copy.categorySyncedAt(formatTime(subscription.syncedAt)) : undefined,
      copy.categoryUpdateHint
    )
  };
};

const getActiveSubscription = (subscription?: CategorySubscription) =>
  subscription?.paused ? undefined : subscription;

const useCategoryPlanning = (
  { subscription, categoryMode, selectedCategory, leadDays, categoryTime }: ReminderSelection,
  categoryPage: boolean,
  notificationsAllowed: boolean,
  now: number,
  settings?: EventReminderSettingsState
) => {
  const categoryActive = !!getActiveSubscription(subscription);
  const showRuleControls = !categoryPage || (categoryActive && notificationsAllowed);
  const savedRule = subscription?.rule ?? defaultRule;
  const draftRule = useMemo<RelativeEventReminderRule>(
    () => ({ kind: 'relative', leadDays, time: categoryTime }),
    [leadDays, categoryTime]
  );
  const preview = useCategoryPreview(
    categoryMode ? selectedCategory?.id : undefined,
    draftRule,
    now,
    subscription
  );
  const showPreview =
    !categoryPage || leadDays !== savedRule.leadDays || categoryTime !== savedRule.time;
  const planning = getCategoryPlanning({
    subscription,
    settings,
    categoryPage,
    showRuleControls,
    notificationsAllowed,
    selectedCategory,
    preview,
    showPreview,
    now
  });
  return {
    ...planning,
    categoryActive,
    showRuleControls,
    savedRule,
    draftRule,
    snapshot: preview.data
  };
};

const getEditorTitle = (
  choosingOccurrence: boolean,
  categoryMode: boolean,
  subscription?: CategorySubscription,
  reminder?: SingleEventReminder
) => {
  if (choosingOccurrence) return copy.occurrence;
  if (categoryMode) return subscription ? copy.categoryEdit : copy.categoryCreate;
  return reminder ? copy.edit : copy.action;
};

type EditorTheme = ReturnType<typeof useTheme>;

const renderRemoveAction = (label: string, onPress: () => void, saving: boolean) => (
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

const getEditorFields = ({
  selection,
  when,
  now,
  message
}: {
  selection: ReminderSelection;
  when: number;
  now: number;
  message?: string;
}) => {
  const { occurrence, categoryMode, choosingOccurrence, rule, leadDays } = selection;
  const valid = categoryMode
    ? !!selection.selectedCategory
    : !!occurrence && isValidReminderTimestamp(occurrence, when, now);
  const ruleLeadDays = occurrence && getSingleLeadDays(occurrence, rule);
  const invalidMessage = !choosingOccurrence && !categoryMode && !valid ? copy.invalid : undefined;

  return {
    valid,
    feedback: message ?? invalidMessage,
    selectedLeadDays: categoryMode ? leadDays : ruleLeadDays
  };
};

const renderPermissionNotice = (
  missingPermission: MissingPermission | undefined,
  navigation: ListNavigation,
  close: () => void
) => {
  if (!missingPermission) return null;
  const action = getPermissionSettingsAction(missingPermission, navigation);
  return (
    <>
      <RegularText small accessibilityLiveRegion="assertive" accessibilityRole="alert">
        {getPermissionMessage(missingPermission)}
      </RegularText>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={action.text}
        onPress={() => {
          close();
          action.onPress();
        }}
        style={styles.removeLink}
      >
        <BoldText small primary>
          {action.text}
        </BoldText>
      </TouchableOpacity>
    </>
  );
};

const renderReminderFooter = ({
  actions,
  categoryStatus,
  categoryDetails,
  feedback,
  showSave,
  valid,
  save,
  cancelLabel,
  navigation,
  close
}: {
  actions: ReminderActions;
  categoryStatus?: string;
  categoryDetails?: string;
  feedback?: string;
  showSave: boolean;
  valid: boolean;
  save: () => void;
  cancelLabel?: string;
  navigation: ListNavigation;
  close: () => void;
}) => {
  const { saving, missingPermission } = actions;
  return (
    <WrapperHorizontal style={styles.footer}>
      {!!categoryStatus && (
        <RegularText small lighter accessibilityLiveRegion="polite">
          {categoryStatus}
        </RegularText>
      )}
      {!!categoryDetails && (
        <RegularText small lighter>
          {categoryDetails}
        </RegularText>
      )}
      {!!feedback && (
        <RegularText small error accessibilityLiveRegion="assertive" accessibilityRole="alert">
          {feedback}
        </RegularText>
      )}
      {renderPermissionNotice(missingPermission, navigation, close)}
      {showSave && (
        <Button
          accessibilityHint={undefined}
          accessibilityLabel={copy.save}
          disabled={saving || !valid}
          onPress={save}
          small={false}
          smallest={false}
          title={copy.save}
        />
      )}
      {!!cancelLabel && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={cancelLabel}
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={close}
          style={[styles.footerLink, showSave && styles.footerLinkAfterSave]}
        >
          <BoldText small primary underline>
            {cancelLabel}
          </BoldText>
        </TouchableOpacity>
      )}
    </WrapperHorizontal>
  );
};

const renderInlinePicker = (
  { picker, when, changePickedValue }: ReminderTiming,
  { colors, isDark }: EditorTheme
) =>
  picker &&
  Platform.OS !== 'android' && (
    <DateTimePicker
      mode="time"
      accessibilityLabel={copy.changeTime}
      display="spinner"
      style={styles.inlinePicker}
      textColor={colors.text}
      themeVariant={isDark ? 'dark' : 'light'}
      value={new Date(when)}
      timeZoneName={EVENT_REMINDER_TIME_ZONE}
      onValueChange={(_, value) => changePickedValue(value)}
    />
  );

const renderScopeOptions = ({
  category,
  categories,
  modes,
  selection,
  saving,
  changeScope,
  chooseCategory
}: Pick<EditorProps, 'category' | 'modes'> & {
  categories: EventReminderCategory[];
  selection: ReminderSelection;
  saving: boolean;
  changeScope: (category: boolean) => void;
  chooseCategory: (category: EventReminderCategory) => void;
}) => {
  const { categoryMode, selectedCategory } = selection;
  if (!categoryMode && !(modes.categoryEnabled && categories.length)) return null;
  return (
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
          {!!selectedCategory && (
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
        </>
      )}
    </WrapperHorizontal>
  );
};

const renderCategoryTimeOptions = (
  { categoryTime, setCategoryTime, leadDays }: ReminderSelection,
  closePicker: ReminderTiming['closePicker'],
  saving: boolean
) => {
  const defaultTime = leadDays === 0 ? copy.categorySameDayTime : copy.categoryStartTime;
  const description = categoryTime ? undefined : defaultTime;
  return (
    <WrapperHorizontal>
      <SettingsToggle
        needsConnection={false}
        item={{
          bottomDivider: !!categoryTime,
          description,
          isDisabled: saving,
          title: copy.categoryFixedTime,
          value: !!categoryTime,
          onActivate: () => setCategoryTime('12:00'),
          onDeactivate: () => {
            setCategoryTime(undefined);
            closePicker();
          }
        }}
      />
    </WrapperHorizontal>
  );
};

const renderOccurrenceActions = (
  { saving, toggleExclusion }: ReminderActions,
  { canExclude, excluded }: ReturnType<typeof getOccurrenceExclusion>
) => {
  const exclusionLabel = excluded ? copy.categoryIncludeAgain : copy.categoryExclude;
  return (
    <>
      {canExclude && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={exclusionLabel}
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={() => void toggleExclusion(excluded)}
          style={styles.removeLink}
        >
          <BoldText small primary>
            {exclusionLabel}
          </BoldText>
        </TouchableOpacity>
      )}
    </>
  );
};

const renderReminderFields = ({
  selection,
  timing,
  theme,
  saving,
  selectedLeadDays,
  categoryPage = false,
  canChooseOccurrence,
  showOccurrences,
  scopeOptions,
  occurrenceActions
}: {
  selection: ReminderSelection;
  timing: ReminderTiming;
  theme: EditorTheme;
  saving: boolean;
  selectedLeadDays?: number;
  categoryPage?: boolean;
  canChooseOccurrence?: boolean;
  showOccurrences?: () => void;
  scopeOptions?: React.ReactNode;
  occurrenceActions?: React.ReactNode;
}) => {
  const { occurrence, categoryMode, selectedCategory } = selection;
  const { picker, togglePicker, selectPreset, showTime, time } = timing;
  const { colors } = theme;
  return (
    <>
      {!!occurrence && (
        <WrapperHorizontal style={styles.eventContext}>
          <BoldText>{occurrence.title}</BoldText>
          <RegularText small lighter>
            {formatOccurrence(occurrence)}
          </RegularText>
          {canChooseOccurrence && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={copy.occurrence}
              disabled={saving}
              accessibilityState={{ disabled: saving }}
              onPress={showOccurrences}
              style={styles.removeLink}
            >
              <BoldText small primary>
                {copy.occurrence}
              </BoldText>
            </TouchableOpacity>
          )}
        </WrapperHorizontal>
      )}
      {scopeOptions}
      <WrapperHorizontal>
        <ListItem
          bottomDivider={categoryPage || showTime}
          containerStyle={[styles.field, { backgroundColor: colors.transparent }]}
        >
          <WrapperRow itemsCenter style={styles.fieldContents}>
            <ListItem.Content>
              <BoldText small>{categoryPage ? copy.categoryLeadTime : copy.leadTime}</BoldText>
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
      {categoryPage && renderCategoryTimeOptions(selection, timing.closePicker, saving)}
      <WrapperHorizontal>
        {showTime && (
          <ListItem
            accessibilityLabel={`${copy.changeTime}, ${time}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, expanded: picker }}
            containerStyle={[styles.field, { backgroundColor: colors.transparent }]}
            disabled={saving}
            onPress={togglePicker}
            underlayColor={colors.background}
          >
            <WrapperRow itemsCenter style={styles.fieldContents}>
              <ListItem.Content>
                <BoldText small>{copy.time}</BoldText>
              </ListItem.Content>
              <RegularText small primary>
                {time}
              </RegularText>
              <Icon.ArrowRight color={colors.text} size={normalize(18)} />
            </WrapperRow>
          </ListItem>
        )}
        {renderInlinePicker(timing, theme)}
        {occurrenceActions}
      </WrapperHorizontal>
    </>
  );
};

const renderOccurrencePicker = (
  bookmark: BookmarkEditor,
  navigation: ListNavigation,
  chooseOccurrence: (occurrence: EventOccurrence) => void
) => (
  <WrapperHorizontal>
    <RegularText small lighter style={styles.occurrenceHint}>
      {copy.selectOccurrence}
    </RegularText>
    {bookmark.occurrences.map((date, index) => (
      <TextListItem
        key={date.occurrenceId}
        item={{
          bottomDivider: index < bookmark.occurrences.length - 1,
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
);

const getOccurrenceExclusion = (
  { categoryMode, occurrence }: ReminderSelection,
  modes: EventReminderModes,
  categories: EventReminderCategory[],
  settings?: EventReminderSettingsState
) => {
  const occurrenceKey = occurrence && eventOccurrenceKey(occurrence);
  const excluded = !!occurrenceKey && !!settings?.exclusions[occurrenceKey];
  const canExclude =
    (!categoryMode || !modes.singleEnabled) &&
    modes.categoryEnabled &&
    !!occurrence &&
    (excluded || categories.some(({ id }) => !!settings?.subscriptions[id]));
  return { canExclude, excluded };
};

const renderCategoryPage = ({
  editor,
  footer,
  showRuleControls,
  categoryStatus,
  feedback,
  categoryActive,
  notificationsAllowed,
  activateCategory,
  remove,
  disabled
}: {
  editor: React.ReactNode;
  footer: React.ReactNode;
  showRuleControls: boolean;
  categoryStatus: string;
  feedback?: string;
  categoryActive: boolean;
  notificationsAllowed: boolean;
  activateCategory: (revert: () => void) => void;
  remove: () => void;
  disabled: boolean;
}) => (
  <ScrollView contentContainerStyle={styles.editorContent}>
    <WrapperHorizontal>
      <SettingsToggle
        needsConnection={false}
        item={{
          bottomDivider: showRuleControls,
          isDisabled: disabled || (!notificationsAllowed && !categoryActive),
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
    {showRuleControls || categoryStatus || feedback ? footer : null}
  </ScrollView>
);

const ReminderEditorModal = ({
  selection,
  timing,
  editor,
  footer,
  maxHeight,
  bookmark,
  navigation,
  saving,
  showOccurrencePicker,
  chooseOccurrence,
  close
}: {
  selection: ReminderSelection;
  timing: ReminderTiming;
  editor: React.ReactNode;
  footer: React.ReactNode;
  maxHeight: number;
  bookmark?: BookmarkEditor;
  navigation: ListNavigation;
  saving: boolean;
  showOccurrencePicker: boolean;
  chooseOccurrence: (occurrence: EventOccurrence) => void;
  close: () => void;
}) => {
  const scrollView = useRef<ScrollView>(null);
  const { picker, openAndroidPicker } = timing;
  const { categoryMode, subscription, reminder } = selection;
  const onModalHide = Platform.OS === 'android' && picker ? openAndroidPicker : undefined;
  return (
    <Modal
      contentStyle={[styles.dialog, { maxHeight: maxHeight }]}
      isBackdropPress={!saving}
      isListView={false}
      isVisible={!onModalHide}
      onModalHide={onModalHide}
      onModalVisible={close}
      overlayStyle={styles.overlay}
      closeButton={footer}
    >
      <SectionHeader
        title={getEditorTitle(showOccurrencePicker, categoryMode, subscription, reminder)}
      />
      <ScrollView
        ref={scrollView}
        style={styles.editorScroll}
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
        {editor}
        {bookmark &&
          showOccurrencePicker &&
          renderOccurrencePicker(bookmark, navigation, chooseOccurrence)}
      </ScrollView>
    </Modal>
  );
};

const EventCategoryReminderEditor = (props: EditorProps) => {
  const { category, settings, navigation, close, notificationsAllowed = false } = props;
  const theme = useTheme();
  const selection = {
    ...useOccurrenceSelection(props),
    ...useCategorySelection({
      ...props,
      categories: []
    })
  };
  const actions = useReminderActions({ ...props, selection, isBookmarkEditor: false });
  const timing = useReminderTiming(selection, 'category', () => actions.setMessage(undefined));
  const planning = useCategoryPlanning(selection, true, notificationsAllowed, timing.now, settings);
  const { categoryActive, showRuleControls, savedRule, draftRule, snapshot, status, details } =
    planning;
  const activateCategory = (revert: () => void) => {
    revert();
    selection.setLeadDays(savedRule.leadDays);
    selection.setCategoryTime(savedRule.time);
    timing.closePicker();
    void actions.save(savedRule, snapshot, true);
  };

  return renderCategoryPage({
    editor: renderReminderFields({
      selection,
      timing,
      theme,
      saving: actions.saving,
      categoryPage: true,
      selectedLeadDays: selection.leadDays
    }),
    footer: renderReminderFooter({
      actions,
      categoryStatus: status,
      categoryDetails: showRuleControls ? details : undefined,
      feedback: actions.message,
      showSave: showRuleControls,
      valid: !!category,
      save: () => void actions.save(draftRule, snapshot),
      cancelLabel: showRuleControls ? copy.cancel : undefined,
      navigation,
      close
    }),
    showRuleControls,
    categoryStatus: status,
    feedback: actions.message,
    categoryActive,
    notificationsAllowed,
    activateCategory,
    remove: actions.deactivate,
    disabled: actions.saving || !settings
  });
};

const useModalReminder = (
  { bookmark, modes }: EditorProps,
  selection: ReminderSelection,
  actions: ReminderActions,
  closePicker: () => void
) => {
  const [draftEnabled, setDraftEnabled] = useState(false);
  const active = selection.categoryMode
    ? !!getActiveSubscription(selection.subscription)
    : isActiveSingle(selection.reminder);
  const enabled = active || draftEnabled;
  const canConfigure = !bookmark || !!bookmark.occurrences.length;
  const showOccurrencePicker = !selection.categoryMode && enabled && selection.choosingOccurrence;

  const deactivate = (revert: () => void) => {
    actions.setMessage(undefined);
    actions.setMissingPermission(undefined);
    closePicker();
    setDraftEnabled(false);
    if (!active) return;
    revert();
    if (selection.categoryMode) actions.deactivate();
    else if (selection.occurrence) {
      const occurrence = selection.occurrence;
      void actions.runChange(() => pauseEventReminder(occurrence, modes), !bookmark);
    }
  };

  const toggle = {
    bottomDivider: enabled,
    isDisabled: actions.saving || (!!bookmark && (!bookmark.loaded || bookmark.readFailed)),
    title: copy.pushToggle,
    value: enabled,
    onActivate: () => setDraftEnabled(true),
    onDeactivate: deactivate
  };
  return {
    toggle,
    canConfigure,
    showOccurrencePicker,
    showRuleControls: canConfigure && enabled && !showOccurrencePicker,
    setDraftEnabled
  };
};

const EventReminderEditor = (props: EditorProps) => {
  const { categories = [], settings, modes, navigation, close, bookmark } = props;
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const { bottom, top } = useSafeAreaInsets();
  const occurrenceSelection = useOccurrenceSelection(props);
  const categorySelection = useCategorySelection({ ...props, categories });
  const selection = { ...occurrenceSelection, ...categorySelection };
  const actions = useReminderActions({ ...props, selection, isBookmarkEditor: !!bookmark });
  const { saving, message, setMessage } = actions;
  const clearMessage = () => setMessage(undefined);
  const timing = useReminderTiming(selection, 'modal', clearMessage);
  const { now, closePicker, when } = timing;
  const { draftRule, snapshot } = useCategoryPlanning(selection, false, false, now, settings);
  const { toggle, canConfigure, showOccurrencePicker, showRuleControls, setDraftEnabled } =
    useModalReminder(props, selection, actions, closePicker);
  const { valid, feedback, selectedLeadDays } = getEditorFields({ selection, when, now, message });

  const chooseOccurrence = (next: EventOccurrence) => {
    selection.chooseOccurrence(next);
    closePicker();
    clearMessage();
  };
  const editor =
    showRuleControls &&
    renderReminderFields({
      selection,
      timing,
      theme,
      saving,
      selectedLeadDays,
      canChooseOccurrence: !!bookmark && bookmark.occurrences.length > 1,
      showOccurrences: () => {
        closePicker();
        selection.setChoosingOccurrence(true);
      },
      scopeOptions: renderScopeOptions({
        categories,
        modes,
        selection,
        saving,
        changeScope: (nextIsCategory) => {
          selection.setSelectedCategoryMode(nextIsCategory);
          setDraftEnabled(true);
          closePicker();
          clearMessage();
        },
        chooseCategory: (next) => {
          selection.chooseCategory(next);
          clearMessage();
        }
      }),
      occurrenceActions: renderOccurrenceActions(
        actions,
        getOccurrenceExclusion(selection, modes, categories, settings)
      )
    });
  const footer = renderReminderFooter({
    actions,
    feedback: showRuleControls ? feedback : message,
    showSave: showRuleControls,
    valid,
    save: () => void actions.save(draftRule, snapshot),
    cancelLabel: showRuleControls ? copy.cancel : copy.close,
    navigation,
    close
  });

  return (
    <ReminderEditorModal
      selection={selection}
      timing={timing}
      editor={
        <>
          <WrapperHorizontal>
            {bookmark &&
              renderRemoveAction(
                bookmark.removeLabel,
                () =>
                  confirmReminderChange(bookmark.removeLabel, bookmark.removeConfirmation, () =>
                    actions.runChange(bookmark.remove)
                  ),
                saving
              )}
            {canConfigure && <SettingsToggle needsConnection={false} item={toggle} />}
          </WrapperHorizontal>
          {editor}
        </>
      }
      footer={footer}
      maxHeight={height - top - bottom - normalize(32)}
      bookmark={bookmark}
      navigation={navigation}
      saving={saving}
      showOccurrencePicker={showOccurrencePicker}
      chooseOccurrence={chooseOccurrence}
      close={close}
    />
  );
};

export const EventBookmarkReminder = ({
  categories,
  details,
  eventId,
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
  eventId: string;
  modes: EventReminderModes;
  listsWithoutArrows?: boolean;
  navigation: ListNavigation;
  occurrences: EventOccurrence[];
  selectedOccurrenceId?: string | number | null;
  notificationOccurrenceId?: string;
  renderActions: (onBookmarkPress?: BookmarkPress) => React.ReactNode;
}) => {
  const { globalSettings } = useContext(SettingsContext);
  const instanceSettings = globalSettings.settings as
    | {
        personalizedPush?: {
          eventReminders?: { bookmarkRemoveLabel?: string; bookmarkRemoveConfirmation?: string };
        };
      }
    | undefined;
  const configuration = instanceSettings?.personalizedPush?.eventReminders;
  const { settings, loaded, reminders, readFailed, now } = useEventReminders(modes);
  const [editor, setEditor] = useState<Pick<BookmarkEditor, 'remove'>>();
  const [opening, setOpening] = useState(false);
  const future = occurrences.filter(
    (occurrence) =>
      (modes.singleEnabled || !!categories.length) && occurrenceEndForReminders(occurrence) > now
  );
  const opened = occurrences.find(({ occurrenceId }) => occurrenceId === notificationOccurrenceId);
  const preferredId = notificationOccurrenceId ?? selectedOccurrenceId;
  const selected =
    future.find(({ occurrenceId }) => occurrenceId === String(preferredId)) ??
    future.find((occurrence) => isActiveSingle(reminders[eventOccurrenceKey(occurrence)])) ??
    (future.length === 1 ? future[0] : undefined);

  const onBookmarkPress: BookmarkPress = (isBookmarked, setBookmarked) => {
    if (opening || editor) return;
    const open = async () => {
      setOpening(true);
      try {
        if (!isBookmarked) await setBookmarked(true, false);
        if (!isBookmarked && !future.length) return;
        setEditor({
          remove: async () => {
            await pauseEventRemindersForEvent(eventId, modes);
            await setBookmarked(false);
          }
        });
      } catch {
        Alert.alert(copy.title, copy.failed);
      } finally {
        setOpening(false);
      }
    };
    void open();
  };

  return (
    <>
      {renderActions(onBookmarkPress)}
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
          bookmark={{
            ...editor,
            occurrences: future,
            reminders,
            listsWithoutArrows,
            loaded,
            readFailed,
            removeLabel: configuration?.bookmarkRemoveLabel || copy.bookmarkRemove,
            removeConfirmation:
              configuration?.bookmarkRemoveConfirmation || copy.bookmarkRemoveConfirmation
          }}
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
  const availabilityHint = isFetching ? copy.categoriesLoading : copy.categoriesUnavailable;
  const emptyHint = categories.size ? undefined : copy.categoryEmpty;
  const hint = data ? emptyHint : availabilityHint;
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

  const renderCategory = ({ category, title }: (typeof categories)[number], index: number) => {
    const { id } = category;
    const subscription = settings?.subscriptions[id];
    const status = subscription && !subscription.paused ? copy.categoryOn : undefined;
    const label = status ? [title, status].join(', ') : title;
    return (
      <TextListItem
        key={id}
        accessibilityLabel={`${label} ${consts.a11yLabel.button}`}
        item={{
          bottomDivider: index < categories.length - 1,
          id,
          isHeadlineTitle: false,
          params: {
            setting: SETTINGS_SCREENS.EVENT_REMINDER_CATEGORY,
            title,
            eventCategory: category
          },
          rightIcon: status ? (
            <RegularText small lighter>
              {status}
            </RegularText>
          ) : undefined,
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
        {categories.map((entry, index) => renderCategory(entry, index))}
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
    <EventCategoryReminderEditor
      category={category}
      close={() => navigation.goBack()}
      modes={modes}
      navigation={navigation}
      notificationsAllowed={notificationsAllowed}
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
  eventContext: { gap: normalize(4), paddingBottom: normalize(4), paddingTop: normalize(8) },
  field: { minHeight: normalize(48), paddingHorizontal: 0, paddingVertical: normalize(10) },
  fieldContents: { flex: 1, gap: normalize(12) },
  footer: { gap: normalize(8), paddingBottom: normalize(8), paddingTop: normalize(8) },
  footerLink: {
    alignSelf: 'center',
    justifyContent: 'center',
    minHeight: normalize(44)
  },
  // Offset the shared Button's bottom margin when the cancel action follows it.
  footerLinkAfterSave: { marginTop: normalize(-16) },
  inlinePicker: { alignSelf: 'center' },
  occurrenceHint: { paddingTop: normalize(8) },
  overlay: { maxWidth: normalize(520), padding: 0, width: '92%' },
  presets: { gap: normalize(6), paddingBottom: normalize(4), paddingTop: normalize(8) },
  radio: { minHeight: normalize(44) },
  removeLink: { justifyContent: 'center', minHeight: normalize(44) },
  settingsList: { paddingBottom: normalize(8) }
});
