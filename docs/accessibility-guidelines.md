# Accessibility Guidelines

## Scope

This document defines the accessibility baseline for React Native features in this project.
It covers implementation rules, test expectations, and release checks.

## Runtime Configuration Contract

App-level accessibility behavior is configured from:

- `globalSettings.settings.accessibility.enabledFeatures`
- `globalSettings.settings.accessibility.defaults`
- `globalSettings.settings.accessibility.themePalettes`

User preferences are persisted separately in local storage:

- `accessibilityUserSettings`

This separation is required so server-side `globalSettings` refreshes do not overwrite user choices.

## PR Gating Model

Accessibility CI is PR-scoped for merge blocking:

1. Detect changed files/components in PR diff.
2. Run component-scoped checks for changed files.
3. Publish JSON/Markdown reports as artifacts and PR comment.
4. Fail PR only on scoped component findings.

Full-scan tests still run for visibility but do not block PRs by themselves.

## Implementation Rules

1. Every interactive control must have:
   - `accessibilityLabel`
   - `accessibilityRole`
   - `accessibilityState` when applicable (`disabled`, `selected`, `checked`, `expanded`)
2. Use shared primitives first:
   - `Button`
   - `Touchable`
   - `Checkbox`
   - `Radiobutton`
   - `Switch`
   - `Input`
   - `Modal`
3. Do not introduce new raw `TouchableOpacity` or `Pressable` controls without accessibility props.
4. Icon-only actions must expose a meaningful action label, not only the icon meaning.
5. Modal and overlay surfaces must set modal semantics and provide a labeled close action.
6. Loading states must be announced with `progressbar` or alert semantics.
7. Form controls must expose invalid and disabled states through `accessibilityState`.
8. Media and scanner surfaces must provide labels and usable fallback actions.
9. UI colors must come from the runtime theme palette. Use `useThemeStyles`, `useTheme`, `ThemeContext`, or styled-components `theme`; do not use the static light `colors` export in renderable UI.
10. Prefer semantic color tokens (`background`, `surface`, `surfaceElevated`, `text`, `textMuted`, `onPrimary`, `border`, `primary`, `error`) over visual names or hardcoded values.
11. Classify images by purpose:
    - informative images need a concise label conveying their essential information
    - functional images need a label describing their action or destination
    - purely decorative images must be hidden from assistive technologies
12. In HTML content, use a meaningful `alt` value for informative or functional images and
    `alt=""` for purely decorative images. Do not omit `alt` as a substitute for an empty value.

## Color, Motion, and Typography

Home widgets measure the widest word in each title using the rendered font and text scaling.
The grid reduces its column count when a title needs more room. At one column it uses list
mode when the title also fits beside the icon, otherwise the icon stays above the title.
Titles can wrap at spaces; they are not truncated or automatically reduced in size.
Check long bilingual titles (for example, `Umfragen / Ankiety`) on narrow screens and with
both system and in-app text scaling enabled.

1. Avoid relying only on color to communicate status.
2. Ensure sufficient contrast for text and critical UI states.
3. Respect reduced-motion behavior where animations are non-essential.
4. Validate large text behavior for clipping and overflow in fixed-height controls.
5. Verify every new surface in both light and dark modes and with the System setting after an OS appearance change.
6. Maintain at least `4.5:1` contrast for normal text. Global palette overrides enforce this for critical semantic pairs, but component-specific color combinations must still be reviewed.

### Theme Integration Expectations

Navigation headers resolve their appearance in `NavigationHeader`. By default, the background
remains `surface`; apps can supply a brand background through `getScreenOptions`'s
`headerBackgroundColor`, `headerGradientColors`, or React Navigation's `headerStyle.backgroundColor`.
Municipality defaults come from `globalSettings.settings.accessibility.header.light` and `.dark`.
See the municipality header example in `accessibility-settings.md`. The shared
foreground uses `text` on normal surfaces and `onPrimary` on the primary brand color, with a
contrast fallback for custom colors. An explicit `headerTintColor` overrides all header content
together. Do not give the title an independent color through `headerTitleStyle.color`.

Header actions must use `useHeaderForeground`; screen-installed custom icons can use
`HeaderIcon` to read that color when rendered inside the header. The provider wraps the actual
navigation header, including actions installed with `setOptions`. It does not modify the
theme palette of dialogs or screen content. Reused labeled share/bookmark actions keep their
primary color when rendered outside a header. System status icons use the actual header
background for contrast unless `headerStatusBarStyle` is explicitly configured (for example, for images).

1. Create styles from the current palette during render with `useThemeStyles(createStyles)`.
2. Use `useTheme()` for non-style props such as icon, loader, calendar, map-layer, status-bar, and WebView colors.
3. Use `props.theme` in styled-components and `ThemeContext` in class components.
4. Regenerate memoized styles, HTML CSS, map styles, and navigation theme objects whenever the palette changes.
5. Use `onPrimary` for text and icons placed on `primary`; do not assume white is correct in dark or tenant palettes.
6. Preserve non-color status cues, accessible labels, focus states, and disabled states in every theme.
7. Never branch only on a raw color value. Use `mode` or `isDark` from `useTheme()` when behavior genuinely differs by theme.

### Reduced Motion Expectations

When app-level `reduceMotionEnabled` is active (or OS reduced motion is active):

1. Stack navigation transitions should be disabled.
2. Non-essential carousel autoplay should be disabled.
3. Motion-heavy modal transitions should use `animationType="none"` where practical.
4. UX flow must remain functionally identical; only animation intensity should change.

## Test Requirements

1. Add or update component tests when accessibility props are changed.
2. Keep accessibility-focused tests in `__tests__/components/AccessibilityPrimitives.test.js` and extend as needed.
3. Run `npm run test:accessibility` locally before opening a PR.
4. CI must run accessibility tests on pull requests.

## Manual Verification Matrix

Run smoke checks on:

1. iOS + VoiceOver
2. Android + TalkBack
3. iOS Larger Text
4. Android font-size scaling
5. Reduced Motion enabled
6. High contrast / reduced transparency scenarios
7. Settings screen and header accessibility modal state sync
8. Onboarding terms gating (`continue/skip`) behavior
9. Light, Dark, and System modes on iOS and Android
10. Runtime System-mode response after changing OS appearance
11. Tenant palette overrides, including contrast fallback behavior
12. Navigation, header, drawer, tab bar, modal, HTML, map, calendar, loader, and error-state coverage in each theme

## PR Review Checklist

Before merge, confirm:

1. New/changed controls include label + role and state where needed.
2. Modal or overlay changes keep focus and close actions accessible.
3. Form changes expose error and disabled semantics.
4. `npm run test:accessibility` passes.
5. Any known accessibility tradeoff is documented in the PR description.
6. If motion behavior changed, reduced-motion mode has been manually verified.
7. New or changed UI uses runtime semantic theme tokens and has been checked in Light, Dark, and System modes.
8. Any new `globalSettings` palette values meet contrast requirements and include both light and dark variants where branding differs.
