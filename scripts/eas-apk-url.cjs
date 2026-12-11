'use strict';
const fs = require('node:fs');
const builds = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const build = Array.isArray(builds) ? builds[0] : builds;
if (!build || !['FINISHED', 'finished'].includes(build.status)) {
  console.error('EAS build did not finish successfully.'); process.exit(1);
}
const url = build.artifacts?.buildUrl || build.artifacts?.applicationArchiveUrl;
if (typeof url !== 'string' || !url.startsWith('https://')) {
  console.error('EAS build returned no HTTPS artifact URL.'); process.exit(1);
}
process.stdout.write(url + '\n');
