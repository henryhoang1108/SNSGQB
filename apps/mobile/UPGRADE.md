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
