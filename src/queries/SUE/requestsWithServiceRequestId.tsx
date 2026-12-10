import _camelCase from 'lodash/camelCase';
import _mapKeys from 'lodash/mapKeys';

import { fetchSueEndpoints } from '../../helpers';

export const requestsWithServiceRequestId = async (serviceRequestId: number) => {
  const { sueFetchObj = {}, sueRequestsUrlWithServiceId = '' } = await fetchSueEndpoints(
    serviceRequestId
  );

  const result = await fetch(sueRequestsUrlWithServiceId, sueFetchObj);

  // A missing report replaces any previously cached public detail.
  if (result.status === 404) return null;

  if (!result.ok || result.status === 204) {
    throw new Error(`SUE report lookup failed with HTTP ${result.status}`);
  }

  const response = await result.json();

  // convert media_url to JSON, as it is returned as a string by the API
  if (response?.media_url) {
    response.media_url = JSON.parse(response.media_url);
  }

  return new Promise((resolve) => {
    // return with converted keys to camelCase for being accessible per JavaScript convention
    resolve(_mapKeys(response, (value, key) => _camelCase(key)));
  });
};
