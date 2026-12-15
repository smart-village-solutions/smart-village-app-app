# Configure list styles from Main Server

Use the optional `listStyles` Static Content to change individual list properties for
one municipality. An app build or JavaScript update containing this feature must
reach the device first. Later style changes use the existing public JSON request.

## Quick start

1. Open Static Contents for the intended municipality. Create a **JSON** entry named
   **`listStyles`**. Match the spelling and case exactly. Select the applicable app
   version if the server manages content by version. Leave the entry absent for
   municipalities that should continue using the built-in styles.
2. Copy [listStyles.json](./examples/listStyles.json) into the entry. It contains
   all six list types followed by a `queries` section for specific screens.
   Paste the object directly, without an extra `listStyles` wrapper.
3. Edit the relevant fields. For example, set `textListStyle.titleStyle.fontSize`
   to `18` to enlarge text-list titles. Keep the other values for the standard
   appearance, or remove fields that should follow future app updates.
4. Save the entry and refresh the home screen. Check the affected list in both
   themes, then check a different list type to confirm the scope.

Keep the rules for all list types in this one document. When updating an existing
entry, save a copy of its current JSON and merge the new keys into it. Replacing
the entire document with a single example removes the other overrides.

## Using the full template

| To change | Edit |
| --- | --- |
| All standard cards | `cardListStyle` |
| Only card titles in dark mode | `cardListStyle.dark.titleStyle` |
| Only vertical POI cards without images | Set `queries.pointsOfInterest.enabled` to `true`, then edit `queries.pointsOfInterest.cardListStyle.withoutImage` |
| Search results or waste collection rows | `queries.search.groupedListStyle` or `queries.wasteStreet.groupedListStyle` |

Each list block uses the same order where supported. The outer and inner
containers come first, followed by text, images, icons, counts and dividers.
The final `dark` block contains only the fields that differ in dark mode.

### Built-in styles

The file captures the configurable defaults of this branch before normalization.
Numbers and colors in the template become explicit overrides when published.
They can replace municipality branding, item-specific styling or future defaults.
For a single change, copy just the relevant key and its parent objects. Use
`{}` to follow all app defaults, including the original row heights.

| Editable block | Title size / line height | Subtitle | Overtitle | Vertical padding |
| --- | --- | --- | --- | --- |
| `cardListStyle` | condbold 17 / 23 | regular 14 / 18 | condbold 13 / 15 | 16 |
| `textListStyle` | condbold 17 / 23 | regular 14 / 18 | condbold 13 / 15 | 16 |
| `cardTextListStyle` | condbold 19 / 25 on the leading card, 17 / 23 on text rows | regular 14 / 18 | condbold 13 / 15 | 16 |
| `imageTextListStyle` | condbold 17 / 23 | regular 14 / 18 | condbold 13 / 15 | 16 |
| `groupedListStyle` | bold 16 / 22 | regular 16 / 22 | bold 14 / 18 | 16 |
| `categoryListStyle` | bold 16 / 22 | regular 14 / 18 | — | 15.8 |
| `queries.search.groupedListStyle` | condbold 17 / 23 | regular 14 / 18 | condbold 13 / 15 | 16 |
| `queries.wasteStreet.groupedListStyle` | regular 16 / 22 | — | — | 16 |

### Defaults that depend on the row

The template omits fields that would force a single value across several layouts.
Omitting a field keeps the earlier rule or the component default. The
[palette](../src/config/colors.ts) and [text components](../src/components/Text.js)
supply the colors and type sizes.

| Field | How the app chooses the default |
| --- | --- |
| Card `containerStyle.paddingHorizontal` | Vertical cards use 0 and horizontal cards use 14. |
| Mixed `titleStyle.fontSize` and `lineHeight` | The leading image card uses 19 / 25. Text rows use 17 / 23, including the first row without an image. Adding either field affects both layouts. |
| Font weight and alternate titles | The registered font family supplies the weight. To preserve `isHeadlineTitle: false` rows, omit title overrides. These rows use bold 14 / 18, or bold 16 / 22 in a mixed list. |
| Counts | Category counts use bold 14 / 20. Text row counts use bold 16 / 22. Only the color is configurable. |
| Background | Standard rows are transparent. Date groups use `#EAEAEA` in light mode and `#2A2A2A` in dark mode. Search rows stay transparent. Waste rows use the theme surface. |
| Divider visibility | Text and category rows normally show a line. The last section row and last tour category normally hide it. Item-specific settings can override this. Cards hide the line by default. |
| Divider width and color | The device supplies `StyleSheet.hairlineWidth`. The default React Native Elements divider is `#BCBBC1` below one layout unit and `rgba(0, 0, 0, 0.12)` otherwise. Cards use the theme border when enabled. |

