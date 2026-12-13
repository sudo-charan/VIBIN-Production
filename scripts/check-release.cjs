'use strict';

const fs = require('node:fs');
const app = require('../app.json').expo;
const eas = require('../eas.json');

function checkRelease(env, readFile = fs.readFileSync) {
  const problems = [];
  const ref = 'neuicyvxcsntpiazbjlr';
  if (app.android.package !== 'com.sudocharan.vibin' || app.android.allowBackup !== false)
    problems.push('Check the Android package name and backup setting.');
  if (app.extra.eas.projectId !== '0ca29e1f-9b87-4ba3-9705-01a4f8a7f313')
    problems.push('Unexpected Expo project.');
  const profile = eas.build.production;
  if (profile.environment !== 'production' || profile.android?.buildType !== 'app-bundle' || profile.distribution === 'internal')
    problems.push('Use the production environment and Android App Bundle for store builds.');
  if (env.EXPO_PUBLIC_VIBIN_BACKEND_ENV !== 'production' || env.EXPO_PUBLIC_VIBIN_APPROVED_PROJECT_REF !== ref)
    problems.push('Check the production backend environment and project reference.');
  const url = env.EXPO_PUBLIC_SUPABASE_URL;
  if (url !== 'https://' + ref + '.supabase.co' && url !== 'https://' + ref + '.supabase.co/')
    problems.push('Check EXPO_PUBLIC_SUPABASE_URL.');
  if (!/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || ''))
    problems.push('Provide a Supabase publishable client key.');
  if (env.GOOGLE_SERVICES_JSON) {
    try {
      const file = JSON.parse(readFile(env.GOOGLE_SERVICES_JSON, 'utf8'));
      if (file.private_key || !file.project_info?.project_number ||
          !file.client?.some(c => c.client_info?.android_client_info?.package_name === app.android.package)) {
        problems.push('Use the Android Firebase client file for the VIBIN package.');
      }
    } catch {
      problems.push('Cannot read the Android Firebase client file.');
    }
  }
  return problems;
}

module.exports = { checkRelease };
if (require.main === module) {
  const env = process.env;
  if (process.argv.includes('--eas') &&
      (env.EAS_BUILD_PROFILE !== 'production' || env.EAS_BUILD_PLATFORM !== 'android')) process.exit(0);
  const problems = checkRelease(env);
  if (!env.GOOGLE_SERVICES_JSON) console.warn('Android push configuration is missing. Verify Firebase before release.');
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    process.exitCode = 1;
  } else console.log('Android production configuration checks passed. Live services and signing still require verification.');
}
