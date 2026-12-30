import {
  bool,
  coordinates,
  count,
  either,
  endpoint,
  finite,
  id,
  ids,
  limit,
  list,
  name,
  object,
  Rule,
  shape,
  strings,
  text
} from './rules';

const api = shape({ apiKey: text, serverUrl: endpoint, id: text });
const apiConfig: Rule = (value) =>
  object(value) &&
  api(value) &&
  shape({ areaService: api, testApi: api, whichApi: text })(value) &&
  (!value.whichApi ||
    (text(value.whichApi) && (value[value.whichApi] === undefined || api(value[value.whichApi]))));

const setting = shape({ name: text, value: text });
const numericSetting = shape({
  name: text,
  value: either(count, (value) => text(value) && /^\d+$/.test(value))
});
const terms = shape({ link: text, injectedJavaScript: text });
const message = shape({ title: text, subtitle: text });
export const reportProgress = list(
  shape({
    content: text,
    inputs: strings,
    requiredInputs: strings,
    subtitle: text,
    title: text
  })
);

export const sue = shape({
  apiConfig,
  geoMap: shape({
    areas: list(shape({ id, name, geometry: object })),
    center: coordinates,
    clusterDistance: count,
    clusterThreshold: limit,
    locationIsRequired: bool,
    locationStreetIsRequired: bool,
    minZoom: finite
  }),
  limitation: shape({
    allowedAttachmentTypes: setting,
    maxAttachmentSize: numericSetting,
    maxFileUploads: numericSetting,
    privacyPolicy: setting
  }),
  limitOfArea: shape({ city: text, errorMessage: text, zipCodes: ids, postalCodes: ids }),
  requiredFields: shape({ email: bool, firstName: bool, lastName: bool, phone: bool }),
  showInternalPendingStatus: bool,
  sueProgress: reportProgress,
  sueReportScreen: shape({
    showFeedbackSection: bool,
    reportTerms: shape({ termsOfService: terms, termsOfUse: terms }),
    reportSendDone: message,
    reportSendLoading: message
  })
});
