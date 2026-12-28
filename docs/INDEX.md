# Smart Village App Documentation

Detailed documentation of the app's code will grow here.

## Codebase Overview

The Smart Village App is an open source React Native application built with Expo for Android and iOS. This repository contains application code, documentation, test cases and example configurations.

### General project information

- `README.md` introduces the app as an open source mobile application for villages, communities and counties.
- `publiccode.yml` lists features such as news, events, points of interest and push notifications.

### Directory layout

- `src/` – main source folder
  - `components/` – reusable UI components
  - `screens/` – individual app screens
  - `hooks/` – custom React hooks
  - `navigation/` – React Navigation setup
  - `queries/` – GraphQL queries
  - `config/` – colors, fonts, constants and secrets
  - various providers
- `docs/` – documentation such as getting started or AR guides
- `__tests__/` – unit and snapshot tests
- `__maestro__/` – Maestro flows for automated end-to-end tests
- Configuration files like `app.json`, `eas.json` and `package.json`

### Application entry point

`App.js` initializes Sentry and hides the splash screen before rendering `MainApp`. `src/index.js` configures the Apollo client and wraps the application with multiple context providers.

**Configure secrets** – copy `src/config/secrets.temp` to `src/config/secrets.js` and fill in the required credentials. Details are in [docs/AUTH.md](./AUTH.md).

### Optional home header logo

Leave `branding.homeHeaderLogo` unset in [branding.ts](../src/config/branding.ts) to keep the
existing home title or custom header renderer. To opt in, configure the instance's logo,
accessible label and sizes for both orientations. Only the Home route uses this setting.

```ts
homeHeaderLogo: {
  label: 'Town',
  source: require('../../assets/home-header-logo.png'),
  dark: { source: require('../../assets/home-header-logo-dark.png') },
  portrait: { width: 120, height: 32 },
  landscape: { width: 90, height: 24 }
}
```

For a transparent monochrome image, use `dark: { tintColor: '#FFFFFF' }` to reuse the original
artwork. A logo without a dark variant keeps its original colors on a light surface in dark mode.

### Essential knowledge for newcomers

- React Native and Expo
- Apollo/GraphQL
- Context providers for bookmarks, network, orientation and settings
- Configuration in `src/config` and the secrets setup
- Testing with Jest and Maestro

## Run the app

To start the app simply use one of the following commands.

- only packager and Expo dev tools: `npm start` or `yarn start`
- iOS: `npm run ios` or `yarn ios`
- Android: `npm run android` or `yarn android`

## Test the app

Jest is used for unit and snapshot tests (for example `__tests__/components/Button.test.js`). Maestro flows cover common user paths.

For executing tests run `npm run test` or `yarn test`.

For release template generation and Firebase requirements, see [release template configuration](./RELEASE_TEMPLATE.md).

## Lint the app

For executing linters run `npm run lint` or `yarn lint`.

## Auth

For detailed documentation see [the auth docs](./AUTH.md).

## Augmented Reality

For detailed documentation see [the ar docs](./AR.md).

## Generic Item events

For configuring Generic Items as additional calendar events, see [the Generic Item event docs](./GENERIC_ITEM_EVENTS.md).

## Participation Projects

For module setup and static content examples see [the Participation Project docs](./PARTICIPATION_PROJECT.md).

## Accessibility

For detailed documentation see [the accessibility settings docs](./accessibility-settings.md).

## Version module history

Overview of modules and major capabilities introduced or developed in every release, see [the version module history](./VERSION_MODULE_HISTORY.md).

## List styles

See [remote list styles](./LIST_STYLES.md) for the optional `listStyles` JSON,
supported fields, accessibility safeguards and rollback instructions. The
[listStyles.json template](./examples/listStyles.json) includes all six list
types and an optional rule for image-free POI cards.

## Disturber theming

See [Disturber theme configuration](./disturber-theming.md) for static-content dark overrides.

## Version Migrations

For the complete app, Main-Server and remote configuration checklist see the
[v4.3.0 to v5.0.0 migration guide](./MIGRATION_V4.3.0_TO_V5.0.0.md).
