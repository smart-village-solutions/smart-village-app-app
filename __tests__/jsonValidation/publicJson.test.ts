import { InMemoryCache } from 'apollo-cache-inmemory';
import { ApolloClient } from 'apollo-client';
import { ApolloLink, Observable } from 'apollo-link';

import { fileScope, getIssues, showSource } from '../../src/jsonValidation/remote/diagnostics';
import { createContentLink } from '../../src/jsonValidation/remote/contentLink';
import { inspect } from '../../src/jsonValidation/remote/inspect';
import { ContentKind, contentRule } from '../../src/jsonValidation/remote/publicJson';
import { recover } from '../../src/jsonValidation/remote/recovery';
import { GET_PUBLIC_JSON_FILE } from '../../src/queries/publicJsonFiles';

const item = { title: 'Rathaus', routeName: 'Home' };
const image = [{ picture: { uri: 'https://beispiel.de/bild.png' } }];
const slot = { id: 'morgen', default_lead_days: 0, max_lead_days: 7 };
const waste = (slots: unknown[]) => ({
  papier: { label: 'Papier', reminders: { push: { slots } } }
});
const floor = { id: 'EG', viewBox: { width: 10, height: 5 } };
const examples: Record<ContentKind, [unknown, unknown]> = {
  appIntroSlides: [[{ image: 'stadt', title: 'Willkommen', text: 'Start' }], [{ title: 2 }]],
  encounterWelcome: [
    { imageUrl: '', welcomeText: 'Hallo', welcomeTitle: 'Treffpunkt' },
    { welcomeText: 5 }
  ],
  floorPlan: [[floor], { floors: [{ ...floor, pins: [{ x: 2, y: false }] }] }],
  navigation: [{ Home: { ...item, screen: 'Home' } }, { Home: { screen: 7 } }],
  tabNavigation: [
    { tabConfigs: ['Home', { screen: 'Web', iconSet: 'tabler' }] },
    { tabConfigs: [{ screen: 'Web', themeImages: { dark: { icon: 0 } } }] }
  ],
  mapSettings: [{ zoomLevel: { initialZoom: 12 } }, { markerImages: { ort: { uri: 42 } } }],
  wasteTypes: [waste([slot]), waste([slot, slot])],
  'bus-top10': [[1, '2'], [null]],
  carpoolInputConfig: [{ fahrt: ['age'] }, { fahrt: 1 }],
  chatbot: [{ inputHint: 'Frage stellen' }, { showAvatar: 'false' }],
  cities: [['Berlin'], [false]],
  floatingButton: [[item], [{ visibleScreens: 'Home' }]],
  homeAbout: [[item], [{ visibility: { enabled: 1 } }]],
  homeButtons: [[item], [{ targetTabIndex: -1 }]],
  homeCarousel: [image, [{ picture: { uri: 3 } }]],
  homeDisturber: [
    [{ id: 1, pictures: image }],
    [{ dark: { pictures: [{ picture: { uri: 3 } }] } }]
  ],
  homeLiveTicker: [{ text: 'Meldung' }, { liveTickerSettings: { direction: 'links' } }],
  homeService: [[{ ...item, numberOfTiles: { portrait: 3 } }], [{ style: { numberOfLines: -1 } }]],
  infoModal: [[{ Home: item }], [{ Home: { description: false } }]],
  loginModal: [item, { picture: { uri: false } }],
  nestedInfo: [{ children: [item] }, { children: [0] }],
  participationProjectHome: [{ categoryOrder: [1, { id: 'test' }] }, { categoryOrder: [{}] }],
  profileHome: [item, { subQuery: { buttons: [{ invert: 1 }] } }],
  profileCreateContentServiceTop: [[item], [{ iconSet: 'test' }]],
  profileCreateContentServiceBottom: [[item], [{ numberOfTiles: { portrait: -1 } }]],
  serviceContent: [{ forAbove: 'Stadt' }, { forBelowFullWidth: 1 }],
  staticContentList: [[item], [{ title: 42 }]],
  sueReportProgress: [[{ inputs: ['city'] }], [{ requiredInputs: 1 }]],
  volunteerCarousel: [image, [{ picture: null }]],
  'volunteerCarousel-loggedIn': [image, [{ picture: {}, dates: [null] }]],
  walletCardTypes: [[{ title: 'Karte', type: 'bonus' }], [{ apiConnection: { network: 3 } }]]
};

it.each(Object.entries(examples))('checks %s before rendering', (key, [valid, invalid]) => {
  const rule = contentRule(key);
  expect(rule?.(valid)).toBe(true);
  expect(inspect(rule!, valid, key)).toEqual([]);
  expect(inspect(rule!, invalid, key)).toContainEqual(
    expect.objectContaining({ fallback: 'observed' })
  );
  expect(rule?.(invalid)).toBe(false);
  expect(rule?.(recover(rule, invalid, valid, key))).toBe(true);
  const coldStart = recover(rule!, invalid, undefined, key);
  if (coldStart !== undefined) expect(rule?.(coldStart)).toBe(true);
});

