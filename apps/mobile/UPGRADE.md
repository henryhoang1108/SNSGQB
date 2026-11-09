# Expo upgrade log

Branch: `upgrade-expo-sdk`, starting at `a75c307` (SDK 51).

## Baseline

Node 24.22.1, npm 11.19.1; dependencies installed with npm install.

- check:spec: PASS, 0 errors, 5 known upstream duplicate-enum warnings.
- check:generated: PASS.
- typecheck: PASS, all four workspaces.
- npm test: PASS, 3 spec/codegen tests; no mobile feature tests existed.
- No physical-device login/feed verification: no supplied account or connected phone.

## Approach

Upgrade one SDK at a time (52 through 58), align packages with expo install,
then run typecheck and Expo Doctor. Keep Firebase packages but disable their
config unless ENABLE_FIREBASE=true; never load Firebase inside Expo Go.
Modernize Metro, Babel and library calls only as required by the SDK changes.

Official references:
- https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/
- https://docs.expo.dev/guides/monorepos/
- https://docs.expo.dev/guides/using-firebase/

## SDK 52

- Expo 52.0.49, React Native 0.76.9, React 18.3.1.
- Expo Doctor: 18/18 after repairing an incomplete dependency installation.
- All workspace typechecks and 3 spec tests passed; 2 new Firebase gate tests passed.
- Metro now uses Expo's automatic workspace configuration; expo-video plugin added.

## Workspace isolation

SDK 53 moves mobile to React 19 while web-admin stays on React 18. Hoisted
dependencies were resolving the wrong React runtime and typings. Root .npmrc
uses install-strategy=shallow so each workspace retains its own dependency tree.
No web-admin source or configuration is changed. Use npm ci from the repo root;
do not override the install strategy or run npm dedupe across the workspaces.

Local npm cache belongs in ignored tmp/npm-cache, not in the workspace root.

## SDK 53

- Expo 53.0.27, React Native 0.79.6, React 19.0.0.
- Doctor 18/18; all 4 workspace typechecks and all 5 tests passed.
- Web build passed with elevated execution (sandbox blocked esbuild filesystem reads).

## SDK 54

- Doctor 18/18; mobile typecheck passed.
- FlashList v2 no longer takes estimatedItemSize.
- Reanimated v4 needs react-native-worklets; babel-preset-expo supplies its plugin.

## SDK 55

- Doctor 20/20; mobile typecheck passed.
- React 19.2, RN 0.83; removed obsolete newArchEnabled config (New Architecture is required).

## SDK 56

- Mobile typecheck passed; removed deprecated TypeScript baseUrl, made paths relative.
- Doctor 21/22: known Hermes V1 memory regression in SDK 56; Doctor advises SDK 57.
  This is an intermediate checkpoint, not the target release.

## SDK 57

- Doctor 21/21; mobile typecheck passed.
- RN 0.86.3 includes the Hermes regression fix.

## SDK 58 — final

- Expo 58.0.23, React Native 0.88.1, React 19.3.0.
- Doctor 20/20; expo install --check: dependencies up to date.
- All four workspace typechecks, 3 spec/codegen tests and 2 Firebase gate tests pass.
- check:spec: 0 errors, same 5 known warnings; check:generated passes.
- Android export: 1387 modules; iOS export: 1374 modules. Both JS/Hermes bundles pass.
- Web build passes; no source/config changes inside web-admin, backend or infra.
- Router 58 needs expo-symbols/expo-font; Jest 30 needs @react-native/jest-preset.
- Default start is expo start --go. Native Firebase remains installed, disabled
  by default and blocked in Expo Go. FID/push are unavailable in Expo Go.
- CI Node changed from 20 to 24 with explicit user approval. Remote CI not run yet.
- Physical-device login, feed and session restore remain unverified without an
  account and connected phones. No claim of native Firebase build compatibility.
- Clean npm ci from the final lockfile passed; Doctor 20/20 and dependency check
  passed again after the clean install. Both Firebase platform config flags are false by default.
