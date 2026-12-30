import { params } from './home';
import { either, list, name, object, oneOf, refine, Rule, shape, text } from './rules';

// The floor plan parser also accepts numeric strings from older files.
const numeric: Rule = (value) =>
  (typeof value === 'number' || name(value)) && Number.isFinite(Number(value));
const size: Rule = (value) => numeric(value) && Number(value) > 0;

const pin = shape(
  {
    id: name,
    title: name,
    x: numeric,
    y: numeric,
    accessibilityLabel: text,
    buttonTitle: text,
    description: text,
    floorId: text,
    floorTitle: text,
    icon: text,
    listId: text,
    type: oneOf('info', 'room', 'service', 'warning'),
    params,
    routeName: text,
    linkedContentType: oneOf('poi', 'event', 'news', 'page', 'contact'),
    linkedContentId: text
  },
  ['id', 'title', 'x', 'y']
);

const floor = shape(
  {
    id: name,
    title: text,
    svg: text,
    svgXml: text,
    svgUrl: text,
    pins: list(pin),
    viewBox: shape({ x: numeric, y: numeric, width: size, height: size }, ['width', 'height'])
  },
  ['id', 'viewBox']
);
const floors = refine(list(floor), (value) => Array.isArray(value) && value.length > 0);
const options = {
  id: text,
  title: text,
  initialFloorId: text,
  initialViewMode: oneOf('list', 'svg')
};
export const floorPlan = either(
  floors,
  shape({ ...options, floors }, ['floors']),
  refine(
    shape({ ...options, ...floor.fields }, floor.required),
    (value) => object(value) && value.floors === undefined && floor(value)
  )
);
