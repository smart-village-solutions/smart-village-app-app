# Cache Configuration

## Overview

The app cache lifetime can be configured through `globalSettings.settings.cache`. The configuration is loaded from the main server via the existing `globalSettings` public JSON flow and is also persisted locally with the rest of the global settings.

If no cache configuration is provided, the app defaults to keeping cache until the end of the current day.

## Configuration Format

Add a `cache` object inside `globalSettings.settings`:

```json
{
  "settings": {
    "cache": {
      "general": "endDay",
      "sue": 14,
      "home": "endOfDay",
      "apollo": 6
    }
  }
}
```

Each cache value can be either:

- A number: interpreted as hours. For example, `14` means 14 hours.
- A string: interpreted as a Moment-style `endOf(...)` value. For example, `"endDay"`, `"endOfDay"`, and `"endOf('day')"` all mean the end of the current day.

Use `0` to expire a cache scope immediately.

## Supported Scopes

| Scope     | Affects                                                                 | Fallback |
| --------- | ----------------------------------------------------------------------- | -------- |
| `general` | Default React Query cache for app data and fallback for missing scopes. | End of current day |
| `apollo`  | Persisted Apollo GraphQL cache restored from AsyncStorage.              | `general` |
| `home`    | Home screen data sections rendered through `HomeSection`.               | `general` |
| `sue`     | SUE request list data loaded through `SueListScreen`.                   | `general` |

## Supported String Values

The parser accepts compact aliases and Moment-style strings for `endOf(...)` units.

Common examples:

| Value            | Meaning |
| ---------------- | ------- |
| `"endDay"`       | End of the current day |
| `"endOfDay"`     | End of the current day |
| `"endOf('day')"` | End of the current day |
| `"endWeek"`      | End of the current week |
| `"endOfWeek"`    | End of the current week |
| `"endMonth"`     | End of the current month |
| `"endYear"`      | End of the current year |

Supported units are `hour`, `day`, `week`, `isoWeek`, `month`, `quarter`, and `year`.

## Fallback Rules

The app resolves cache configuration in this order:

1. Use the requested scope value, for example `settings.cache.sue`.
2. If the requested scope is missing or invalid, use `settings.cache.general`.
3. If `general` is missing or invalid, use the built-in default: end of the current day.

Example:

```json
{
  "settings": {
    "cache": {
      "general": "endDay",
      "sue": 14
    }
  }
}
```

In this example:

- SUE list cache expires after 14 hours.
- Home cache uses `general`, so it expires at the end of the current day.
- Apollo cache uses `general`, so it expires at the end of the current day.
- Any other React Query cache uses `general`, so it expires at the end of the current day.

## Examples

### One Rule for the Whole App

```json
{
  "settings": {
    "cache": {
      "general": 24
    }
  }
}
```

All cache scopes use 24 hours unless a scope-specific value is added.

### Refresh Everything at the End of the Day

```json
{
  "settings": {
    "cache": {
      "general": "endDay"
    }
  }
}
```

This is equivalent to the built-in default, but makes the behavior explicit in server configuration.

### Custom SUE Cache

```json
{
  "settings": {
    "cache": {
      "general": "endDay",
      "sue": 14
    }
  }
}
```

SUE request list data expires after 14 hours. Other cache scopes expire at the end of the day.

### Separate Apollo and Home Cache

```json
{
  "settings": {
    "cache": {
      "general": "endDay",
      "apollo": 6,
      "home": "endOfHour"
    }
  }
}
```

Apollo persisted GraphQL cache expires after 6 hours. Home screen data sections expire at the end of the current hour. Missing scopes still use `general`.

## Implementation Notes

- Scope definitions live in `src/helpers/cacheHelper.js` as `CACHE_SCOPES`.
- Apollo cache expiration metadata is stored next to the persisted cache under `apollo-cache-persist:expires-at`.
- React Query uses the resolved `general` value as the default `cacheTime`.
- Scope-specific React Query cache values are applied where the cache is created, for example `sue` in `SueListScreen` and `home` in `HomeSection`.
- Invalid values are ignored and fall back to `general` or the built-in end-of-day default.

## Validation Checklist

- Confirm that `globalSettings` contains `settings.cache`.
- Use numbers for hour-based cache durations.
- Use supported `endOf` strings for calendar-bound expiration.
- Add a scope-specific value only when that app area needs different behavior from `general`.
- Test with no cache settings to verify the built-in end-of-day fallback.

## Optional runtime refresh of globalSettings

Add the following fields to the existing `settings` object in the versioned `globalSettings` public JSON file. The first activation happens on a successful startup fetch. Without an active option, startup and reconnect follow the existing flow and the app schedules no additional requests.

```json
{
  "settings": {
    "remoteConfiguration": {
      "refreshOnAppForeground": true,
      "refreshOnHomeRefresh": true,
      "refreshIntervalMinutes": 30
    }
  }
}
```

- `refreshOnAppForeground` refreshes on a transition back to the active state.
- `refreshOnHomeRefresh` refreshes when the user pulls down on Home. Mounting or focusing Home does not trigger this request.
- `refreshIntervalMinutes` accepts an integer from 1 through 1440. Omit it to disable periodic requests. The timer restarts when the app becomes active.
- Each option works independently. When connectivity returns, the app checks the access token and renews it if needed before requesting settings. If authentication fails, the next refresh retries it. Simultaneous triggers share one request. Send `"remoteConfiguration": {}` to disable all three options during a session.

