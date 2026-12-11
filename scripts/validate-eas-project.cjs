'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const config = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const eas = JSON.parse(fs.readFileSync('eas.json', 'utf8'));
const id = config.expo?.extra?.eas?.projectId;
assert.match(id || '', /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  'No valid expo.extra.eas.projectId. Link VIBIN to its Expo project with eas init.');
assert.equal(eas.build?.preview?.android?.buildType, 'apk', 'preview must generate an APK');
console.log('EAS project linked and APK preview build profile configured.');
