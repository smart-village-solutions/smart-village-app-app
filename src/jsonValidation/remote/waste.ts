import {
  bool,
  color,
  count,
  list,
  name,
  nullable,
  object,
  oneOf,
  record,
  Rule,
  shape,
  text
} from './rules';

const slot = shape({
  id: nullable(name),
  default_lead_days: nullable(count),
  max_lead_days: nullable(count)
});
const slots: Rule = (value) => {
  if (!Array.isArray(value) || !list(slot)(value)) return false;
  const ids = value.map((entry) => entry.id).filter(Boolean);
  return new Set(ids).size === ids.length;
};
const channel = shape({ slots });
const wasteType = shape({
  color,
  selected_color: color,
  label: text,
  icon: text,
  notification_kind: oneOf('disruption'),
  reminders: shape({
    channels: shape({ calendar: bool, email: bool, push: bool }),
    email: channel,
    push: channel
  })
});

export const wasteTypes: Rule = (value) =>
  object(value) && !!Object.keys(value).length && record(wasteType)(value);
