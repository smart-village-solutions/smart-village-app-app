import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import Autocomplete from 'react-native-autocomplete-input';
import { SearchBar } from 'react-native-elements';

import { consts, Icon, normalize, texts } from '../../config';
import { BUS_MIN_SEARCH_LENGTH, BUS_SEARCH_DEBOUNCE_MS, useBusAreas } from '../../hooks';
import { useTheme } from '../../hooks/useTheme';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import type { ThemeColorPalette } from '../../types/Theme';
import type { BusAreaSearchResult } from '../../types';
import { Label } from '../Label';
import { RegularText } from '../Text';
import { WrapperHorizontal, WrapperRow } from '../Wrapper';

const { a11yLabel } = consts;

type SelectionArea = {
  id?: string | number;
  label: string;
};

type AreaAutocompleteProps = {
  areaId?: string;
  areaName?: string;
  blurSignal?: number;
  initialAreaId?: string;
  initialAreaName?: string;
  onSelectArea: (area: SelectionArea) => void;
};

type SearchStateTextArgs = {
  hasNoResults: boolean;
  isSearching: boolean;
  isUnavailable: boolean;
};

type ShouldShowResetTextArgs = {
  hasDifferentSelection: boolean;
  hasInitialAreaName: boolean;
  isEmpty: boolean;
};

type HelperTextArgs = {
  hasBusConfig: boolean;
  hasDifferentSelection: boolean;
  initialAreaName?: string;
  isFocused: boolean;
  isError: boolean;
  isFetching: boolean;
  isLoading: boolean;
  normalizedAreasLength: number;
  shouldSearch: boolean;
  trimmedInputLength: number;
};

type SearchAreaOption = BusAreaSearchResult & {
  label: string;
};

type ClearIconProps = {
  clearSelection: () => void;
};

type SearchIconProps = {
  inputValue: string;
};

const getSearchStateText = ({ hasNoResults, isSearching, isUnavailable }: SearchStateTextArgs) => {
  if (isUnavailable) return texts.bus.locationFilter.error;
  if (isSearching) return texts.bus.locationFilter.loading;
  if (hasNoResults) return texts.bus.locationFilter.noResults;

  return '';
};

const shouldShowResetText = ({
  hasDifferentSelection,
  hasInitialAreaName,
  isEmpty
}: ShouldShowResetTextArgs) => hasInitialAreaName && (isEmpty || hasDifferentSelection);

const getHelperText = ({
  hasBusConfig,
  hasDifferentSelection,
  initialAreaName,
  isFocused,
  isError,
  isFetching,
  isLoading,
  normalizedAreasLength,
  shouldSearch,
  trimmedInputLength
}: HelperTextArgs) => {
  const hasInitialAreaName = !!initialAreaName;
  const isEmpty = trimmedInputLength === 0;
  const isBelowMinLength = trimmedInputLength > 0 && trimmedInputLength < BUS_MIN_SEARCH_LENGTH;
  const isUnavailable = !hasBusConfig || isError;
  const isSearching = isLoading || isFetching;
  const hasNoResults = !normalizedAreasLength;
  const showResetText = shouldShowResetText({
    hasDifferentSelection,
    hasInitialAreaName,
    isEmpty
  });

  if (showResetText && (isEmpty || (hasDifferentSelection && !isFocused))) {
    return texts.bus.locationFilter.resetTo(initialAreaName);
  }

  if (isBelowMinLength) {
    return texts.bus.locationFilter.minSearchLength;
  }

  if (shouldSearch && isFocused) {
    return getSearchStateText({ hasNoResults, isSearching, isUnavailable });
  }

  if (showResetText) {
    return texts.bus.locationFilter.resetTo(initialAreaName);
  }

  return '';
};

const SearchBarClearIcon = ({ clearSelection }: ClearIconProps) => {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      accessibilityLabel={`${texts.accessibilityLabels.searchInputIcons.delete} ${a11yLabel.button}`}
      activeOpacity={1}
      onPress={clearSelection}
    >
      <Icon.Close color={colors.primary} size={normalize(24)} />
    </TouchableOpacity>
  );
};

const SearchBarSearchIcon = ({ inputValue }: SearchIconProps) => {
  const { colors } = useTheme();

  return inputValue.length ? null : (
    <Icon.Search
      accessibilityLabel={`${texts.accessibilityLabels.searchInputIcons.search} ${a11yLabel.button}`}
      color={colors.primary}
      size={normalize(28)}
    />
  );
};