The runtime refresh requests only `globalSettings` for the installed version and bypasses the Apollo cache. The app validates and repairs the response before writing it. A failed request, an entirely unusable response or a failed runtime write leaves the current settings in use.

A runtime update replaces supplied values for `homeScreenConfig`, `sections`, `widgets`, `appDesignSystem`, `filter`, `hdvt`, `showImageRights` and `whistleblow`. Each supplied key inside `settings` replaces that module's configuration. Omitted keys keep their current values. For example, send `"homeScreenConfig": []` to restore the built-in layout. The next online startup loads `navigation`, `imageAspectRatio` and `settings.locationService` through the existing initialization flow. The user's local `waste` selections are preserved.

### Validation of remote configuration

The existing refresh policy enables validation without another switch. Municipalities without a policy retain the legacy startup merge and static content behavior. The validation rules do not schedule additional requests.

- [Global settings](../src/jsonValidation/globalSettings.ts) checks the document, navigation, image ratios, emergency warnings, reporting, local waste fields and module groups. [Module rules](../src/jsonValidation/remote/settings.ts) cover the fields inside `settings`. [Home rules](../src/jsonValidation/remote/home.ts) cover sections, widget properties, query variables and visibility.
- [Field recovery](../src/jsonValidation/remote/recovery.ts) runs at startup and during runtime refresh. Each invalid override falls back to the last valid value at that path. When no valid value exists, the app omits the override so the consumer can use its normal default. For example, if `settings.news.showShare` contains the string `"false"`, the app still applies a valid `settings.news.listDateFormat` and `widgets`. Send the boolean `false` to disable sharing.
- Missing keys keep their existing merge semantics. Explicit valid resets such as `homeScreenConfig: null`, empty arrays, zero and false still work where supported. The runtime writer resolves fallbacks after earlier writes finish. Startup keeps its existing shallow merge.
- Related values such as profile credentials, coordinate pairs and visibility rules fall back together. Lists use unique keys such as `id`, `widgetName` or `screen` to match old entries across reordering. Ambiguous entries cannot borrow values by position. Unusable items are skipped. If no items survive or dropping a tab would change tab indexes, the list falls back as a unit. Rebuilt containers must still pass all required-field and consistency checks.
- Service tiles accept finite numbers of at least 1 for `numberOfTiles.portrait` and `numberOfTiles.landscape`, including fractional values such as `2.7`. Each orientation is validated independently.
- [Public JSON rules](../src/jsonValidation/remote/publicJson.ts) run independently when the app loads a file such as `wasteTypes`, `tabNavigation` or `mapSettings`. The client checks network responses before caching and checks cached content before rendering. Field recovery can only reuse cached values from the same file name and app version. When no usable content remains, the consumer receives an error. A waste refresh writes the address and repaired type configuration together. If the entire type file is unusable, both cached results stay in place.
- Use `configKind` when a component accepts a custom JSON file name. For example, a municipality's `startseiteKacheln` file loaded by HomeService uses the same rules as `homeService`. HTML files and unknown JSON files keep their existing parsers.
- Custom extension keys remain allowed. Validation covers recognized values and structures. It does not verify endpoint availability, route registration, external assets or the behavior of arbitrary third-party options.

For new settings, extend `settingsFields` and add valid and invalid examples in [remoteSettings.test.ts](../__tests__/jsonValidation/remoteSettings.test.ts). For new public file formats, extend the rule registry and [publicJson.test.ts](../__tests__/jsonValidation/publicJson.test.ts).

### Development diagnostics

The [development panel](../src/components/ConfigurationDiagnostics.tsx) displays **DEV · 3 Fehler** near the lower left edge when three issues are visible. The count reflects the active screen and shared settings. Tap the badge to inspect the file, path segments, expected format, received type and fallback. The last segment highlights the affected field. The accessibility label contains the complete path. `[*]` represents a dynamic dictionary key.

- Startup and live `globalSettings` issues are app-wide. Content used by a navigation provider is visible while that provider is active.
- A screen using `useStaticContent` automatically registers its versioned file while focused. Blurring or leaving the screen hides those issues, including when the tab stays mounted. Reopening the same file restores its pending diagnostics. A successful corrected response replaces the previous report. The network check keeps its report even when Apollo caches a repaired result.
- For a custom file name supply `configKind` to choose a registered JSON rule. Use the actual file name to find the configuration. Unknown JSON files get a container and parser check. HTML files get a content type check. Missing optional files, skipped requests and network failures do not generate configuration warnings.
- Resource filters are checked for the list query in use. The SUE map and report screens display preloaded SUE settings issues. The report screen also shows issues from `sueReportProgress`.
- **Nur geprüft** means the check only reports problems. Without a refresh policy the legacy data stays unchanged. The panel triggers no additional requests. Production builds skip diagnostics and retain the existing refresh policy behavior.

**Schließen** closes the panel. **Liste leeren** clears the visible reports without editing settings or the cache. The session holds at most 50 distinct source and path pairs in memory. Raw field values and parser error messages do not appear in the panel.
