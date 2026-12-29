<a name="FireOnce"></a>

## FireOnce
Identifier-based rate limiting (throttling, debouncing & once) for Node.js and browsers.
Ensures frequently triggered callbacks only execute according to the configured
period and mode — even across multiple independent event sources sharing one identifier.


* [FireOnce](#FireOnce)
    * [.TYPES](#FireOnce.TYPES) : <code>ReadonlyArray.&lt;(&#x27;both&#x27;\|&#x27;start&#x27;\|&#x27;end&#x27;\|&#x27;debounce&#x27;)&gt;</code>
    * [.getVersion()](#FireOnce.getVersion) &rarr; <code>string</code>
    * [.fire(identifier, func, [options])](#FireOnce.fire) &rarr; <code>boolean</code>
    * [.once(identifier, func, [options])](#FireOnce.once) &rarr; <code>boolean</code>
    * [.wrap(identifierOrFunc, [funcOrOptions], [maybeOptions])](#FireOnce.wrap) &rarr; [<code>WrappedFunction</code>](#FireOnce.WrappedFunction)
    * [.cancel(identifier)](#FireOnce.cancel) &rarr; <code>boolean</code>
    * [.cancelAll()](#FireOnce.cancelAll) &rarr; <code>number</code>
    * [.flush(identifier)](#FireOnce.flush) &rarr; <code>boolean</code>
    * [.isPending(identifier)](#FireOnce.isPending) &rarr; <code>boolean</code>
    * [.isActive(identifier)](#FireOnce.isActive) &rarr; <code>boolean</code>
    * [.getRemainingMs(identifier)](#FireOnce.getRemainingMs) &rarr; <code>number</code>
    * [.getActiveIdentifiers()](#FireOnce.getActiveIdentifiers) &rarr; <code>Array.&lt;(string\|symbol)&gt;</code>
    * [.FireOptions](#FireOnce.FireOptions) : <code>Object</code>
    * [.OnceOptions](#FireOnce.OnceOptions) : <code>Object</code>
    * [.WrappedFunction](#FireOnce.WrappedFunction) : <code>function</code>

<a name="FireOnce.TYPES"></a>

### FireOnce.TYPES : <code>ReadonlyArray.&lt;(&#x27;both&#x27;\|&#x27;start&#x27;\|&#x27;end&#x27;\|&#x27;debounce&#x27;)&gt;</code>
Supported execution modes for `options.type`.

<a name="FireOnce.getVersion"></a>

### FireOnce.getVersion() &rarr; <code>string</code>
Get the current library version.

**Returns**: <code>string</code> - Semantic version string.  
**Example** *(Read current version)*  
```js
FireOnce.getVersion();
// => '0.1.0'
```
<a name="FireOnce.fire"></a>

### FireOnce.fire(identifier, func, [options]) &rarr; <code>boolean</code>
Execute or schedule `func` under the given `identifier` according to `options`.

Modes (`options.type`):
- `'both'` (default): fires immediately on the first call, suppresses intermediate calls,
  and fires once more with the latest callback at the end of the period if called at least twice.
- `'start'`: fires immediately on the first call and suppresses all further calls until the period elapses.
- `'end'`: suppresses immediate execution and fires once with the latest callback when the period elapses.
- `'debounce'`: resets the timer on every call and fires once `period` ms after the last call.

Notes:
- `period: 0` executes synchronously for `'both'` / `'start'` and asynchronously (`setTimeout(..., 0)`)
  for `'end'` / `'debounce'`.
- While in cooldown, `'both'` shortens an existing pending window if a smaller `period` is passed
  (or uses the call's `period` if no trailing call is queued yet); `'start'` and `'end'` keep their
  initial window duration until it completes.
- `options.max_wait` applies to `'debounce'` mode and guarantees execution at most `max_wait` ms
  after the first call in a continuous burst. Omitting `max_wait` on a later call in the same burst
  preserves the active `max_wait` cap.
- `options.on_error` catches synchronous throws (from immediate or delayed timer executions) and
  rejected Promises returned by callbacks. On trailing/debounced updates, the latest call's `on_error`
  replaces the previous one (omitting it clears the handler).

**Returns**: <code>boolean</code> - `true` if `func` was fired synchronously right now, `false` if queued or suppressed.  
**Throws**:

- <code>TypeError</code> If `identifier`, `func`, `options`, `options.period`, `options.type`, `options.max_wait`, or `options.on_error` has an invalid type.
- <code>RangeError</code> If `options.period` or `options.max_wait` is negative/non-finite or `options.type` is unknown.


| Param | Type | Default | Description |
| --- | --- | --- | --- |
| identifier | <code>string</code> \| <code>symbol</code> |  | Unique identifier for the rate-limited channel. |
| func | <code>function</code> |  | Callback function to execute. |
| [options] | [<code>FireOptions</code>](#FireOnce.FireOptions) \| <code>null</code> | <code>{}</code> | Optional configuration (never mutated). |

**Example** *(Leading + trailing execution (default type: &#x27;both&#x27;))*  
```js
const results = [];
for (let i = 1; i <= 50; i += 1) {
  FireOnce.fire('demo', () => results.push(i), { period: 1000 });
}
// t =    0ms -> results = [1]
// t = 1000ms -> results = [1, 50]
```
**Example** *(Leading only (type: &#x27;start&#x27;))*  
```js
FireOnce.fire('click_guard', () => submitForm(), { period: 500, type: 'start' });
```
**Example** *(Trailing only (type: &#x27;end&#x27;))*  
```js
FireOnce.fire('resize_end', () => recalculateLayout(), { period: 200, type: 'end' });
```
**Example** *(Debounce search input with max_wait)*  
```js
FireOnce.fire('search', () => runSearch(query), { period: 300, type: 'debounce', max_wait: 1000 });
```
<a name="FireOnce.once"></a>

### FireOnce.once(identifier, func, [options]) &rarr; <code>boolean</code>
Execute `func` at most once for `identifier` until [cancel](#FireOnce.cancel) or [cancelAll](#FireOnce.cancelAll) resets it
(or a subsequent [fire](#FireOnce.fire) call replaces the entry).
If `func` throws without `on_error`, the identifier remains locked until canceled.

**Returns**: <code>boolean</code> - `true` if `func` was executed now, `false` if it had already been fired.  
**Throws**:

- <code>TypeError</code> If `identifier`, `func`, `options`, or `options.on_error` has an invalid type.


| Param | Type | Default | Description |
| --- | --- | --- | --- |
| identifier | <code>string</code> \| <code>symbol</code> |  | Unique identifier for the one-shot channel. |
| func | <code>function</code> |  | Callback function to execute. |
| [options] | [<code>OnceOptions</code>](#FireOnce.OnceOptions) \| <code>null</code> | <code>{}</code> | Optional configuration (never mutated). |

**Example** *(Run initialization logic only once)*  
```js
FireOnce.once('init_sdk', () => initSdk());
// => true
FireOnce.once('init_sdk', () => initSdk());
// => false
FireOnce.cancel('init_sdk'); // allow running again
```
<a name="FireOnce.wrap"></a>

### FireOnce.wrap(identifierOrFunc, [funcOrOptions], [maybeOptions]) &rarr; [<code>WrappedFunction</code>](#FireOnce.WrappedFunction)
Wrap `func` into a rate-limited function that forwards `this` and arguments to `func`.

Options are validated and snapshotted eagerly when `wrap()` is called.
Can be called as `wrap(func, options)` (generates a unique `Symbol` identifier)
or `wrap(identifier, func, options)` (shares rate limiting via `identifier`).

The returned function exposes `.identifier`, `.cancel()`, `.flush()`,
`.isPending()`, `.isActive()`, and `.getRemainingMs()`.

**Returns**: [<code>WrappedFunction</code>](#FireOnce.WrappedFunction) - Wrapped rate-limited function with control helpers.  
**Throws**:

- <code>TypeError</code> If `identifier`, `func`, or `options` properties have an invalid type.
- <code>RangeError</code> If `options.period` or `options.max_wait` is negative/non-finite or `options.type` is unknown.


| Param | Type | Description |
| --- | --- | --- |
| identifierOrFunc | <code>string</code> \| <code>symbol</code> \| <code>function</code> | Shared identifier or the callback to wrap. |
| [funcOrOptions] | <code>function</code> \| [<code>FireOptions</code>](#FireOnce.FireOptions) \| <code>null</code> | Callback (when identifier is provided) or options. |
| [maybeOptions] | [<code>FireOptions</code>](#FireOnce.FireOptions) \| <code>null</code> | Options when an explicit identifier is provided. |

**Example** *(Wrap a search handler with automatic Symbol identifier)*  
```js
const search = FireOnce.wrap((query) => fetchResults(query), { period: 250, type: 'debounce' });
search('fire');
search.cancel();
```
**Example** *(Wrap with an explicit shared identifier)*  
```js
const save = FireOnce.wrap('autosave', (doc) => persist(doc), { period: 500, type: 'end' });
save(draft);
save.flush();
```
<a name="FireOnce.cancel"></a>

### FireOnce.cancel(identifier) &rarr; <code>boolean</code>
Cancel any pending execution and clear cooldown or `once` state for `identifier`.

**Returns**: <code>boolean</code> - `true` if an active, pending, or `once` entry existed and was removed, otherwise `false`.  

| Param | Type | Description |
| --- | --- | --- |
| identifier | <code>string</code> \| <code>symbol</code> | Identifier to cancel. |

**Example** *(Cancel a pending callback)*  
```js
FireOnce.fire('sync', () => {}, { period: 500, type: 'end' });
FireOnce.cancel('sync');
// => true
```
<a name="FireOnce.cancelAll"></a>

### FireOnce.cancelAll() &rarr; <code>number</code>
Cancel all active cooldowns, `once` guards, and pending executions across every identifier.

**Returns**: <code>number</code> - Number of entries cleared.  
**Example** *(Clear all active identifiers)*  
```js
const cleared = FireOnce.cancelAll();
```
<a name="FireOnce.flush"></a>

### FireOnce.flush(identifier) &rarr; <code>boolean</code>
Immediately execute the pending callback for `identifier`, if one is queued.

For `'both'` entries with `period > 0`, flushing executes the pending callback
synchronously and starts a fresh cooldown window. For `'end'` and `'debounce'`
entries, the entry is cleared after execution.

**Returns**: <code>boolean</code> - `true` if a pending callback was executed, `false` if none was queued.  

| Param | Type | Description |
| --- | --- | --- |
| identifier | <code>string</code> \| <code>symbol</code> | Identifier to flush. |

**Example** *(Flush a debounced callback immediately)*  
```js
FireOnce.fire('save', () => saveDraft(), { period: 500, type: 'debounce' });
FireOnce.flush('save');
// => true (runs saveDraft() synchronously)
```
<a name="FireOnce.isPending"></a>

### FireOnce.isPending(identifier) &rarr; <code>boolean</code>
Check whether `identifier` currently has a queued callback waiting to run.

**Returns**: <code>boolean</code> - `true` if a trailing/debounced callback is pending, otherwise `false`.  

| Param | Type | Description |
| --- | --- | --- |
| identifier | <code>string</code> \| <code>symbol</code> | Identifier to inspect. |

**Example** *(Check pending state)*  
```js
FireOnce.fire('save', () => {}, { period: 500, type: 'end' });
FireOnce.isPending('save');
// => true
```
<a name="FireOnce.isActive"></a>

### FireOnce.isActive(identifier) &rarr; <code>boolean</code>
Check whether `identifier` is currently pending, locked via `once()`, or inside an active cooldown window.

**Returns**: <code>boolean</code> - `true` if pending, `once`-locked, or still within its cooldown period, otherwise `false`.  

| Param | Type | Description |
| --- | --- | --- |
| identifier | <code>string</code> \| <code>symbol</code> | Identifier to inspect. |

**Example** *(Check active cooldown state)*  
```js
FireOnce.fire('scroll', () => {}, { period: 500, type: 'start' });
FireOnce.isActive('scroll');
// => true
```
<a name="FireOnce.getRemainingMs"></a>

### FireOnce.getRemainingMs(identifier) &rarr; <code>number</code>
Return remaining milliseconds until `identifier`'s pending execution or cooldown expires.

Returns `0` when inactive or expired, and `Infinity` for entries created with [once](#FireOnce.once).

**Returns**: <code>number</code> - Remaining milliseconds (`>= 0` or `Infinity`).  

| Param | Type | Description |
| --- | --- | --- |
| identifier | <code>string</code> \| <code>symbol</code> | Identifier to inspect. |

**Example** *(Inspect remaining cooldown time)*  
```js
FireOnce.fire('sync', () => {}, { period: 500, type: 'start' });
FireOnce.getRemainingMs('sync');
// => 500 (approx.)
```
<a name="FireOnce.getActiveIdentifiers"></a>

### FireOnce.getActiveIdentifiers() &rarr; <code>Array.&lt;(string\|symbol)&gt;</code>
Return all identifiers that are currently active (pending, in cooldown, or `once`-locked).

Expired entries encountered during inspection are cleaned up automatically.

**Returns**: <code>Array.&lt;(string\|symbol)&gt;</code> - Snapshot array of active identifiers.  
**Example** *(List active identifiers)*  
```js
FireOnce.fire('scroll', () => {}, { period: 500, type: 'start' });
FireOnce.getActiveIdentifiers();
// => ['scroll']
```
<a name="FireOnce.FireOptions"></a>

### FireOnce.FireOptions : <code>Object</code>
Options passed to [fire](#FireOnce.fire) and [wrap](#FireOnce.wrap).

**Properties**

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| [period] | <code>number</code> | <code>1000</code> | Cooldown or debounce window in milliseconds (finite number >= 0). |
| [type] | <code>&#x27;both&#x27;</code> \| <code>&#x27;start&#x27;</code> \| <code>&#x27;end&#x27;</code> \| <code>&#x27;debounce&#x27;</code> | <code>&#x27;both&#x27;</code> | Execution mode. |
| [max_wait] | <code>number</code> |  | Maximum wait in milliseconds for `'debounce'` mode (finite number >= 0). |
| [on_error] | <code>function</code> |  | Optional error handler invoked for synchronous throws (immediate or delayed) and rejected Promises returned by callbacks. |

<a name="FireOnce.OnceOptions"></a>

### FireOnce.OnceOptions : <code>Object</code>
Options passed to [once](#FireOnce.once).

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| [on_error] | <code>function</code> | Optional error handler invoked for synchronous throws or rejected Promises returned by the callback. |

<a name="FireOnce.WrappedFunction"></a>

### FireOnce.WrappedFunction : <code>function</code>
Rate-limited function returned by [wrap](#FireOnce.wrap).

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| identifier | <code>string</code> \| <code>symbol</code> | Identifier bound to this wrapper. |
| cancel | <code>function</code> | Cancels pending execution and clears cooldown state. |
| flush | <code>function</code> | Immediately executes any pending callback. |
| isPending | <code>function</code> | Returns whether a callback is currently queued. |
| isActive | <code>function</code> | Returns whether the wrapper is pending or in cooldown. |
| getRemainingMs | <code>function</code> | Returns remaining cooldown/wait milliseconds. |

