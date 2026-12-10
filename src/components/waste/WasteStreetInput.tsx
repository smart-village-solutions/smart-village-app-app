import React, { useContext } from 'react';
import Autocomplete from 'react-native-autocomplete-input';

import { texts } from '../../config';
import { useFilterStreets, useWasteAddresses } from '../../hooks';
import { useTheme } from '../../hooks/useTheme';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { OrientationContext } from '../../OrientationProvider';
import { SettingsContext } from '../../SettingsProvider';
import { Label } from '../Label';
import { LoadingSpinner } from '../LoadingSpinner';
import { Wrapper, WrapperVertical } from '../Wrapper';

import { createWasteInputStyles } from './wasteInputStyles';
import { WasteSuggestionList } from './WasteSuggestionList';

type Props = {
  isFocused: boolean;
  renderSuggestions: {
    inputValue: string;
    inputValueCity: string;
    setInputValue: (value: string) => void;
    renderSuggestion: ({ item }: { item: any }) => JSX.Element;
  };
  setIsFocused: (val: boolean) => void;
};

const useStreetSearch = (
  inputValue: string,
  minSearchLength: number,
  isFocused: boolean,
  city?: string
) => {
  const isTwoStep = city !== undefined;
  const search = isTwoStep ? inputValue.trim() : inputValue;
  const meetsMinimumLength = search.length >= minSearchLength;
  const { data, error, loading } = useWasteAddresses({
    minSearchLength: isTwoStep ? 0 : minSearchLength,
    search: city ?? inputValue
  });
  const { filterStreets } = useFilterStreets(city ?? '', isFocused);
  const addresses = data?.wasteAddresses;
  const streets = !isTwoStep || meetsMinimumLength ? filterStreets(search, addresses) : [];

  return {
    streets,
    isLoading: meetsMinimumLength && loading,
    meetsMinimumLength,
    error,
    addresses
  };
};

const getStreetSearchHint = (
  isTwoStep: boolean,
  inputValue: string,
  { streets, isLoading, meetsMinimumLength, error, addresses }: ReturnType<typeof useStreetSearch>
) => {
  if (!isTwoStep || !meetsMinimumLength || !inputValue.trim() || isLoading) return;
  if (streets.length) return 'selectStreetSuggestion';
  if (error) return 'streetSearchError';
  if (addresses) return 'noMatchingStreets';
};

export const WasteStreetInput = ({ isFocused, renderSuggestions, setIsFocused }: Props) => {
  const { colors } = useTheme();
  const styles = useThemeStyles(createWasteInputStyles);
  const { dimensions } = useContext(OrientationContext);
  const { globalSettings } = useContext(SettingsContext);
  const { settings = {} } = globalSettings;
  const { wasteAddresses = {} } = settings;
  const {
    isInputAutoFocus,
    minSearchLength = 2,
    twoStep: hasWasteAddressesTwoStep = false,
    texts: wasteAddressesTexts = {}
  } = wasteAddresses;
  const wasteTexts = { ...texts.wasteCalendar, ...wasteAddressesTexts };
  const { inputValue, inputValueCity, setInputValue, renderSuggestion } = renderSuggestions;
  const searchState = useStreetSearch(
    inputValue,
    minSearchLength,
    isFocused,
    hasWasteAddressesTwoStep ? inputValueCity : undefined
  );
  const { streets, isLoading } = searchState;
  const hintKey = getStreetSearchHint(hasWasteAddressesTwoStep, inputValue, searchState);

  /**
   * The variable `isStreetResultsHidden` indicates whether the street results should be hidden based
   * on the focused state of the street input and the auto-focus configuration, considering the presence
   * of input value; it is set to `true` if the conditions are met, indicating that the street results
   * should be hidden.
   */
  const isStreetResultsHidden = !isFocused || (!isInputAutoFocus && !inputValue);

  return (
    <Wrapper style={styles.noPaddingTop}>
      <Label bold>{wasteTexts.street}</Label>
      <Autocomplete
        autoCorrect={false}
        autoFocus={!hasWasteAddressesTwoStep && isInputAutoFocus}
        containerStyle={[
          styles.autoCompleteContainer,
          hasWasteAddressesTwoStep && styles.noBorderTop
        ]}
        data={streets}
        disableFullscreenUI
        flatListProps={{
          keyboardShouldPersistTaps: 'handled',
          keyExtractor: (item, index) => `${item.id}-${index}`,
          renderItem: renderSuggestion,
          style: styles.autoCompleteList
        }}
        hideResults={isStreetResultsHidden}
        inputContainerStyle={styles.autoCompleteInputContainer}
        listContainerStyle={[
          styles.autoCompleteListContainer,
          { maxHeight: dimensions.height / 2.5 }
        ]}
        onBlur={() => setIsFocused(false)}
        onChangeText={(text) => setInputValue(text)}
        onFocus={() => setIsFocused(true)}
        placeholder={wasteTexts.street}
        renderResultList={WasteSuggestionList}
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.primary}
        style={styles.autoCompleteInput}
        value={inputValue}
      />
      {!!hintKey && (
        <WrapperVertical>
          <Label small accessibilityLiveRegion="polite">
            {wasteTexts[hintKey]}
          </Label>
        </WrapperVertical>
      )}
      <LoadingSpinner loading={isLoading} />
    </Wrapper>
  );
};
