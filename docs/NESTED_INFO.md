# NestedInfo menu titles

Set these optional fields on individual entries in the static JSON file's `children` array.
Entries without them keep the current theme and layout. The section heading and destination
title in `params.title` are unchanged.

| Field | Behavior |
| --- | --- |
| `titlePrefix.text` | Shows a symbol or text before the title. If the title already starts with that exact prefix, the app displays it once. |
| `titlePrefix.color` | Overrides the title color for the prefix only. |
| `titleColor` | Sets the text color for the title, including any prefix without its own color. |
| `titleImage` | Places a decorative image before the text. Use a public HTTPS URL. If loading fails, the title remains usable without the image. |

Use a text symbol such as `ⓘ` for a tintable icon. Color emoji such as `ℹ️` can keep their
platform colors. Choose colors that remain readable in both light and dark themes.

```json
{
  "title": "Beispiele",
  "children": [
    {
      "title": "ⓘ Einfache Infoseite",
      "titlePrefix": { "text": "ⓘ", "color": "#C00000" },
      "routeName": "Html",
      "params": {
        "title": "Einfache Infoseite",
        "query": "publicHtmlFile",
        "queryVariables": { "name": "infoDetail" }
      }
    },
    {
      "title": "Aktuelles",
      "titleColor": "#C00000",
      "routeName": "NestedInfo",
      "params": { "name": "newsMenu", "title": "Aktuelles" }
    },
    {
      "title": "Weiterführende Infos",
      "titleImage": "https://example.org/icons/info.png",
      "routeName": "NestedInfo",
      "params": { "name": "moreInfo", "title": "Weiterführende Infos" }
    }
  ]
}
```
