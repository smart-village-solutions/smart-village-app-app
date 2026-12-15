import withAndroidR8Check from '../../config-plugins/withAndroidR8Check';

const applyPlugin = async (contents, language = 'groovy') => {
  const config = withAndroidR8Check({ name: 'Test', slug: 'test' });
  const result = await config.mods.android.appBuildGradle({
    ...config,
    modResults: { contents, language },
    modRequest: { nextMod: (mod) => mod }
  });
  return result.modResults.contents;
};

describe('Android release bundle plugin', () => {
  it('keeps tenant settings and registers one check across prebuilds', async () => {
    const source = 'android { namespace "de.example.test" }\ndependencies {\n}\n';
    const result = await applyPlugin(source);
    expect(result).toContain('namespace "de.example.test"');
    expect(result).toContain('withBuildType("release")');
    expect(result).toContain('dependsOn(checkR8)');
    expect(await applyPlugin(result)).toBe(result);
  });

  it('fails on unsupported templates instead of silently dropping the check', async () => {
    await expect(applyPlugin('', 'kotlin')).rejects.toThrow('Groovy');
    await expect(applyPlugin('android {}')).rejects.toThrow();
  });
});
