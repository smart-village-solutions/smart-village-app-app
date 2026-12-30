# HomeScreen Section Configuration Integration Guide

## Overview

This document explains the integration and configuration of the HomeScreen in the Smart Village App. It summarizes the latest changes in `src/screens/HomeScreen.js` and provides step-by-step instructions for integrating and customizing the entire HomeScreen – including static UI components like the carousel, widgets, live ticker, and footer, as well as data-driven sections (news, events, points of interest).

## Summary of Changes

- HomeScreen now supports dynamic, full-screen configuration via `homeScreenConfig` from global settings.
- Every visible element on the HomeScreen – including LiveTicker, ConnectedImagesCarousel, Widgets, Disturber, HomeService, HomeButtons, and About – can be controlled through `homeScreenConfig`.
- Each entry in `homeScreenConfig` uses either a `type` field (for static UI components) or a `query` field (for data-driven sections).
- Default and custom section logic is unified. If `homeScreenConfig` is not provided, a default configuration is applied automatically.
- Category-based news sections and volunteer event toggles are supported.

## Integration Steps

1. **Configuration Source**: Ensure `globalSettings` provides `homeScreenConfig` and `sections` objects. These are typically loaded from remote or local settings.
2. **Entry Types**: Each `homeScreenConfig` entry must define either:
   - `type`: One of `liveTicker`, `carousel`, `widgets`, `disturber`, `homeService`, `homeButtons`, `about` (for static UI components).
   - `query`: One of `newsItems`, `pointsOfInterestAndTours`, or `eventRecords` (for data-driven sections).
3. **Visibility**: Use `show: true/false` on every entry to toggle visibility. Omitting `show` defaults to `true` for `type`-based entries.
4. **Order**: The order of entries in `homeScreenConfig` determines the render order on screen.
5. **Navigation**: `homeService` and `about` default to drawer navigation. Use `navigationTypes` on individual entries to enable them in tabs.
6. **Default Fallback**: If `homeScreenConfig` is empty or not provided, HomeScreen uses a built-in default that mirrors the previous hardcoded layout.
7. **Refresh Logic**: Pull-to-refresh and event-based refresh are handled via `DeviceEventEmitter` and the `HOME_REFRESH_EVENT` constant.

## Component Types Reference

| `type`        | Component                   | Notes                                                              |
| ------------- | --------------------------- | ------------------------------------------------------------------ |
| `liveTicker`  | `<LiveTicker>`              | Defaults to `publicJsonFile: "homeLiveTicker"`                     |
| `carousel`    | `<ConnectedImagesCarousel>` | Defaults to `publicJsonFile: "homeCarousel"`                       |
| `widgets`     | `<Widgets>`                 | Uses the entry's `widgets` array or `globalSettings.widgets`         |
| `disturber`   | `<Disturber>`               | Defaults to `publicJsonFile: "homeDisturber"`                      |
| `homeService` | `<HomeService>`             | Defaults to `publicJsonFile: "homeService"`                        |
| `homeButtons` | `<HomeButtons>`             | Defaults to `publicJsonFile: "homeButtons"`                        |
| `about`       | `<About>`                   | Defaults to `publicJsonFile: "homeAbout"` and uses home refresh     |

### Per-section overrides

Each block can be repeated. Use distinct `publicJsonFile` names for independent content and
personalized service tile preferences. Widget groups use inline arrays and share the existing
`appDesignSystem.widgets` styles.

| Section | Optional field | Behavior |
| --- | --- | --- |
| `widgets` | `widgets` | Accepts the same names and objects as the global array. Omit to inherit it. An empty array hides this group. |
| `homeService`, `about` | `navigationTypes` | Use `["tab"]`, `["drawer"]` or both. An empty array hides the block. Missing or invalid restrictions retain the drawer default. `show: false` always hides the block. |
| `homeService`, `about` | `title` | Overrides `sections.headlineService` or `sections.headlineAbout`. An empty string hides the heading. |
| `homeService` | `showGradient` | Defaults to `true`. Set to `false` for a plain background, including tile editing. |
| `about` | `showVersionNumber` | Defaults to `true`. Set to `false` to hide the version even when the JSON is empty. The standalone About screen is unaffected. |

For example, insert these entries into `homeScreenConfig` to separate two widget groups with a service block.

```json
[
  { "type": "widgets", "widgets": ["weather", "lunch"] },
  {
    "type": "homeService",
    "publicJsonFile": "homeQuickAccess",
    "navigationTypes": ["tab", "drawer"],
    "title": "Schnellzugriff",
    "showGradient": false
  },
  { "type": "widgets", "widgets": ["event", "survey"] },
  {
    "type": "about",
    "publicJsonFile": "homeContact",
    "navigationTypes": ["tab", "drawer"],
    "title": "Kontakt und Öffnungszeiten",
    "showVersionNumber": false
  }
]
```