Publishing group styles also enables the 48-unit minimum touch target.

## Match image-free POI cards to category rows

In [listStyles.json](./examples/listStyles.json), change
`queries.pointsOfInterest.enabled` from `false` to `true`. The rule gives
image-free POI cards the category title font and a theme-colored divider.
Switch it back to `false` to return to the general card styles.

If this is the only change the municipality needs, the following excerpt works
as the entire content. It leaves all other styles under app control.

```json
{
  "queries": {
    "pointsOfInterest": {
      "enabled": true,
      "cardListStyle": {
        "withoutImage": {
          "titleStyle": { "fontFamily": "bold", "fontSize": 16, "lineHeight": 22 },
          "divider": { "visible": true }
        }
      }
    }
  }
}
```

Check the target app's actual category sizes when reusing this recipe. For example,
a version with category text at 14 and line height 20 needs those two values.
Compare a vertical POI card without an image, a card with an image, a tour and
the horizontal home carousel. Only the first row should change with this recipe.
This rule covers all categories returned by `pointsOfInterest`, including construction
sites when they are POIs. It does not select one category by its translated title.

## How overrides work

A single field is enough. This example changes only the title size on card lists.

```json
{
  "cardListStyle": {
    "titleStyle": { "fontSize": 12 }
  }
}
```

Given a local title with `fontSize: normalize(24)` and `fontWeight: 'bold'`, the
result before accessibility scaling has `fontSize: normalize(12)` and keeps
`fontWeight: 'bold'`. The original style object stays intact.

For each field, the last valid value in the following order wins.

1. Existing component styles, including item-specific design-system overrides.
2. The list type at the document root, for example `cardListStyle`.
3. Its `withoutImage` block on qualifying rows.
4. The list type inside `queries.<query>`.
5. The query-specific `withoutImage` block.

In dark mode each step also reads its own `dark` block immediately after the shared
values at that step. Put `dark` inside the list type or inside `withoutImage`.
Accessibility and layout safeguards apply last. An omitted field inherits the
earlier value. Use a JSON boolean such as `false` to switch a divider off.

### Multiple types and dark mode

```json
{
  "cardListStyle": {
    "containerStyle": { "paddingVertical": 12 },
    "titleStyle": { "fontSize": 18, "color": "#17324D" },
    "dark": {
      "titleStyle": { "color": "#DAEDFF" }
    }
  },
  "textListStyle": {
    "subtitleStyle": { "fontSize": 14, "lineHeight": 20 },
    "divider": { "visible": true, "color": "#CCCCCC", "width": 1 },
    "dark": {
      "divider": { "color": "#666666" }
    }
  },
  "queries": {
    "newsItems": {
      "cardListStyle": {
        "titleStyle": { "fontSize": 20 }
      }
    }
  }
}
```

News cards use size 20 and inherit the theme-specific color and padding. Other cards
keep size 18. News shown as a text list uses the text-list rules.

## Choose the correct list type

The setting follows the active list presentation, including the user's list choice.
It cannot change a screen's list type or add fields that the row does not render.

| Key | Applies to | Notes |
| --- | --- | --- |
| `cardListStyle` | Standard card rows | Includes horizontal cards for base rules. Cards require `divider.visible: true` to add a line. An explicitly suppressed item divider stays hidden. |
| `textListStyle` | Standard text rows, including the default text renderer | Supports title, subtitle, overtitle, count, arrow and divider when present. |
| `cardTextListStyle` | Mixed card and text lists | Controls both the leading card and subsequent text rows, including a first row rendered as text. |
| `imageTextListStyle` | Text rows with a thumbnail | Use `imageStyle.borderRadius` for the thumbnail. |
| `groupedListStyle` | Grouped entries and grouped search rows | Search uses text rows. Date groups apply the container to the group and content to each entry. Waste groups expose the container, type label and divider. Date labels, section headers, status text and waste warnings keep their existing styles. |
| `categoryListStyle` | Category rows | Includes the count and arrow. URL-based category icons keep their original colors. |

Use the exact query values from [the query definitions](../src/queries/types.ts),
for example `pointsOfInterest`, `tours`, `newsItems`, `eventRecords`, `categories`,
`search` and `wasteStreet`. POIs and tours can share a list preference while
remaining separate queries. Dedicated voucher, volunteer and SUE report renderers
and standalone rows outside the list dispatcher keep their existing styles.

