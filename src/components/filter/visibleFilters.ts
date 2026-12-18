import _isEqual from 'lodash/isEqual';

import { consts } from '../../config/consts';
import type { FilterProps, FilterTypesProps } from '../../types';

const { FILTER_TYPES } = consts;

export const isVisibleFilter = ({ data, type }: FilterTypesProps) =>
  !!data?.length || type === FILTER_TYPES.CHECKBOX || type === FILTER_TYPES.TEXT;

export const countVisibleFilters = (
  filterTypes: FilterTypesProps[],
  filters: FilterProps,
  initial: FilterProps = {},
  countInitialFilter?: keyof FilterProps
) =>
  filterTypes.filter(isVisibleFilter).filter(({ name, type }) => {
    if (name === 'saveable') return false;

    // Both date inputs represent one applied range.
    const key = type === FILTER_TYPES.DATE ? 'dateRange' : name;
    const value = filters[key];

    if (key !== countInitialFilter && Object.prototype.hasOwnProperty.call(initial, key)) {
      return !_isEqual(value, initial[key]);
    }

    return Array.isArray(value) ? value.length > 0 : !!value;
  }).length;