### Optional visibility rules

Omitting `visibility` keeps existing behavior. Add it to a `homeScreenConfig` entry (including
query sections), a widget object, a Disturber item, a HomeButtons or FloatingButton item, a
service tile (including `profileService`), an About row, a `navigation` entry or an object in
`tabNavigation.tabConfigs`. String shortcuts keep their current behavior.

```json
{
  "type": "disturber",
  "publicJsonFile": "weihnachtsmarkt",
  "visibility": {
    "enabled": true,
    "dateStart": "2027-12-01",
    "dateEnd": "2027-12-26",
    "weekdays": [5, 6, 7],
    "timeStart": "10:00",
    "timeEnd": "22:00",
    "platforms": ["ios", "android"],
    "authentication": "all",
    "minAppVersion": "5.1.0"
  }
}
```

All configured checks must pass alongside existing checks such as `show`, `navigationTypes`,
`visibleScreens`, notice dates, dismissals, roles and personal preferences. A rule controls
presentation only. Keep authorization checks on the server.

| Field | Behavior |
| --- | --- |
| `enabled` | Only the boolean `false` disables an item. |
| `dateStart`, `dateEnd` | Inclusive local calendar dates in `YYYY-MM-DD`. Either bound may be omitted. |
| `weekdays` | ISO weekday numbers, Monday 1 through Sunday 7. |
| `timeStart`, `timeEnd` | Device time in `HH:mm`. Start inclusive, end exclusive. Friday 22:00–02:00 includes early Saturday, even if Friday is the last allowed date. |
| `platforms` | Allowed platforms are `ios` and `android`. |
| `authentication` | `all`, `loggedIn` or `loggedOut` for the app profile. Session-specific items wait for profile initialization. |
| `minAppVersion` | Compare numeric version components against the installed Expo app version. |

In the Service editor, scheduled tiles keep their saved positions while hidden. Dragging
reorders the visible tiles, and visibility preferences survive schedule changes during editing.

Unrecognized values and empty weekday or platform lists impose no restriction. Scheduled
items update at minute boundaries and on return to the foreground. Hidden tabs keep their
stack numbers reserved for existing links. A hidden slot opens Home instead of its configured
content. When all tabs are hidden, Home stays available. Built-in settings access remains available.

### Widget padding

Every home widget, including weather, uses `WidgetContainer` for its padding and touch target.
The default vertical padding is `normalize(16)` on each side. The existing horizontal content
insets are `normalize(12)` in a single-column list and `normalize(4)` in a multi-column grid;
the widget section's outer horizontal inset remains `normalize(16)`.

Municipality styles in `appDesignSystem.widgets.widgetStyle` override these defaults on this
same container. They are not added to another padding inside `WidgetContent`. For example,
`{"paddingVertical": 8}` produces `normalize(8)` at the top and bottom of every widget in both
layouts. `padding`, axis-specific, edge-specific, and directional overrides remain supported,
including zero. An explicit `padding` also replaces the default horizontal content inset.
Font, icon, background, border, margin, and theme overrides retain their existing configuration
paths. Responsive dimensions remain controlled by the widget layout and the minimum touch
target remains 48 points.

Icon/value groups wrap within narrow columns, and their visual row has a minimum height rather
than a fixed height so wrapped values can grow without overlapping the label.

Existing instances that configured padding to compensate for the former nested padding should
review that value: it now describes the final container inset. No new instance flag is required.

### Theme-aware widget SVG icons

All widgets that use `DefaultWidget` support an optional `additionalProps.svg` value. The weather
widget keeps its dedicated OpenWeather image rendering and does not use this option.

The value can be either a complete HTTP(S) URL or an icon name. Icon names are resolved against
`settings.icons.svgFolderUrl` and receive the `.svg` extension automatically.

```json
{
  "widgetName": "custom",
  "text": "Beteiligung",
  "additionalProps": {
    "routeName": "Web",
    "svg": "participation"
  }
}
```

Existing widget configurations remain compatible. Visuals use the following priority:

1. `additionalProps.image`
2. `additionalProps.svg`
3. The widget's existing named or built-in icon

SVG icons use the active theme's `primary` color by default. The widget `iconStyle` can override
`color`, `fillColor`, `strokeColor`, and `strokeWidth`; nested `dark` values in the remote
`appDesignSystem` are resolved before rendering.

