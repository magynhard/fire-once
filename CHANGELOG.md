# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-29

### Added

- Full execution modes for `options.type`: `'both'` (default), `'start'`, `'end'`, and `'debounce'`, plus `FireOnce.TYPES`.
- `options.max_wait` support for `'debounce'` mode to guarantee periodic execution during continuous event streams.
- `options.on_error` callback handler to catch synchronous throws (immediate or delayed) and rejected Promises across `fire()`, `flush()`, and `once()`.
- `FireOnce.once(identifier, func, options)` one-shot guard (reset via `cancel()` / `cancelAll()`).
- `FireOnce.wrap(func, options)` and `FireOnce.wrap(identifier, func, options)` function wrappers forwarding `this` and arguments, with attached `.identifier`, `.cancel()`, `.flush()`, `.isPending()`, `.isActive()`, and `.getRemainingMs()` helpers.
- Control and inspection methods: `FireOnce.cancel(id)`, `FireOnce.cancelAll()`, `FireOnce.flush(id)`, `FireOnce.isPending(id)`, `FireOnce.isActive(id)`, `FireOnce.getRemainingMs(id)`, `FireOnce.getActiveIdentifiers()`, and `FireOnce.getVersion()`.
- Browser global export `globalThis.FireOnce` (`window.FireOnce`) when loaded outside CommonJS.
- `Symbol` identifier support and automatic state cleanup with `.unref()` on idle cooldown timers in Node.js.
- Optional TypeScript definitions in `src/fire-once/fire-once.d.ts` validated via `yarn typecheck`.
- Complete JSDoc documentation with illustrative `@example` blocks in `src/fire-once/fire-once.js` and regenerated `doc/fire-once.jsdoc.md`.
- Project logo (`doc/_assets/logo.svg` and `doc/_assets/logo.png`) embedded in `README.md`.
- Vitest test suite (`spec/fire-once-spec.js` with fake timers, isolated `vm` browser bundle checks in `spec/dist-bundle-spec.js`, CJS/ESM import tests, and TypeScript declaration tests).

### Changed

- Migrated testing from Jasmine / broken `jasmine-browser-runner` to Vitest (`yarn test`, `yarn test:watch`).
- Migrated `scripts/build.js` to programmatic Terser (`yarn build` without bumping version; `yarn build:release` with `--bump`), removing missing `chalk` and unused `lucky-case` dependencies.
- Included `dist/fire-once.min.js` and `CHANGELOG.md` in `package.json` `files`.
- Rewrote `README.md` to document all modes, helpers, options, browser global, and TypeScript support; removed obsolete `fire_after: true` example and typos.

### Fixed

- Fixed `FireOnce.fire()` always returning `undefined` instead of `boolean`.
- Fixed timer-jitter race condition and double-incremented `stack_count` dropping trailing calls.
- Fixed state corruption when callbacks throw exceptions or call `FireOnce.fire()` / `FireOnce.cancel()` re-entrantly.
- Fixed `Object.prototype` key collisions and unbounded memory growth by switching `_functions` to a `Map` with automatic post-period cleanup.
- Fixed mutation of caller's `options` object and added strict `TypeError` / `RangeError` input validation.
- Fixed `scripts/build.js` referencing missing `FireOnce._version` and exiting before async Terser completion.

## [0.0.6] - 2024-06-20

### Changed

- Removed duplicate build comment and ran matching tests on Node.js and browser.

## [0.0.1] - 2024-06-18

### Added

- Initial release.

[0.1.0]: https://github.com/magynhard/fire-once/compare/0.0.6...0.1.0