export const AreaAutocomplete = memo(function AreaAutocomplete({
  areaId,
  areaName,
  blurSignal = 0,
  initialAreaId,
  initialAreaName,
  onSelectArea
}: AreaAutocompleteProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemeStyles(createStyles);
  const [inputValue, setInputValue] = useState(areaName || '');
  const [debouncedInputValue, setDebouncedInputValue] = useState(areaName || '');
  const [isFocused, setIsFocused] = useState(false);
  const [searchBarRenderKey, setSearchBarRenderKey] = useState(0);
  const didForceInitialClearIconRender = useRef(false);
  const previousSelection = useRef({ areaId, areaName });
  const searchBarRef = useRef<any>(null);
  const trimmedInputValue = inputValue.trim();
  const shouldSearch = trimmedInputValue.length >= BUS_MIN_SEARCH_LENGTH;
  const trimmedDebouncedInputValue = debouncedInputValue.trim();
  const shouldFetchAreas = trimmedDebouncedInputValue.length >= BUS_MIN_SEARCH_LENGTH;
  const isDebouncing = inputValue !== debouncedInputValue;
  const {
    data = [],
    hasBusConfig,
    isError,
    isFetching,
    isLoading
  } = useBusAreas(debouncedInputValue, isFocused && shouldFetchAreas);
  const areas = useMemo(
    () =>
      data.map((item) => ({
        ...item,
        label: item.displayName || item.name || item.nameShort
      })),
    [data]
  );
  const visibleAreas = isDebouncing ? [] : areas;

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setDebouncedInputValue(inputValue);
    }, BUS_SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timeoutId);
  }, [inputValue]);

  useEffect(() => {
    const hasSelectionChanged =
      previousSelection.current.areaId !== areaId ||
      previousSelection.current.areaName !== areaName;

    if (!hasSelectionChanged) return;

    previousSelection.current = { areaId, areaName };

    // Work around a `react-native-autocomplete-input` / `SearchBar` sync bug:
    // updating the controlled value in the same effect tick can be overwritten by the
    // search bar's stale native text after an external selection change, so the previous
    // query briefly reappears and the selected area label gets lost until the next render.
    const timeoutId = setTimeout(() => {
      setInputValue(areaName || '');
      setDebouncedInputValue(areaName || '');
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [areaId, areaName]);

  useEffect(() => {
    if (didForceInitialClearIconRender.current || !areaName?.length) return;

    didForceInitialClearIconRender.current = true;

    const timeoutId = setTimeout(() => {
      setSearchBarRenderKey((currentKey) => currentKey + 1);
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [areaName]);

  useEffect(() => {
    if (!blurSignal) return;

    setIsFocused(false);
    searchBarRef.current?.blur?.();
  }, [blurSignal]);

  const shouldHideResults = !isFocused || !shouldSearch;
  const hasDifferentSelection = !!initialAreaId && `${areaId}` !== `${initialAreaId}`;
  const canResetToInitialArea = !!initialAreaId && !!initialAreaName;
  const helperText = useMemo(
    () =>
      getHelperText({
        hasBusConfig,
        hasDifferentSelection,
        initialAreaName,
        isFocused,
        isError,
        isFetching: isFetching || isDebouncing,
        isLoading: isLoading || isDebouncing,
        normalizedAreasLength: visibleAreas.length,
        shouldSearch,
        trimmedInputLength: trimmedInputValue.length
      }),
    [
      hasBusConfig,
      hasDifferentSelection,
      initialAreaName,
      isFocused,
      isError,
      isFetching,
      isLoading,
      isDebouncing,
      visibleAreas.length,
      shouldSearch,
      trimmedInputValue.length
    ]
  );

  const renderSuggestion = ({ item }: { item: SearchAreaOption }) => (
    <TouchableOpacity
      accessibilityRole="button"
      key={`${item.id ?? item.label}`}
      onPress={() => {
        setInputValue(item.label);
        setIsFocused(false);
        searchBarRef.current?.blur?.();
        onSelectArea({ id: item.id, label: item.label });
      }}
      style={styles.suggestionItem}
    >
      <RegularText>{item.label}</RegularText>
    </TouchableOpacity>
  );

  const clearSelection = () => {
    setIsFocused(true);
    setInputValue('');
    setDebouncedInputValue('');
    onSelectArea({ id: undefined, label: '' });
  };
  const renderClearIcon = () => <SearchBarClearIcon clearSelection={clearSelection} />;
  const renderSearchIcon = () => <SearchBarSearchIcon inputValue={inputValue} />;

  return (
    <View>
      <WrapperHorizontal>
        <Label>{texts.bus.locationFilter.label}</Label>
      </WrapperHorizontal>
      <Autocomplete
        autoCorrect={false}
        containerStyle={styles.autoCompleteContainer}
        data={visibleAreas}
        disableFullscreenUI
        flatListProps={{
          keyboardShouldPersistTaps: 'handled',
          keyExtractor: (item: SearchAreaOption, index: number) =>
            `${item.id || item.label}-${index}`,
          renderItem: renderSuggestion,
          style: styles.autoCompleteList
        }}
        hideResults={shouldHideResults}
        inputContainerStyle={styles.autoCompleteInputContainer}
        listContainerStyle={styles.autoCompleteListContainer}
        onBlur={() => setIsFocused(false)}
        onChangeText={(text) => {
          setIsFocused(true);
          setInputValue(text);
        }}
        onFocus={() => setIsFocused(true)}
        renderTextInput={() => (
          <SearchBar
            key={searchBarRenderKey}
            ref={searchBarRef}
            clearIcon={renderClearIcon}
            containerStyle={styles.searchBarContainerStyle}
            inputContainerStyle={styles.searchBarInputContainerStyle}
            inputStyle={[
              styles.searchBarInputStyle,
              inputValue.length && styles.searchBarMarginLeft
            ]}
            leftIconContainerStyle={styles.searchBarLeftIconContainerStyle}
            lightTheme={!isDark}
            onBlur={() => setIsFocused(false)}
            onChangeText={(text) => {
              setIsFocused(true);
              setInputValue(text);
            }}
            onClearText={clearSelection}
            onFocus={() => setIsFocused(true)}
            placeholder={texts.bus.locationFilter.searchPlaceholder}
            placeholderTextColor={colors.textMuted}
            rightIconContainerStyle={styles.searchBarRightIconContainerStyle}
            searchIcon={renderSearchIcon}
            value={inputValue}
          />
        )}
      />
      {!!helperText && (
        <View style={styles.helperTextWrapper}>
          <TouchableOpacity
            accessibilityRole={canResetToInitialArea ? 'button' : undefined}
            disabled={!canResetToInitialArea}
            onPress={() => {
              if (!canResetToInitialArea) return;

              setInputValue(initialAreaName || '');
              setIsFocused(false);
              setSearchBarRenderKey((currentKey) => currentKey + 1);
              onSelectArea({ id: initialAreaId, label: initialAreaName || '' });
            }}
          >
            <WrapperRow>
              <RegularText small style={styles.helperText}>
                {helperText}
              </RegularText>
            </WrapperRow>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
});

const createStyles = (colors: ThemeColorPalette) => ({
  autoCompleteContainer: {
    width: '100%'
  },
  autoCompleteInputContainer: {
    backgroundColor: colors.transparent,
    borderBottomWidth: 0,
    borderTopWidth: 0,
    borderWidth: 0,
    minHeight: normalize(42)
  },
  autoCompleteListContainer: {
    elevation: 2,
    shadowColor: colors.shadow,
    shadowOffset: { height: 5, width: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    width: '100%'
  },
  autoCompleteList: {
    backgroundColor: colors.surface,
    paddingHorizontal: normalize(6),
    position: 'relative',
    ...Platform.select({
      ios: {
        borderWidth: 0
      },
      android: {
        borderColor: colors.border,
        borderRadius: 0,
        borderWidth: normalize(1),
        maxHeight: normalize(300)
      }
    })
  },
  helperText: {
    color: colors.textMuted
  },
  helperTextWrapper: {
    marginTop: normalize(8),
    paddingHorizontal: normalize(16)
  },
  searchBarContainerStyle: {
    backgroundColor: colors.backgroundRgba,
    borderColor: colors.borderRgba,
    borderWidth: StyleSheet.hairlineWidth,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderRgba,
    borderTopColor: colors.borderRgba,
    padding: normalize(6)
  },
  searchBarInputContainerStyle: {
    backgroundColor: colors.transparent
  },
  searchBarInputStyle: {
    backgroundColor: colors.transparent,
    color: colors.text,
    fontFamily: 'regular',
    fontSize: normalize(16)
  },
  searchBarLeftIconContainerStyle: {
    backgroundColor: colors.transparent,
    marginLeft: normalize(6)
  },
  searchBarMarginLeft: {
    marginLeft: normalize(8)
  },
  searchBarRightIconContainerStyle: {
    backgroundColor: colors.transparent
  },
  suggestionItem: {
    backgroundColor: colors.surface,
    minHeight: normalize(48),
    justifyContent: 'center',
    paddingHorizontal: normalize(12),
    paddingVertical: normalize(10)
  }
});
