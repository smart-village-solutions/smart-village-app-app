import { createHash } from 'node:crypto';

import { zipSync } from 'fflate';

import { analyze, evaluate } from '../../scripts/check-android-r8';

const stats = {
  noObfuscationPercentage: 24.42,
  noOptimizationPercentage: 25.1,
  noShrinkingPercentage: 24.31
};

const first = Buffer.from('first dex');
const second = Buffer.from('second dex');
const bundle = (files = {}, metadata = {}) =>
  zipSync({
    'base/dex/classes.dex': first,
    'base/dex/classes2.dex': second,
    'base/assets/index.android.bundle': Buffer.from('JavaScript is not DEX'),
    'BUNDLE-METADATA/com.android.tools/r8.json': Buffer.from(
      JSON.stringify({
        stats,
        options: {
          isOptimizationsEnabled: true,
          isShrinkingEnabled: true,
          isObfuscationEnabled: true
        },
        version: '9.2.14',
        dexFiles: [second, first].map((data) => ({
          checksum: createHash('sha256').update(data).digest('hex')
        })),
        ...metadata
      })
    ),
    ...files
  });

describe('Android release R8 checks', () => {
  it('matches the SDK 58 CLI scores and counts only the uncompressed DEX entries', () => {
    expect(analyze(bundle())).toMatchObject({
      dexBytes: first.length + second.length,
      dexFiles: 2,
      r8Version: '9.2.14',
      scores: { optimization: 74.9, shrinking: 75.69, obfuscation: 75.58 },
      status: 'pass'
    });
  });

  it('rejects missing metadata and modified or extra DEX files', () => {
    expect(() => analyze(zipSync({ 'base/dex/classes.dex': first }))).toThrow('Missing r8.json');
    expect(() => analyze(bundle({ 'base/dex/classes.dex': second }))).toThrow('do not match');
    expect(() => analyze(bundle({ 'feature/dex/classes.dex': second }))).toThrow('do not match');
  });

  it('rejects disabled R8 options even with high scores', () => {
    const options = {
      isOptimizationsEnabled: true,
      isShrinkingEnabled: true,
      isObfuscationEnabled: false
    };
    expect(() => analyze(bundle({}, { options }))).toThrow('isObfuscationEnabled');
  });

  it.each(Object.keys(stats))('checks %s independently before rounding', (key) => {
    const check = (value, bytes = 10000000) => evaluate({ ...stats, [key]: value }, bytes).status;
    expect(check(60)).toBe('pass');
    expect(check(60.01)).toBe('warn');
    expect(check(75)).toBe('warn');
    expect(check(75.001)).toBe('block');
    expect(check(99, 9999999)).toBe('warn');
    expect(() => check(undefined)).toThrow('Invalid');
    expect(() => check(-1)).toThrow('Invalid');
    expect(() => check(101)).toThrow('Invalid');
  });
});