Widget SVG files should include a `viewBox` and be designed as monochrome icons. Explicit solid
`fill` and `stroke` colors are replaced with the configured widget color. `none`, `transparent`,
CSS variables, and gradient references are preserved.

## Example Configuration

The following example shows a full `homeScreenConfig` that controls the complete HomeScreen layout:

```json
"homeScreenConfig": [
  {
    "type": "liveTicker",
    "show": true
  },
  {
    "type": "carousel",
    "show": true,
    "publicJsonFile": "homeCarousel"
  },
  {
    "type": "widgets",
    "show": true
  },
  {
    "type": "disturber",
    "show": true
  },
  {
    "limitNews": 15,
    "query": "newsItems",
    "queryVariables": {
      "limit": 3
    },
    "show": true,
    "categoriesNews": [
      {
        "categoryId": 1,
        "categoryTitle": "Nachrichten",
        "categoryTitleDetail": "Nachricht",
        "categoryButton": "Alle Nachrichten anzeigen",
        "indexCategoryIds": [1, 78]
      },
      {
        "categoryId": 2,
        "categoryTitle": "Meldungen",
        "categoryTitleDetail": "Meldung",
        "categoryButton": "Alle Meldungen anzeigen",
        "rootRouteName": "Meldungen"
      }
    ]
  },
  {
    "limitPointsOfInterestAndTours": 15,
    "query": "pointsOfInterestAndTours",
    "queryVariables": {
      "limit": 10,
      "orderPoi": "RAND",
      "orderTour": "RAND",
      "onlyWithImage": true
    },
    "show": true,
    "title": "Sehenswürdigkeiten & Touren",
    "buttonTitle": "Alle Sehenswürdigkeiten & Touren anzeigen"
  },
  {
    "limitEvents": 15,
    "query": "eventRecords",
    "queryVariables": {
      "limit": 3
    },
    "show": true,
    "skipLastDivider": true,
    "title": "Veranstaltungen",
    "buttonTitle": "Alle Veranstaltungen anzeigen"
  },
  {
    "type": "homeService",
    "show": true
  },
  {
    "type": "homeButtons",
    "show": true
  },
  {
    "type": "about",
    "show": true
  }
]
```

### Default Fallbacks for Query Sections

For data-driven sections (`query`-based entries), the following fields are **optional**. When omitted, they fall back to the defaults defined in the `sections` object of `globalSettings` (or the built-in defaults from `src/config/texts.js`):

| Query                      | Optional field                  | Falls back to                                            |
| -------------------------- | ------------------------------- | -------------------------------------------------------- |
| `newsItems`                | `categoriesNews`                | `sections.categoriesNews` (default news categories)      |
| `newsItems`                | `limitNews`                     | `sections.limitNews` (default: `15`)                     |
| `pointsOfInterestAndTours` | `title`                         | `sections.headlinePointsOfInterestAndTours`              |
| `pointsOfInterestAndTours` | `buttonTitle`                   | `sections.buttonPointsOfInterestAndTours`                |
| `pointsOfInterestAndTours` | `limitPointsOfInterestAndTours` | `sections.limitPointsOfInterestAndTours` (default: `15`) |
| `eventRecords`             | `title`                         | `sections.headlineEvents`                                |
| `eventRecords`             | `buttonTitle`                   | `sections.buttonEvents`                                  |
| `eventRecords`             | `limitEvents`                   | `sections.limitEvents` (default: `15`)                   |

All query-based sections support `skipLastDivider: true`. It removes the divider below the last
visible item after all sources have been merged and the configured limit has been applied.

### Backward Compatibility

Existing configurations that only contain `query`-based entries (without any `type` entries) continue to work. However, header components (LiveTicker, Carousel, Widgets, Disturber) and footer components (HomeService, HomeButtons, About) **will not be rendered** unless explicitly added as `type` entries. To retain the full layout, add the desired `type` entries to the config.

## Testing & Validation

- Test with both default (no `homeScreenConfig`) and custom configurations.
- Validate that `show: false` hides the component completely.
- Test drawer vs. non-drawer context for `homeService` and `about` entries.
- Validate navigation for each data section and category.
- Check pull-to-refresh and event-based refresh.
- Verify that component order in the config matches the visual render order.

## Notes & Warnings

- All user-facing text should be sourced from `src/config/texts.js` for localization.
- Do not remove or bypass the default fallback logic unless all deployments provide a valid `homeScreenConfig`.
- When adding new section types, extend the `switch` statement in `renderItem` inside `HomeScreen.js` accordingly.

## References

- See `src/screens/HomeScreen.js` for implementation details.
- See `src/config/texts.js` for UI copy and localization.
- See `src/components/HomeSection.tsx` for data section rendering logic.