`withoutImage` checks for a missing or empty `picture.url` on a vertical row. A
failed download still has a URL. A text view can hide a supplied image while
the item still has a URL. Category and date-group containers have no row image.
Horizontal lists ignore `withoutImage`.

## Supported fields

All fields are optional. Use JSON numbers without units. Size limits are inclusive
and checked before device normalization. Unknown keys, invalid types, negative
spacing and out-of-range values are ignored independently.

| Object | Properties | Accepted values |
| --- | --- | --- |
| `queries.<query>` | `enabled` | Boolean. `false` skips all styles under that query, including dark mode and image conditions. `true` or an omitted key applies them. General list styles still apply. |
| `titleStyle`, `subtitleStyle`, `overtitleStyle` | `fontSize`, `lineHeight` | 12–48 and 14–80 respectively |
| Same text objects | `fontFamily` | `regular`, `bold`, `italic`, `bold-italic`, `condbold`, `condbold-italic`, `condbold-regular` |
| Same text objects | `fontWeight`, `color` | `"normal"` or `"bold"`, and an opaque hex color |
| `containerStyle`, `contentContainerStyle` | `paddingHorizontal`, `paddingVertical`, `borderRadius` | 0–32 |
| `containerStyle` | `backgroundColor` | Opaque hex color |
| `imageStyle` | `borderRadius` | 0–64 |
| `iconStyle`, `badgeStyle` | `color` | Opaque hex color for supported icons and numeric counts |
| `divider` | `visible`, `width`, `color` | Boolean, 1–4 and opaque hex color. Omit width for a native hairline. |

Colors use `#RGB` or `#RRGGBB`. The app accepts only the fields above. Remote
content cannot set handlers, accessibility roles, labels, opacity, fixed row
heights or truncation rules. A color or width by itself leaves divider visibility
under the control of the row.

## Accessibility and verification

- The app normalizes dimensions once. The shared text component then applies the
  user's text multiplier to font size and line height. A 12-unit title at 150%
  uses `normalize(12) * 1.5`. If the resulting font would exceed its inherited
  line height, the app increases the line height to avoid clipping.
- Bold text preference takes precedence over remote font choices. High contrast
  drops remote colors. Grayscale converts accepted colors through the theme helper.
- The app checks remote foreground colors against the resolved background or theme
  surface and remote backgrounds against theme text. Pairs below 4.5:1 fall back.
  Check screens with custom backgrounds separately. Divider colors need visual review.
- Compact typography or vertical padding triggers a 48-unit minimum row height.
  Styled date groups also apply that minimum to each tappable entry.
  Test long titles on small screens at the largest text setting. Existing line limits
  and loading behavior still apply.
- Check light and dark modes, high contrast, grayscale, bold text and large type.
  Verify names, reading order and navigation with VoiceOver and TalkBack. Compare
  an unconfigured municipality and test the image and query exclusions above.

## Refresh, troubleshooting and rollback

[ConfigurationsProvider](../src/ConfigurationsProvider.tsx) requests the public
JSON once per provider using [useStaticContent](../src/hooks/staticContent.ts)
and the app version. The refresh key is `publicJsonFile-listStyles`. The standard
[daily cache policy](../src/hooks/TimeHooks.ts) can reuse a cached response until
the end of the day. Refresh the home screen while online to request the latest
document immediately. The list can render while content loads. An offline device
may continue using a cached version.

| Symptom | What to check |
| --- | --- |
| Nothing changes | Confirm the municipality, app version, JSON type, exact name and active list type. Check for an extra `listStyles` wrapper. Refresh online. |
| Only some rows change | Check `queries.<query>.enabled`, query casing, `picture.url`, orientation of the list, and whether this screen uses a dedicated renderer. |
| A value has no effect | Check the supported fields and ranges, the nearest `dark` block and the device's accessibility settings. |
| An old look persists | Confirm that the device fetched the updated version of the public file. A temporary network failure may leave a cached value available. |

To roll back one change, remove just that field. To restore all defaults, publish
`{}` in the same entry and refresh online. A missing document or an unusable response
with no cached styles also leaves the existing appearance in place.

The [style resolver](../src/helpers/listStyle.ts) and [list hook](../src/hooks/useListStyle.ts)
select styles per mounted list. Run these checks after editing the example or the schema.

```sh
yarn test --runInBand --runTestsByPath __tests__/helpers/listStyle.test.ts __tests__/hooks/listStyles.test.js __tests__/ConfigurationsProvider.test.tsx
```
