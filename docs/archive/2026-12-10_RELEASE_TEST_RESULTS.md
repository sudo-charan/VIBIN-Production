> **Historical snapshot (10 December 2026).** This document is retained for traceability, not as current VIBIN setup or verification instructions. See the root README and `docs/REPOSITORY_EXPO_SUPABASE_AUDIT_2026-12-13.md` for current status.

# VIBIN verification results

Review date: 2026-12-10 (Asia/Kolkata). Source: `VIBIN-clean-codebase.zip`.

## Verified in this environment

| Check | Result | Evidence |
| --- | --- | --- |
| TypeScript / TSX **syntax** | PASS | `npm run check:syntax`: 81 files, 0 parse diagnostics |
| Local import resolution | PASS | `npm run check:imports`: 206 local imports across 81 files, 0 unresolved |
| package-lock root metadata | PASS | lockfile dependencies and devDependencies match `package.json` |
| ZIP integrity | PASS | `zipfile.testzip()` after packaging |

Syntax validation **does not** check Typescript types, React API compatibility, or running application behavior.

## Not verified / blocked

| Check | Result | Reason / observed error |
| --- | --- | --- |
| `npm ci` (online) | BLOCKED | npm `EAI_AGAIN`: DNS resolution of `registry.npmjs.org` failed while requesting `test-renderer` |
| `npm ci --offline` | BLOCKED | npm `ENOTCACHED`: `test-renderer` unavailable in the local cache |
| `npm run typecheck` | BLOCKED | `TS2688` Jest types not found; `TS6053` Expo base tsconfig not found (dependencies not installed) |
| `npm run lint` | BLOCKED | `expo: not found` |
| `npm test -- --ci` | BLOCKED | `jest: not found` |
| Android release build | NOT RUN | Expo toolchain/dependencies absent; Android SDK/Gradle toolchain not found |
| iOS release build | NOT RUN | macOS/Xcode unavailable in this Linux environment; EAS remote builds require configured access and installable dependencies |

`npm ci` also showed peer-dependency warnings involving `test-renderer` and `react-native-gesture-handler`. These warnings are not a verified runtime failure; the npm registry access error prevented resolution. Do not change the dependency graph without a working registry and validation.

## Codebase changes in this archive

- Added `scripts/check-imports.cjs`: verifies project-local imports and aliased `@/` imports without bundling.
- Added `check:imports` npm script.
- Updated GitHub Actions CI to run syntax and import checks before TypeScript / ESLint / Jest.
- Preserved the other source files and backend migrations from the cleaned ZIP.

## How to complete verification on a network-connected workstation

From the root `vibin_src/` folder:

```bash
node --version  # Node 22 recommended for this project
npm ci
npm run check:syntax
npm run check:imports
npm run typecheck
npm run lint
npm test -- --ci
npx expo-doctor
npx expo export --platform web
```

For native builds, use an authorized Expo/EAS project with Android signing credentials and the relevant Apple Developer signing configuration:

```bash
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform ios --profile preview
```

Android emulator/device testing and an iOS simulator/device validation must still be performed, including authentication, messaging, Realtime, offline recovery, photo uploads, and account safety flows. Do not deploy production builds based solely on these static checks.
