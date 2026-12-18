# App design system dark-mode overrides

Remote `appDesignSystem` values at the root of each section are the shared/light-mode
configuration. Add a `dark` object to override only the values that differ in dark mode:

```json
{
  "appDesignSystem": {
    "serviceTiles": {
      "tileStyle": {
        "backgroundColor": "#7CF7EF",
        "borderRadius": 8
      },
      "dark": {
        "tileStyle": {
          "backgroundColor": "#164E4A"
        }
      }
    }
  }
}
```

Overrides are merged recursively. In this example, dark mode uses the dark background while
retaining the shared `borderRadius`. The `dark` metadata is removed before the resolved styles are
passed to React Native.

A complete copy-ready configuration fragment is available in
[`app-design-system-dark-mode.json`](./app-design-system-dark-mode.json).

The current card-list configuration names are `overtitleStyle` and `overtitle`; the legacy
`topTitleStyle` and `topTitle` names should not be used in new remote configurations.
Service-tile icon dimensions use the React Native icon-style key `size`, not `iconSize`.
For named outline icons, `color` is the normal line color and `strokeColor` is an optional
override. Use `fillColor` only when the icon should intentionally have a separate fill. Omitting
`fillColor` keeps Tabler outline icons transparent in both themes.

Remote service SVGs inherit the configured icon color. Monochrome black `fill` and `stroke` values
are converted to that color; invalid, missing, or timed-out icon sources render a themed fallback
icon instead of remaining blank or showing an endless loading indicator.

## Header information icon

The remote `infoModal` icon inherits the header text color for shapes without a fill.
Use `fill="none"` for outlines that should stay hollow in both themes.

## Service tile images

In the `homeService` JSON array, keep the default image URL in `tile` and add an optional
`dark.tile` to the same entry. The image switches when the theme changes. Entries without
a dark image use the default URL in both themes. Keep navigation settings on the entry.

```json
{
  "tile": "https://example.com/events.png",
  "dark": {
    "tile": "https://example.com/events-dark.png"
  },
  "accessibilityLabel": "Events",
  "routeName": "Index",
  "params": { "title": "Events", "query": "eventRecords" }
}
```

## Service tile layout and label wrapping

Styled service tiles use a shared default gap of `normalize(5)` horizontally and vertically.
Their width is calculated from the measured row width and current column count. Incomplete rows
are centered as a group unless `alignIncompleteRowsLeft` is enabled. Custom tile margins can
override the default spacing; a `marginBottom` override is not required for equal default gaps.
Rows are grouped by the responsive column count and do not wrap again in the native layout.
Rows use the same effective orientation-specific column counts as their tiles, including global and mixed per-item overrides. Mixed sizes are packed in order by their share of a row.
Unstyled icon tiles retain the default row counts. A fractional override such as `2.7` tunes
their width while keeping three icons per row. Image tiles and tiles with a global or per-item
tile style use the full configured column share, so the same `2.7` override fits two per row.
Measured tiles can shrink within their row to accommodate rounding and custom spacing. Image tiles, including unstyled tiles, size their images from the measured content width to prevent clipping.

Long compound labels can include a zero-width space (`\u200B`) at a preferred word boundary in
the remote `homeService` JSON. It allows a line break without displaying a space or hyphen:

```json
{
  "title": "Familien\u200Bportal",
  "accessibilityLabel": "Familienportal"
}
```

Likewise, use `"Senioren\u200Bportal"` for the visible title and keep the accessibility label and
`params.title` as `"Seniorenportal"`. A soft hyphen (`\u00AD`) is another option when a visible
hyphen is desired at the line break. These are preferred break opportunities, not mandatory
newlines; labels can remain on one line when there is enough room.

## Static-content carousel button icons

Carousel button styles support the same recursive `dark` override. Place it directly beside the
light icon color:

```json
{
  "button": {
    "style": {
      "iconColor": "#FFFFFF",
      "iconPosition": "right",
      "dark": {
        "iconColor": "#141414"
      }
    },
    "routeName": "SueReport",
    "iconName": "Plus",
    "title": "Etwas melden",
    "params": {}
  }
}
```

`#FFFFFF` matches the light palette's `onPrimary` color and `#141414` matches its dark-mode
equivalent.
