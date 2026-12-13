'use strict';
// Fail CI without printing matched credentials. Only scan version-controlled text files.
const fs = require('node:fs');
const cp = require('node:child_process');

const tracked = cp.execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
const patterns = [
  { label: 'Supabase publishable key', pattern: /sb_publishable_[A-Za-z0-9_-]{16,}/ },
  { label: 'Supabase secret key', pattern: /sb_secret_[A-Za-z0-9_-]{16,}/ },
  { label: 'JWT-shaped token', pattern: /eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{12,}/ },
  { label: 'GitHub access token', pattern: /(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/ },
  { label: 'AWS access key ID', pattern: /AKIA[0-9A-Z]{16}/ },
  { label: 'OpenAI API key', pattern: /sk-(?:proj-)?[A-Za-z0-9_-]{32,}/ },
  { label: 'Stripe live secret key', pattern: /sk_live_[A-Za-z0-9]{16,}/ },
  { label: 'Resend API key', pattern: /re_[A-Za-z0-9_]{24,}/ },
  { label: 'Database URL with embedded password', pattern: /postgres(?:ql)?:\\/\\/[^:\\/\\s]+:[^@\\/\\s]{8,}@/ },
  { label: 'private key material', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/ },
];
let failures = 0;
for (const file of tracked) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
  // Don't read binary assets: these are not text credentials and may contain binary matches.
  if (/\.(?:png|jpe?g|gif|webp|ico|zip|apk|aab|pdf|woff2?)$/i.test(file)) continue;
  const content = fs.readFileSync(file, 'utf8');
  for (const { label, pattern } of patterns) {
    if (pattern.test(content)) {
      process.stderr.write('Forbidden credential-like value in ' + file + ' (' + label + '). Remove it from source.\n');
      failures += 1;
    }
  }
}
if (failures) process.exit(1);
process.stdout.write('Credential-pattern scan passed across ' + tracked.length + ' tracked paths.\n');
