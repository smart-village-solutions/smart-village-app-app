const { DEFAULT_SOURCE_SKIPS, SourceSkips } = require('expo/fingerprint');

module.exports = {
  // The release script increments extra.otaVersion for every JavaScript update.
  // Keep the existing version boundary even for releases with identical native code.
  sourceSkips:
    (DEFAULT_SOURCE_SKIPS & ~SourceSkips.ExpoConfigVersions) | SourceSkips.ExpoConfigExtraSection
};
