/// <reference types="node" />
import { spawnSync } from 'node:child_process';
import { validClientConfiguration, getSupabaseProjectRef } from '@/lib/supabaseEnvironment';

const ref = 'neuicyvxcsntpiazbjlr';
const url = 'https://' + ref + '.supabase.co';
const key = 'sb_publishable_' + 'a'.repeat(28);
const target = { url, environment: 'production', approvedProjectRef: ref };
const environment = {
  EXPO_PUBLIC_SUPABASE_URL: url,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  EXPO_PUBLIC_VIBIN_BACKEND_ENV: 'production',
  EXPO_PUBLIC_VIBIN_APPROVED_PROJECT_REF: ref,
  EAS_BUILD_PROFILE: 'production',
  EAS_BUILD_PLATFORM: 'android',
};

function run(overrides: Record<string, string>) {
  return spawnSync(process.execPath, ['scripts/check-release.cjs', '--eas'], {
    encoding: 'utf8', env: { NODE_ENV: 'test', ...environment, ...overrides },
  });
}

test('the production hook accepts the expected configuration and warns about missing Firebase', () => {
  const result = run({});
  expect(result.status).toBe(0);
  expect(result.stderr).toContain('Firebase');
  expect(validClientConfiguration(target, key)).toBe(true);
});

test('production rejects missing and mismatched settings without printing supplied values', () => {
  const bad = 'private-example-value';
  const result = run({ EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: bad, EXPO_PUBLIC_VIBIN_BACKEND_ENV: 'development' });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('publishable');
  expect(result.stderr).toContain('backend');
  expect(result.stderr + result.stdout).not.toContain(bad);
  expect(validClientConfiguration(target, bad)).toBe(false);
  expect(validClientConfiguration(target, key.replace('publishable', 'secret'))).toBe(false);
  expect(validClientConfiguration({ ...target, approvedProjectRef: 'different' }, key)).toBe(false);
});

test('production rejects the wrong Firebase file without logging its path', () => {
  const result = run({ GOOGLE_SERVICES_JSON: 'package.json' });
  expect(result.status).toBe(1);
  expect(result.stderr).not.toContain('package.json');
});

test('the production hook leaves preview builds alone', () => {
  expect(run({ EAS_BUILD_PROFILE: 'preview', EXPO_PUBLIC_SUPABASE_URL: '' }).status).toBe(0);
});

test.each([':443', '/a/..', '?', '#', '/.'])('rejects noncanonical origin suffix %s', suffix => {
  expect(getSupabaseProjectRef(url + suffix)).toBeNull();
  expect(run({ EXPO_PUBLIC_SUPABASE_URL: url + suffix }).status).toBe(1);
});
