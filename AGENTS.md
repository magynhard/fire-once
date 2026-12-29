# Repository Instructions

## Setup And Checks

- This repository uses Yarn v1 (`yarn.lock`). Install dependencies with `yarn install`.
- Run all tests once with `yarn test` (Vitest, configured via `vitest.config.mjs` matching `spec/**/*-spec.{js,cjs,mjs}`).
- Run tests in watch mode with `yarn test:watch`.
- Validate the optional TypeScript definitions with `yarn typecheck`.

## Architecture And Conventions

- `src/fire-once/fire-once.js` is the main zero-dependency CommonJS implementation (`fire`, `once`, `wrap`, `cancel`, `cancelAll`, `flush`, `isPending`, `isActive`, `getRemainingMs`, `getActiveIdentifiers`, `getVersion`); `src/fire-once/fire-once.d.ts` provides optional TypeScript types.
- Preserve exact `//<!-- MODULE -->//` ... `//<!-- /MODULE -->//` markers so `scripts/build.js` strips Node module code and attaches `globalThis.FireOnce` (falling back to `window.FireOnce`) for browser bundles.
- Internal state lives in `FireOnce._functions` (`Map`) to avoid `Object.prototype` collisions and auto-clean idle entries (calling `.unref()` on cooldown cleanup timers only).
- Brand logo assets live in `doc/_assets/` (`logo.svg`, `logo.png`) and are referenced from `README.md`.

## Generated Files

- `yarn build` builds `dist/fire-once.js` and `dist/fire-once.min.js` programmatically via Terser without changing the version.
- `yarn build:release` runs `node scripts/build.js --bump` to increment the patch version in `package.json` and `FireOnce._version`, then rebuilds `dist/`.
- `yarn doc` regenerates `doc/fire-once.jsdoc.md`.
