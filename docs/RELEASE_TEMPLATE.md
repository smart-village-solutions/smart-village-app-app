# Release template configuration

The Main Server release service renders `app.json.erb.tmpl` with an ERB binding.
Existing callers keep `android.googleServicesFile` pointing to `./google-services.json`.

Firebase configuration is required for every Android release. When the release
service detects a missing file, it may set `@google_services_file_missing = true`;
generation then fails with an actionable error. A disabled tenant
`globalSettings.settings.pushNotifications` value does not permit omission:
existing waste-reminder users can still require a server push token, and remote
settings can enable push after installation. The template always retains
`android.googleServicesFile`, including for callers without the missing-file flag,
so the native build also validates the file's presence.

Provide the tenant's valid Firebase configuration before releasing. Do not use an
empty path or remove the field to bypass that requirement. No Main Server code is
changed by this template update. Supporting Firebase-free binaries would require
a separate native capability contract covering every token consumer and settings
version; this template does not produce those binaries.

Run the rendering regression tests with Ruby (standard-library Minitest):

```sh
ruby scripts/test-app-template.rb
```

Changes to config plugins and Android permissions require a compatible native
build. An OTA update cannot apply these native settings. Validate Android FCM
registration on the new native build for each push-enabled tenant.

## Android release bundle checks

Both Expo configs explicitly enable R8 for release builds. Run Expo prebuild
after updating a local Android project. The generated Gradle task
`:app:checkReleaseR8` checks the signed AAB every time `:app:bundleRelease` runs.
APK builds and iOS builds skip this check. EAS Android production builds collect
`android/app/build/reports/r8/release.json` via `buildArtifactPaths`.
For a local recheck, use the exact AAB intended for submission.

```sh
yarn check:android-r8 path/to/app.aab path/to/report.json
```

The report links the AAB SHA-256 to the uncompressed DEX size, R8 version,
optimization, shrinking and obfuscation percentages. Gradle also supplies the
application ID and version code. The checker compares DEX SHA-256 values across
all modules with the bundle's R8 metadata before using the scores.

- **Pass** when all three scores reach the internal 40% target.
- **Warn** below 40% on any score. Review recent dependency and keep-rule changes.
- **Block** below 25% on any score for at least 10,000,000 DEX bytes. This uses a
  conservative decimal boundary for the [Play thresholds](https://developer.android.com/google/play/vitals).
- **Review** stops the build if the measurement cannot be trusted. Check for
  missing metadata, disabled R8 options or modified DEX files. Cross-check
  [Google's metrics](https://developer.android.com/google/play/vitals/code-optimization)
  with `android analyze --analysis optimization --format json path/to/app.aab`,
  particularly after changing AGP or R8. A failed local check still leaves an
  AAB on disk. Only submit artifacts from successful builds.

For existing municipality branches, migrate the SDK, scripts, plugins, lockfile
and both templates together. Regenerate tenant settings and build a new native
binary. Check the report against the intended package and version code. Pilot
an internal release before wider rollout. Verify cold start, login, push and
waste reminders, maps, document sharing, deep links and branded assets. Check
that native crash traces can be retraced with the mapping from the same build.
Keep resource shrinking separate until dynamically referenced assets have been
tested across variants.
