# Header appearance

Configure `globalSettings.settings.accessibility.header` independently of the content palette.

```json
{
  "settings": {
    "accessibility": {
      "header": {
        "light": { "gradientColors": "brand" },
        "dark": { "gradientColors": "brand" }
      }
    }
  }
}
```

Merge this fragment into the existing global settings. The `brand` preset uses the active
primary and secondary palette colors and adjusts their contrast. A theme can also use
`backgroundColor: "primary"` for a solid color or
`gradientColors: ["#107821", "#09483C"]` for custom stops.
Colors can reference palette tokens or use hex and RGB values. An invalid gradient falls
back to the configured solid color or the theme surface.

Existing screen-specific backgrounds and explicit tint and status bar styles keep their
precedence. The shared header continues to apply the app's grayscale setting.

The app also accepts `settings.header` when `settings.accessibility.header` is absent.
When neither is present, `src/config/header.ts` supplies bundled defaults. An empty remote
header object disables the bundled defaults.