it.each(['homeService', 'profileCreateContentServiceTop', 'profileCreateContentServiceBottom'])(
  'keeps fractional tile columns in %s, including themed overrides',
  (key) => {
    const rule = contentRule(key)!;
    const data = [
      {
        ...item,
        numberOfTiles: { portrait: 2.7, landscape: 4.5 },
        dark: { numberOfTiles: { portrait: 1 } }
      }
    ];
    expect(rule(data)).toBe(true);
    expect(recover(rule, data, undefined, key)).toEqual(data);
    expect(inspect(rule, data, key)).toEqual([]);
  }
);

it.each([0, -1, 0.99, Number.NaN, Number.POSITIVE_INFINITY, '2.7'])(
  'recovers only the invalid tile column count %s',
  (landscape) => {
    const rule = contentRule('homeService')!;
    const incoming = [{ ...item, numberOfTiles: { portrait: 2.7, landscape } }];
    const previous = [{ ...item, numberOfTiles: { portrait: 3, landscape: 4.5 } }];
    expect(rule(incoming)).toBe(false);
    expect(inspect(rule, incoming, 'homeService')).toEqual([
      expect.objectContaining({
        path: 'homeService[0].numberOfTiles.landscape',
        expected: 'number ≥ 1'
      })
    ]);
    expect(recover(rule, incoming, previous, 'homeService')).toEqual([
      { ...item, numberOfTiles: { portrait: 2.7, landscape: 4.5 } }
    ]);
    expect(recover(rule, incoming, undefined, 'homeService')).toEqual([
      { ...item, numberOfTiles: { portrait: 2.7 } }
    ]);
  }
);

it('checks map labels and zoom values without rejecting layer expressions', () => {
  const valid = contentRule('mapSettings');
  expect(
    valid?.({
      layerStyles: {
        clusteredCircle: { circleRadius: ['step', ['get', 'point_count'], 12, 10, 22] }
      }
    })
  ).toBe(true);
  expect(valid?.({ zoomLevel: { multipleMarkers: 'nah' } })).toBe(false);
  expect(valid?.({ labelStyles: { labelSizeActive: -1 } })).toBe(false);
  expect(valid?.({ layerStyles: { singleIcon: { iconSize: 'groß' } } })).toBe(false);
});

it('keeps old waste types valid and rejects malformed push and email slots', () => {
  const valid = contentRule('wasteTypes');
  expect(valid?.({ papier: { label: 'Papier', color: 'blue', selected_color: '#3366cc' } })).toBe(
    true
  );
  expect(valid?.({ papier: { color: 'ungültig' } })).toBe(false);
  expect(valid?.(waste([{ ...slot, default_lead_days: -1 }]))).toBe(false);
  expect(valid?.({ papier: { reminders: { email: { slots: [null] } } } })).toBe(false);
  expect(contentRule('constructor')).toBeUndefined();
});

it('protects cached content by file and app version only for managed requests', async () => {
  const cache = new InMemoryCache();
  let content: unknown = [item];
  const transport = new ApolloLink(
    () =>
      new Observable((observer) => {
        observer.next({ data: { publicJsonFile: { __typename: 'PublicJsonFile', content } } });
        observer.complete();
      })
  );
  const client = new ApolloClient({
    cache,
    link: ApolloLink.from([createContentLink(cache), transport])
  });
  const fetch = (version: string, enabled = true) =>
    client.query({
      query: GET_PUBLIC_JSON_FILE,
      variables: { name: 'stadtMenü', version },
      fetchPolicy: 'network-only',
      context: enabled ? { validatePublicJson: contentRule('homeService') } : {}
    });
  const original = await fetch('1');
  const show = () => showSource(fileScope('stadtMenü', '1'));
  content = [{ visibility: { enabled: 'false' } }];
  expect((await fetch('1')).data).toEqual(original.data);
  await expect(fetch('2')).rejects.toThrow();
  expect((await fetch('2', false)).data).toMatchObject({ publicJsonFile: { content } });
  await expect(fetch('2')).rejects.toThrow();
  content = [{ routeName: 'Home', title: 42, isVisible: false }];
  expect((await fetch('1')).data).toMatchObject({
    publicJsonFile: { content: [{ ...item, isVisible: false }] }
  });
  expect((await fetch('3')).data).toMatchObject({
    publicJsonFile: { content: [{ routeName: 'Home', isVisible: false }] }
  });
  expect(
    cache.readQuery({ query: GET_PUBLIC_JSON_FILE, variables: { name: 'stadtMenü', version: '1' } })
  ).toMatchObject({ publicJsonFile: { content: [{ ...item, isVisible: false }] } });
  expect(getIssues()).toEqual([]);
  const hide = show();
  const hideSecond = show();
  expect(getIssues()).toEqual([
    expect.objectContaining({ path: 'stadtMenü[0].title', fallback: 'previous' })
  ]);
  hide();
  expect(getIssues()).toHaveLength(1);
  hideSecond();
  expect(getIssues()).toEqual([]);
  const leave = show();
  expect(getIssues()).toHaveLength(1);
  content = [{ title: 'Kontakt' }];
  expect((await fetch('1')).data).toMatchObject({ publicJsonFile: { content } });
  expect(getIssues()).toEqual([]);
  leave();
  client.stop();
});
