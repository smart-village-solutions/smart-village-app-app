/* eslint-disable @typescript-eslint/no-var-requires */
const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { dirname } = require('node:path');

const { unzipSync } = require('fflate');
/* eslint-enable @typescript-eslint/no-var-requires */

const metadataPath = 'BUNDLE-METADATA/com.android.tools/r8.json';
const dexPath = /^[^/]+\/dex\/[^/]+\.dex$/;
const metrics = ['optimization', 'shrinking', 'obfuscation'];
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const compareChecksums = (a, b) => a.localeCompare(b);

// R8 stores the percentage of items excluded from each optimization.
function evaluate(stats, dexBytes) {
  const scores = {};
  for (const metric of metrics) {
    const key = 'no' + metric[0].toUpperCase() + metric.slice(1) + 'Percentage';
    const excluded = stats?.[key];
    if (!Number.isFinite(excluded) || excluded < 0 || excluded > 100) {
      throw new Error('Invalid or missing R8 statistic ' + key);
    }
    scores[metric] = 100 - excluded;
  }

  // Compare before rounding. Use a conservative decimal 10 MB boundary.
  const minimum = Math.min(...Object.values(scores));
  let status = minimum < 40 ? 'warn' : 'pass';
  if (dexBytes >= 10_000_000 && minimum < 25) status = 'block';
  return { scores, status };
}

function analyze(bundle) {
  const files = unzipSync(bundle, {
    filter: ({ name }) => name === metadataPath || dexPath.test(name)
  });
  if (!files[metadataPath]) throw new Error('Missing r8.json. Check release minification.');

  const metadata = JSON.parse(Buffer.from(files[metadataPath]).toString('utf8'));
  for (const option of ['isOptimizationsEnabled', 'isShrinkingEnabled', 'isObfuscationEnabled']) {
    if (metadata.options?.[option] !== true) throw new Error('Expected R8 option ' + option);
  }
  const dex = Object.keys(files).filter((path) => dexPath.test(path));
  const hashes = dex.map((name) => sha256(files[name])).sort(compareChecksums);
  const expected = metadata.dexFiles?.map((file) => file.checksum).sort(compareChecksums);
  if (
    !dex.length ||
    hashes.length !== expected?.length ||
    hashes.some((h, i) => h !== expected[i])
  ) {
    throw new Error('DEX files do not match r8.json. Check for missing or modified DEX files.');
  }

  const dexBytes = dex.reduce((size, name) => size + files[name].byteLength, 0);
  return {
    sha256: sha256(bundle),
    r8Version: metadata.version,
    dexBytes,
    dexFiles: dex.length,
    ...evaluate(metadata.stats, dexBytes)
  };
}

function main([bundlePath, reportPath, applicationId, versionCode]) {
  if (!bundlePath?.endsWith('.aab'))
    throw new Error('Usage: check-android-r8.js <app.aab> [report.json]');
  if (reportPath && !reportPath.endsWith('.json')) throw new Error('Report path must end in .json');
  const report = { applicationId, versionCode, commit: process.env.EAS_BUILD_GIT_COMMIT_HASH };
  let failure;
  try {
    Object.assign(report, analyze(readFileSync(bundlePath)));
  } catch (error) {
    failure = error.message;
    Object.assign(report, { status: 'review', error: failure });
  }

  if (reportPath) {
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  }

  if (failure) throw new Error(failure);
  const scores = metrics.map((metric) => metric + '=' + report.scores[metric].toFixed(2) + '%');
  process.stdout.write(
    `[R8] ${report.status} | ${report.dexBytes} DEX bytes | ${scores.join(' | ')}\n`
  );
  if (report.status === 'block')
    throw new Error('At least one DEX score is below the 25% minimum.');
  if (report.status === 'warn')
    console.warn('[R8] At least one score is below the internal 40% target.');
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error('[R8] ' + error.message);
    process.exitCode = 1;
  }
}

module.exports = { analyze, evaluate };
