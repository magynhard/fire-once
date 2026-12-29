<div align="center">
  <img src="doc/_assets/logo.png" alt="fire-once logo" width="160">
</div>

# fire-once

[![npm package](https://img.shields.io/npm/v/fire-once?color=default&style=plastic&logo=npm&logoColor=red)](https://www.npmjs.com/package/fire-once)
[![GitHub release (latest by date)](https://img.shields.io/github/v/release/magynhard/fire-once?color=default&label=browser&logo=javascript&style=plastic)](https://github.com/magynhard/fire-once/releases)
![downloads](https://img.shields.io/npm/dt/fire-once?color=blue&style=plastic)
[![License: MIT](https://img.shields.io/badge/License-MIT-gold.svg?style=plastic&logo=mit)](LICENSE)

> Zero-dependency JavaScript library for identifier-based throttling, debouncing, and one-shot execution in Node.js and browsers.

Ensures that frequently triggered callbacks only run according to the configured `period` and `type` — even when multiple independent event sources share one identifier.

# Contents

* [Examples](#examples)
* [Installation](#installation)
* [API & Options](#documentation)
* [TypeScript](#typescript)
* [Contributing](#contributing)

<a name="examples"></a>

## Examples

### Leading + trailing (`type: 'both'`, default)

If `fire` is called 50 times within one second (`period: 1000`), it fires immediately on the first call and once more with the latest callback at the end of the period:

```javascript
const helloWorld = (name, number) => {
    console.log(`Hello ${name}, you are number ${number}!`);
};

for (let i = 1; i <= 50; ++i) {
    FireOnce.fire('hello_world_unique_id', () => {
        helloWorld('Peter', i);
    }, { period: 1000, type: 'both' });
}

//    0ms => Hello Peter, you are number 1!
// 1000ms => Hello Peter, you are number 50!
```

### Scroll event (`type: 'start'`)

Limit the scroll handler to fire immediately at most once per 500 ms without a trailing call:

```javascript
addEventListener('scroll', () => {
    FireOnce.fire('scroll_limiter', () => {
        console.log('Scrolling...');
    }, { period: 500, type: 'start' });
});
```

### Trailing only (`type: 'end'`)

Run only the latest callback at the end of a fixed 200 ms window:

```javascript
window.addEventListener('resize', () => {
    FireOnce.fire('resize_end', () => {
        console.log('Resize window ended');
    }, { period: 200, type: 'end' });
});
```

### Debounce (`type: 'debounce'`) with `max_wait`

Reset the timer on every call and fire only once 300 ms after the last call — or at least every 1000 ms during continuous typing:

```javascript
input.addEventListener('input', (event) => {
    FireOnce.fire('search_input', () => {
        runSearch(event.target.value);
    }, { period: 300, type: 'debounce', max_wait: 1000 });
});
```

### Function wrapper (`FireOnce.wrap`)

Wrap a callback directly with forwarded `this` and arguments (and optional shared identifier):

```javascript
const search = FireOnce.wrap((query) => {
    runSearch(query);
}, { period: 300, type: 'debounce' });

search('fire');
search.isPending(); // => true
search.flush();
search.cancel();

// Shared identifier across wrappers
const save = FireOnce.wrap('autosave', (doc) => persist(doc), { period: 500, type: 'end' });
```

### One-shot guard (`FireOnce.once`)

Run a callback at most once for an identifier until explicitly reset with `cancel()` or `cancelAll()`:

```javascript
FireOnce.once('init_sdk', () => initSdk()); // => true
FireOnce.once('init_sdk', () => initSdk()); // => false
FireOnce.getRemainingMs('init_sdk');        // => Infinity
FireOnce.cancel('init_sdk');                // allow running again
```

### Error handling (`on_error`)

Catch synchronous throws (immediate or delayed) and rejected Promises without unhandled timer exceptions:

```javascript
FireOnce.fire('sync', () => riskyOperation(), {
    period: 500,
    type: 'debounce',
    on_error: (err) => console.error('Sync failed:', err),
});
```

### Combining multiple event sources

By sharing a single string (or `Symbol`) identifier, separate event sources are rate-limited together:

```javascript
const myEventTriggeredFun = () => {
    console.log('Triggered!');
};

element.addEventListener('click', () => {
    FireOnce.fire('my_event_limiter', myEventTriggeredFun, { period: 500 });
});

webSocket.addEventListener('push', () => {
    FireOnce.fire('my_event_limiter', myEventTriggeredFun, { period: 500 });
});
```

<a name="installation"></a>

## Installation

### Node.js — yarn

```bash
yarn add fire-once
```

### Node.js — npm

```bash
npm install fire-once
```

### Browser

Download `fire-once.js` or `fire-once.min.js` from the [release page](https://github.com/magynhard/fire-once/releases), place it in e.g. `js/lib/`, and include it via script tag:

```html
<script type="text/javascript" src="js/lib/fire-once.min.js"></script>
```

The browser bundle exposes `FireOnce` globally (attached to `globalThis.FireOnce`, falling back to `window.FireOnce`). Use `fire-once.js` during development if you prefer unminified code with JSDoc comments.

<a name="documentation"></a>

## API & Options

* `FireOnce.fire(identifier, func, options)` → `boolean` (`true` if fired synchronously, `false` if queued or suppressed)
* `FireOnce.once(identifier, func, options)` → `boolean` (runs `func` once until canceled; `options.on_error` supported)
* `FireOnce.wrap(func, options)` / `FireOnce.wrap(identifier, func, options)` → wrapped function with `.identifier`, `.cancel()`, `.flush()`, `.isPending()`, `.isActive()`, `.getRemainingMs()`
* `FireOnce.cancel(identifier)` → `boolean` (cancels pending execution and clears cooldown or `once` state)
* `FireOnce.cancelAll()` → `number` (clears every active, `once`, or pending identifier)
* `FireOnce.flush(identifier)` → `boolean` (runs the queued callback immediately)
* `FireOnce.isPending(identifier)` → `boolean`
* `FireOnce.isActive(identifier)` → `boolean`
* `FireOnce.getRemainingMs(identifier)` → `number` (`0` when inactive, `Infinity` for `once`)
* `FireOnce.getActiveIdentifiers()` → `Array<string | symbol>`
* `FireOnce.getVersion()` → `string`
* `FireOnce.TYPES` → `['both', 'start', 'end', 'debounce']`

### Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `period` | `number` | `1000` | Window duration in milliseconds (finite number `>= 0`). |
| `type` | `'both' \| 'start' \| 'end' \| 'debounce'` | `'both'` | `'both'`: first and last call per period. `'start'`: first call only. `'end'`: last call at end of fixed window. `'debounce'`: last call `period` ms after activity stops. |
| `max_wait` | `number \| undefined` | `undefined` | For `'debounce'` only: guarantees execution at most `max_wait` ms after the first call in a continuous burst (finite number `>= 0`). Omitting it on a later call in the same burst preserves the active cap. |
| `on_error` | `((error: unknown) => void) \| undefined` | `undefined` | Optional handler invoked for synchronous throws (immediate or delayed timer) and rejected Promises returned by callbacks. On trailing/debounced updates, the latest call's handler applies (omitting it clears the previous handler). |

`identifier` accepts any non-empty `string` or `symbol`. Internal state is stored in a `Map` (safe against `Object.prototype` keys) and automatically cleaned up after cooldown expires (with `.unref()` on idle Node.js cleanup timers). Timers use a monotonic clock (`performance.now()`) when available and safely chunk delays exceeding the 32-bit `setTimeout` limit (`2147483647` ms).

* `period: 0` executes synchronously for `'both'` / `'start'` and asynchronously (`setTimeout(..., 0)`) for `'end'` / `'debounce'`.
* `flush(id)` on a `'both'` entry runs the pending callback synchronously and starts a new cooldown window; on `'end'` / `'debounce'` entries it clears the entry immediately.
* `FireOnce.wrap()` validates and snapshots `options` eagerly (so later mutations to the passed options object have no effect) and exposes a read-only `.identifier`.
* Avoid mixing different `type` modes on the same active identifier: `'debounce'` replaces existing timers; `'end'` keeps its existing timer only if already in `'end'` mode; `'start'` keeps an existing `'start'` / `'both'` cooldown and clears `'end'` / `'debounce'` entries; `'both'` shortens an existing pending timer (or sets one if none is queued yet). `once` entries stay locked until `cancel()` / `cancelAll()` (or replacement by `fire()`).

### JSDoc

Check out the full generated JSDoc reference in [doc/fire-once.jsdoc.md](doc/fire-once.jsdoc.md).

<a name="typescript"></a>

## TypeScript

Optional TypeScript declarations are bundled in `src/fire-once/fire-once.d.ts` and referenced via `package.json` (`types` / `exports`).

<a name="contributing"></a>

## Contributing

Bug reports and pull requests are welcome on GitHub at https://github.com/magynhard/fire-once. This project is intended to be a safe, welcoming space for collaboration, and contributors are expected to adhere to the [Contributor Covenant](http://contributor-covenant.org) code of conduct.
