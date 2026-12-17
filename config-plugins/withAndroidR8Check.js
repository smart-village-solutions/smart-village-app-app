/* eslint-disable @typescript-eslint/no-var-requires */
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');
const { withAppBuildGradle } = require('expo/config-plugins');
/* eslint-enable @typescript-eslint/no-var-requires */

// The BUNDLE provider makes Gradle run the check after signing and before
// bundleRelease succeeds. APK and debug builds do not depend on the check.
const check = `androidComponents.onVariants(androidComponents.selector().withBuildType("release")) { variant ->
    def suffix = variant.name.capitalize()
    def bundle = variant.artifacts.get(com.android.build.api.artifact.SingleArtifact.BUNDLE.INSTANCE)
    def script = rootProject.file("../scripts/check-android-r8.js")
    def report = layout.buildDirectory.file("reports/r8/" + variant.name + ".json")
    def appId = variant.applicationId
    def code = variant.outputs.first().versionCode

    def checkR8 = tasks.register("check" + suffix + "R8", Exec) {
        inputs.file(bundle)
        inputs.file(script)
        outputs.file(report)
        outputs.upToDateWhen { false }
        doFirst {
            commandLine "node", script, bundle.get().asFile, report.get().asFile, appId.get(), code.get()
        }
    }
    tasks.matching { it.name == "bundle" + suffix }.configureEach {
        dependsOn(checkR8)
    }
}`;

function withAndroidR8Check(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('The R8 bundle check requires a Groovy app/build.gradle');
    }
    mod.modResults.contents = mergeContents({
      src: mod.modResults.contents,
      newSrc: check,
      tag: 'android-r8-check',
      anchor: /^dependencies\s*\{/,
      offset: 0,
      comment: '//'
    }).contents;
    return mod;
  });
}

module.exports = withAndroidR8Check;
