/**
 * fire-once
 *
 * Javascript library that ensures that an irregularly but frequently event triggered function is fired only once at the given period.
 *
 * @version 0.1.0
 * @date 2026-12-29T06:19:45.807Z
 * @link https://github.com/magynhard/fire-once
 * @author Matthäus J. N. Beyrle
 * @copyright Matthäus J. N. Beyrle
 */
/**
 * Identifier-based rate limiting (throttling, debouncing & once) for Node.js and browsers.
 * Ensures frequently triggered callbacks only execute according to the configured
 * period and mode — even across multiple independent event sources sharing one identifier.
 *
 * @example <caption>Throttle a scroll handler (leading + trailing)</caption>
 * FireOnce.fire('scroll_limiter', () => {
 *   console.log('Scrolling...');
 * }, { period: 500, type: 'both' });
 * // => true (fired immediately; subsequent calls within 500ms queue one trailing call)
 */
class FireOnce {
    /**
     * Get the current library version.
     *
     * @returns {string} Semantic version string.
     * @example <caption>Read current version</caption>
     * FireOnce.getVersion();
     * // => '0.1.0'
     */
    static getVersion() {
        return FireOnce._version;
    }

    /**
     * Execute or schedule `func` under the given `identifier` according to `options`.
     *
     * Modes (`options.type`):
     * - `'both'` (default): fires immediately on the first call, suppresses intermediate calls,
     *   and fires once more with the latest callback at the end of the period if called at least twice.
     * - `'start'`: fires immediately on the first call and suppresses all further calls until the period elapses.
     * - `'end'`: suppresses immediate execution and fires once with the latest callback when the period elapses.
     * - `'debounce'`: resets the timer on every call and fires once `period` ms after the last call.
     *
     * Notes:
     * - `period: 0` executes synchronously for `'both'` / `'start'` and asynchronously (`setTimeout(..., 0)`)
     *   for `'end'` / `'debounce'`.
     * - While in cooldown, `'both'` shortens an existing pending window if a smaller `period` is passed
     *   (or uses the call's `period` if no trailing call is queued yet); `'start'` and `'end'` keep their
     *   initial window duration until it completes.
     * - `options.max_wait` applies to `'debounce'` mode and guarantees execution at most `max_wait` ms
     *   after the first call in a continuous burst. Omitting `max_wait` on a later call in the same burst
     *   preserves the active `max_wait` cap.
     * - `options.on_error` catches synchronous throws (from immediate or delayed timer executions) and
     *   rejected Promises returned by callbacks. On trailing/debounced updates, the latest call's `on_error`
     *   replaces the previous one (omitting it clears the handler).
     *
     * @param {string | symbol} identifier Unique identifier for the rate-limited channel.
     * @param {function} func Callback function to execute.
     * @param {FireOnce.FireOptions | null} [options={}] Optional configuration (never mutated).
     * @returns {boolean} `true` if `func` was fired synchronously right now, `false` if queued or suppressed.
     * @throws {TypeError} If `identifier`, `func`, `options`, `options.period`, `options.type`, `options.max_wait`, or `options.on_error` has an invalid type.
     * @throws {RangeError} If `options.period` or `options.max_wait` is negative/non-finite or `options.type` is unknown.
     *
     * @example <caption>Leading + trailing execution (default type: 'both')</caption>
     * const results = [];
     * for (let i = 1; i <= 50; i += 1) {
     *   FireOnce.fire('demo', () => results.push(i), { period: 1000 });
     * }
     * // t =    0ms -> results = [1]
     * // t = 1000ms -> results = [1, 50]
     *
     * @example <caption>Leading only (type: 'start')</caption>
     * FireOnce.fire('click_guard', () => submitForm(), { period: 500, type: 'start' });
     *
     * @example <caption>Trailing only (type: 'end')</caption>
     * FireOnce.fire('resize_end', () => recalculateLayout(), { period: 200, type: 'end' });
     *
     * @example <caption>Debounce search input with max_wait</caption>
     * FireOnce.fire('search', () => runSearch(query), { period: 300, type: 'debounce', max_wait: 1000 });
     */
    static fire(identifier, func, options = {}) {
        const self = FireOnce;
        self._validateIdentifier(identifier);
        if (typeof func !== 'function') {
            throw new TypeError(`Given parameter 'func' must be a function. Got '${typeof func}'.`);
        }

        const normalizedOptions = self._normalizeOptions(options);
        return self._fireNormalized(identifier, func, normalizedOptions);
    }

    /**
     * Execute `func` at most once for `identifier` until {@link FireOnce.cancel} or {@link FireOnce.cancelAll} resets it
     * (or a subsequent {@link FireOnce.fire} call replaces the entry).
     * If `func` throws without `on_error`, the identifier remains locked until canceled.
     *
     * @param {string | symbol} identifier Unique identifier for the one-shot channel.
     * @param {function} func Callback function to execute.
     * @param {FireOnce.OnceOptions | null} [options={}] Optional configuration (never mutated).
     * @returns {boolean} `true` if `func` was executed now, `false` if it had already been fired.
     * @throws {TypeError} If `identifier`, `func`, `options`, or `options.on_error` has an invalid type.
     *
     * @example <caption>Run initialization logic only once</caption>
     * FireOnce.once('init_sdk', () => initSdk());
     * // => true
     * FireOnce.once('init_sdk', () => initSdk());
     * // => false
     * FireOnce.cancel('init_sdk'); // allow running again
     */
    static once(identifier, func, options = {}) {
        const self = FireOnce;
        self._validateIdentifier(identifier);
        if (typeof func !== 'function') {
            throw new TypeError(`Given parameter 'func' must be a function. Got '${typeof func}'.`);
        }
        const { on_error } = self._normalizeOnceOptions(options);

        const existing = self._functions.get(identifier);
        if (existing && existing.type === 'once') {
            return false;
        }
        if (existing) {
            self._clearTimers(existing);
        }

        self._functions.set(identifier, {
            identifier,
            pending_func: null,
            timer: null,
            cleanup_timer: null,
            last_call: self._now(),
            target_time: null,
            first_call: null,
            period: Infinity,
            max_wait: null,
            type: 'once',
            on_error,
        });
        self._invokeCallback(func, on_error);
        return true;
    }

    /**
     * Wrap `func` into a rate-limited function that forwards `this` and arguments to `func`.
     *
     * Options are validated and snapshotted eagerly when `wrap()` is called.
     * Can be called as `wrap(func, options)` (generates a unique `Symbol` identifier)
     * or `wrap(identifier, func, options)` (shares rate limiting via `identifier`).
     *
     * The returned function exposes `.identifier`, `.cancel()`, `.flush()`,
     * `.isPending()`, `.isActive()`, and `.getRemainingMs()`.
     *
     * @param {string | symbol | function} identifierOrFunc Shared identifier or the callback to wrap.
     * @param {function | FireOnce.FireOptions | null} [funcOrOptions] Callback (when identifier is provided) or options.
     * @param {FireOnce.FireOptions | null} [maybeOptions] Options when an explicit identifier is provided.
     * @returns {FireOnce.WrappedFunction} Wrapped rate-limited function with control helpers.
     * @throws {TypeError} If `identifier`, `func`, or `options` properties have an invalid type.
     * @throws {RangeError} If `options.period` or `options.max_wait` is negative/non-finite or `options.type` is unknown.
     *
     * @example <caption>Wrap a search handler with automatic Symbol identifier</caption>
     * const search = FireOnce.wrap((query) => fetchResults(query), { period: 250, type: 'debounce' });
     * search('fire');
     * search.cancel();
     *
     * @example <caption>Wrap with an explicit shared identifier</caption>
     * const save = FireOnce.wrap('autosave', (doc) => persist(doc), { period: 500, type: 'end' });
     * save(draft);
     * save.flush();
     */
    static wrap(identifierOrFunc, funcOrOptions, maybeOptions) {
        const self = FireOnce;
        let identifier;
        let func;
        let options;

        if (typeof identifierOrFunc === 'function') {
            func = identifierOrFunc;
            const label = typeof func.name === 'string' && func.name.length > 0 ? func.name : 'fire_once_wrap';
            identifier = Symbol(label);
            options = funcOrOptions;
        } else {
            identifier = identifierOrFunc;
            func = funcOrOptions;
            options = maybeOptions;
            self._validateIdentifier(identifier);
            if (typeof func !== 'function') {
                throw new TypeError(`Given parameter 'func' must be a function. Got '${typeof func}'.`);
            }
        }

        const normalizedOptions = self._normalizeOptions(options);
        const wrapped = function (...args) {
            return self._fireNormalized(identifier, () => func.apply(this, args), normalizedOptions);
        };
        Object.defineProperty(wrapped, 'identifier', {
            value: identifier,
            enumerable: true,
        });
        wrapped.cancel = () => self.cancel(identifier);
        wrapped.flush = () => self.flush(identifier);
        wrapped.isPending = () => self.isPending(identifier);
        wrapped.isActive = () => self.isActive(identifier);
        wrapped.getRemainingMs = () => self.getRemainingMs(identifier);
        return wrapped;
    }

    /**
     * Cancel any pending execution and clear cooldown or `once` state for `identifier`.
     *
     * @param {string | symbol} identifier Identifier to cancel.
     * @returns {boolean} `true` if an active, pending, or `once` entry existed and was removed, otherwise `false`.
     * @example <caption>Cancel a pending callback</caption>
     * FireOnce.fire('sync', () => {}, { period: 500, type: 'end' });
     * FireOnce.cancel('sync');
     * // => true
     */
    static cancel(identifier) {
        const self = FireOnce;
        self._validateIdentifier(identifier);
        const entry = self._functions.get(identifier);
        if (!entry) {
            return false;
        }
        self._clearTimers(entry);
        self._functions.delete(identifier);
        return true;
    }

    /**
     * Cancel all active cooldowns, `once` guards, and pending executions across every identifier.
     *
     * @returns {number} Number of entries cleared.
     * @example <caption>Clear all active identifiers</caption>
     * const cleared = FireOnce.cancelAll();
     */
    static cancelAll() {
        const self = FireOnce;
        const count = self._functions.size;
        for (const entry of self._functions.values()) {
            self._clearTimers(entry);
        }
        self._functions.clear();
        return count;
    }

    /**
     * Immediately execute the pending callback for `identifier`, if one is queued.
     *
     * For `'both'` entries with `period > 0`, flushing executes the pending callback
     * synchronously and starts a fresh cooldown window. For `'end'` and `'debounce'`
     * entries, the entry is cleared after execution.
     *
     * @param {string | symbol} identifier Identifier to flush.
     * @returns {boolean} `true` if a pending callback was executed, `false` if none was queued.
     * @example <caption>Flush a debounced callback immediately</caption>
     * FireOnce.fire('save', () => saveDraft(), { period: 500, type: 'debounce' });
     * FireOnce.flush('save');
     * // => true (runs saveDraft() synchronously)
     */
    static flush(identifier) {
        const self = FireOnce;
        self._validateIdentifier(identifier);
        const entry = self._functions.get(identifier);
        if (!entry || !entry.pending_func) {
            return false;
        }
        self._runPending(entry);
        return true;
    }

    /**
     * Check whether `identifier` currently has a queued callback waiting to run.
     *
     * @param {string | symbol} identifier Identifier to inspect.
     * @returns {boolean} `true` if a trailing/debounced callback is pending, otherwise `false`.
     * @example <caption>Check pending state</caption>
     * FireOnce.fire('save', () => {}, { period: 500, type: 'end' });
     * FireOnce.isPending('save');
     * // => true
     */
    static isPending(identifier) {
        const self = FireOnce;
        self._validateIdentifier(identifier);
        const entry = self._functions.get(identifier);
        return Boolean(entry && entry.pending_func !== null);
    }

    /**
     * Check whether `identifier` is currently pending, locked via `once()`, or inside an active cooldown window.
     *
     * @param {string | symbol} identifier Identifier to inspect.
     * @returns {boolean} `true` if pending, `once`-locked, or still within its cooldown period, otherwise `false`.
     * @example <caption>Check active cooldown state</caption>
     * FireOnce.fire('scroll', () => {}, { period: 500, type: 'start' });
     * FireOnce.isActive('scroll');
     * // => true
     */
    static isActive(identifier) {
        const self = FireOnce;
        self._validateIdentifier(identifier);
        const entry = self._functions.get(identifier);
        if (!entry) {
            return false;
        }
        if (entry.type === 'once' || entry.pending_func !== null) {
            return true;
        }
        if (entry.last_call !== null && (self._now() - entry.last_call < entry.period)) {
            return true;
        }
        self._clearTimers(entry);
        self._functions.delete(identifier);
        return false;
    }

    /**
     * Return remaining milliseconds until `identifier`'s pending execution or cooldown expires.
     *
     * Returns `0` when inactive or expired, and `Infinity` for entries created with {@link FireOnce.once}.
     *
     * @param {string | symbol} identifier Identifier to inspect.
     * @returns {number} Remaining milliseconds (`>= 0` or `Infinity`).
     * @example <caption>Inspect remaining cooldown time</caption>
     * FireOnce.fire('sync', () => {}, { period: 500, type: 'start' });
     * FireOnce.getRemainingMs('sync');
     * // => 500 (approx.)
     */
    static getRemainingMs(identifier) {
        const self = FireOnce;
        self._validateIdentifier(identifier);
        const entry = self._functions.get(identifier);
        if (!entry) {
            return 0;
        }
        if (entry.type === 'once') {
            return Infinity;
        }
        if (entry.target_time !== null) {
            return Math.max(0, entry.target_time - self._now());
        }
        if (entry.last_call !== null) {
            const remaining = entry.period - (self._now() - entry.last_call);
            if (remaining > 0) {
                return remaining;
            }
            self._clearTimers(entry);
            self._functions.delete(identifier);
            return 0;
        }
        return 0;
    }

    /**
     * Return all identifiers that are currently active (pending, in cooldown, or `once`-locked).
     *
     * Expired entries encountered during inspection are cleaned up automatically.
     *
     * @returns {Array<string | symbol>} Snapshot array of active identifiers.
     * @example <caption>List active identifiers</caption>
     * FireOnce.fire('scroll', () => {}, { period: 500, type: 'start' });
     * FireOnce.getActiveIdentifiers();
     * // => ['scroll']
     */
    static getActiveIdentifiers() {
        const self = FireOnce;
        return Array.from(self._functions.keys()).filter((id) => self.isActive(id));
    }

    /**
     * Monotonic timestamp in milliseconds (falls back to `Date.now()` if `performance.now` is unavailable).
     * @returns {number}
     * @private
     */
    static _now() {
        return typeof performance === 'object' && performance !== null && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
    }

    /**
     * @param {string | symbol} identifier
     * @private
     */
    static _validateIdentifier(identifier) {
        const isString = typeof identifier === 'string' && identifier.length > 0;
        const isSymbol = typeof identifier === 'symbol';
        if (!isString && !isSymbol) {
            throw new TypeError("Given parameter 'identifier' must be a non-empty string or symbol.");
        }
    }

    /**
     * @param {FireOnce.FireOptions | null | undefined} options
     * @returns {{ period: number, type: 'both' | 'start' | 'end' | 'debounce', max_wait: number | null, on_error: function | null }}
     * @private
     */
    static _normalizeOptions(options) {
        if (options !== undefined && options !== null && (typeof options !== 'object' || Array.isArray(options))) {
            throw new TypeError("Given parameter 'options' must be an object.");
        }
        const raw = options || {};
        const rawPeriod = raw.period;
        const period = rawPeriod === undefined ? 1000 : rawPeriod;
        if (typeof period !== 'number') {
            throw new TypeError(`Given option 'period' must be a number. Got '${typeof period}'.`);
        }
        if (!Number.isFinite(period) || period < 0) {
            throw new RangeError(`Given option 'period' must be a finite number >= 0. Got '${period}'.`);
        }

        const rawType = raw.type;
        const type = rawType === undefined ? 'both' : rawType;
        if (typeof type !== 'string') {
            throw new TypeError(`Given option 'type' must be a string. Got '${typeof type}'.`);
        }
        if (!FireOnce.TYPES.includes(type)) {
            throw new RangeError(`Invalid option 'type': '${type}'. Expected one of: ${FireOnce.TYPES.join(', ')}.`);
        }

        const rawMaxWait = raw.max_wait;
        let max_wait = null;
        if (rawMaxWait !== undefined) {
            if (typeof rawMaxWait !== 'number') {
                throw new TypeError(`Given option 'max_wait' must be a number. Got '${typeof rawMaxWait}'.`);
            }
            if (!Number.isFinite(rawMaxWait) || rawMaxWait < 0) {
                throw new RangeError(`Given option 'max_wait' must be a finite number >= 0. Got '${rawMaxWait}'.`);
            }
            max_wait = rawMaxWait === 0 ? 0 : rawMaxWait;
        }

        const on_error = FireOnce._normalizeOnError(raw);

        return { period: period === 0 ? 0 : period, type, max_wait, on_error };
    }

    /**
     * @param {FireOnce.OnceOptions | null | undefined} options
     * @returns {{ on_error: function | null }}
     * @private
     */
    static _normalizeOnceOptions(options) {
        if (options !== undefined && options !== null && (typeof options !== 'object' || Array.isArray(options))) {
            throw new TypeError("Given parameter 'options' must be an object.");
        }
        const raw = options || {};
        return { on_error: FireOnce._normalizeOnError(raw) };
    }

    /**
     * @param {Object} raw
     * @returns {function | null}
     * @private
     */
    static _normalizeOnError(raw) {
        const rawOnError = raw.on_error;
        if (rawOnError === undefined) {
            return null;
        }
        if (typeof rawOnError !== 'function') {
            throw new TypeError(`Given option 'on_error' must be a function. Got '${typeof rawOnError}'.`);
        }
        return rawOnError;
    }

    /**
     * @param {function} fn
     * @param {function | null} onError
     * @private
     */
    static _invokeCallback(fn, onError) {
        if (!onError) {
            fn();
            return;
        }
        try {
            const result = fn();
            if (result !== null && (typeof result === 'object' || typeof result === 'function') && typeof result.then === 'function') {
                result.then(undefined, onError);
            }
        } catch (err) {
            onError(err);
        }
    }

    /**
     * Dispatch a pre-validated fire call using normalized options.
     * @param {string | symbol} identifier
     * @param {function} func
     * @param {{ period: number, type: 'both' | 'start' | 'end' | 'debounce', max_wait: number | null, on_error: function | null }} normalizedOptions
     * @returns {boolean}
     * @private
     */
    static _fireNormalized(identifier, func, { period, type, max_wait, on_error }) {
        const self = FireOnce;
        const now = self._now();
        const existing = self._functions.get(identifier);

        switch (type) {
            case 'both':
                return self._fireBoth(identifier, func, existing, now, period, on_error);
            case 'start':
                return self._fireStart(identifier, func, existing, now, period, on_error);
            case 'end':
                return self._fireEnd(identifier, func, existing, now, period, on_error);
            case 'debounce':
                return self._fireDebounce(identifier, func, existing, now, period, max_wait, on_error);
            default:
                throw new RangeError(`Invalid option 'type': '${type}'. Expected one of: ${self.TYPES.join(', ')}.`);
        }
    }

    /**
     * @param {string | symbol} identifier
     * @param {function} func
     * @param {FireOnce.FireEntry | undefined} existing
     * @param {number} now
     * @param {number} period
     * @param {function | null} onError
     * @returns {boolean}
     * @private
     */
    static _fireBoth(identifier, func, existing, now, period, onError) {
        const self = FireOnce;
        if (period === 0) {
            if (existing) {
                self._clearTimers(existing);
                self._functions.delete(identifier);
            }
            self._invokeCallback(func, onError);
            return true;
        }

        if (!existing || existing.type === 'once' || existing.last_call === null || (now - existing.last_call >= period)) {
            if (existing) {
                self._clearTimers(existing);
            }
            const entry = {
                identifier,
                pending_func: null,
                timer: null,
                cleanup_timer: null,
                last_call: now,
                target_time: null,
                first_call: null,
                period,
                max_wait: null,
                type: 'both',
                on_error: onError,
            };
            self._functions.set(identifier, entry);
            self._scheduleCleanup(entry, period);
            self._invokeCallback(func, onError);
            return true;
        }

        existing.type = 'both';
        existing.pending_func = func;
        existing.on_error = onError;
        const targetTime = existing.last_call + period;
        if (existing.timer === null || existing.target_time === null || targetTime < existing.target_time) {
            existing.period = period;
            self._schedulePending(existing, targetTime);
        }
        return false;
    }

    /**
     * @param {string | symbol} identifier
     * @param {function} func
     * @param {FireOnce.FireEntry | undefined} existing
     * @param {number} now
     * @param {number} period
     * @param {function | null} onError
     * @returns {boolean}
     * @private
     */
    static _fireStart(identifier, func, existing, now, period, onError) {
        const self = FireOnce;
        if (period === 0) {
            if (existing) {
                self._clearTimers(existing);
                self._functions.delete(identifier);
            }
            self._invokeCallback(func, onError);
            return true;
        }

        if (!existing || existing.type === 'once' || existing.last_call === null || (now - existing.last_call >= period)) {
            if (existing) {
                self._clearTimers(existing);
            }
            const entry = {
                identifier,
                pending_func: null,
                timer: null,
                cleanup_timer: null,
                last_call: now,
                target_time: null,
                first_call: null,
                period,
                max_wait: null,
                type: 'start',
                on_error: onError,
            };
            self._functions.set(identifier, entry);
            self._scheduleCleanup(entry, period);
            self._invokeCallback(func, onError);
            return true;
        }

        return false;
    }

    /**
     * @param {string | symbol} identifier
     * @param {function} func
     * @param {FireOnce.FireEntry | undefined} existing
     * @param {number} now
     * @param {number} period
     * @param {function | null} onError
     * @returns {boolean}
     * @private
     */
    static _fireEnd(identifier, func, existing, now, period, onError) {
        const self = FireOnce;
        if (!existing || existing.timer === null || existing.type !== 'end') {
            if (existing) {
                self._clearTimers(existing);
            }
            const entry = {
                identifier,
                pending_func: func,
                timer: null,
                cleanup_timer: null,
                last_call: null,
                target_time: null,
                first_call: null,
                period,
                max_wait: null,
                type: 'end',
                on_error: onError,
            };
            self._functions.set(identifier, entry);
            self._schedulePending(entry, now + period);
            return false;
        }

        existing.pending_func = func;
        existing.on_error = onError;
        return false;
    }

    /**
     * @param {string | symbol} identifier
     * @param {function} func
     * @param {FireOnce.FireEntry | undefined} existing
     * @param {number} now
     * @param {number} period
     * @param {number | null} maxWait
     * @param {function | null} onError
     * @returns {boolean}
     * @private
     */
    static _fireDebounce(identifier, func, existing, now, period, maxWait, onError) {
        const self = FireOnce;
        const isActiveDebounce = Boolean(existing && existing.type === 'debounce');
        const firstCall = (isActiveDebounce && existing.first_call !== null)
            ? existing.first_call
            : now;
        const effectiveMaxWait = maxWait !== null
            ? maxWait
            : (isActiveDebounce ? existing.max_wait : null);
        if (existing) {
            self._clearTimers(existing);
        }
        const entry = {
            identifier,
            pending_func: func,
            timer: null,
            cleanup_timer: null,
            last_call: null,
            target_time: null,
            first_call: firstCall,
            period,
            max_wait: effectiveMaxWait,
            type: 'debounce',
            on_error: onError,
        };
        const targetTime = effectiveMaxWait !== null ? Math.min(now + period, firstCall + effectiveMaxWait) : now + period;
        self._functions.set(identifier, entry);
        self._schedulePending(entry, targetTime);
        return false;
    }

    /**
     * @param {FireOnce.FireEntry} entry
     * @param {number} targetTime
     * @private
     */
    static _schedulePending(entry, targetTime) {
        const self = FireOnce;
        self._clearTimers(entry);
        entry.target_time = targetTime;
        const delay = Math.min(Math.max(0, targetTime - self._now()), self._MAX_TIMER_DELAY);
        entry.timer = setTimeout(() => {
            if (self._functions.get(entry.identifier) !== entry) {
                return;
            }
            const remaining = entry.target_time === null ? 0 : entry.target_time - self._now();
            if (remaining > 0) {
                self._schedulePending(entry, entry.target_time);
                return;
            }
            self._runPending(entry);
        }, delay);
    }

    /**
     * @param {FireOnce.FireEntry} entry
     * @param {number} delay
     * @private
     */
    static _scheduleCleanup(entry, delay) {
        const self = FireOnce;
        if (entry.cleanup_timer !== null) {
            clearTimeout(entry.cleanup_timer);
            entry.cleanup_timer = null;
        }
        if (delay <= 0) {
            if (self._functions.get(entry.identifier) === entry && entry.pending_func === null && entry.timer === null) {
                self._functions.delete(entry.identifier);
            }
            return;
        }
        const clampedDelay = Math.min(delay, self._MAX_TIMER_DELAY);
        const timer = setTimeout(() => {
            if (self._functions.get(entry.identifier) !== entry) {
                return;
            }
            entry.cleanup_timer = null;
            if (entry.pending_func === null && entry.timer === null) {
                const remaining = entry.last_call === null ? 0 : entry.period - (self._now() - entry.last_call);
                if (remaining > 0) {
                    self._scheduleCleanup(entry, remaining);
                } else {
                    self._functions.delete(entry.identifier);
                }
            }
        }, clampedDelay);
        if (timer && typeof timer.unref === 'function') {
            timer.unref();
        }
        entry.cleanup_timer = timer;
    }

    /**
     * @param {FireOnce.FireEntry} entry
     * @private
     */
    static _runPending(entry) {
        const self = FireOnce;
        const fn = entry.pending_func;
        const onError = entry.on_error;
        self._clearTimers(entry);
        entry.pending_func = null;
        entry.target_time = null;
        entry.on_error = null;

        if (entry.type === 'both' && entry.period > 0) {
            entry.last_call = self._now();
            self._scheduleCleanup(entry, entry.period);
        } else {
            self._functions.delete(entry.identifier);
        }

        if (fn) {
            self._invokeCallback(fn, onError);
        }
    }

    /**
     * @param {FireOnce.FireEntry} entry
     * @private
     */
    static _clearTimers(entry) {
        if (entry.timer !== null) {
            clearTimeout(entry.timer);
            entry.timer = null;
        }
        if (entry.cleanup_timer !== null) {
            clearTimeout(entry.cleanup_timer);
            entry.cleanup_timer = null;
        }
    }
}

/**
 * Current library version.
 * @type {string}
 * @private
 */
FireOnce._version = "0.1.0";

/**
 * Maximum safe 32-bit signed delay for `setTimeout` in milliseconds.
 * @type {number}
 * @private
 */
FireOnce._MAX_TIMER_DELAY = 2147483647;

/**
 * Supported execution modes for `options.type`.
 * @type {ReadonlyArray<'both' | 'start' | 'end' | 'debounce'>}
 */
FireOnce.TYPES = Object.freeze(['both', 'start', 'end', 'debounce']);

/**
 * Internal map of active/pending entries keyed by identifier.
 * @type {Map<string | symbol, FireOnce.FireEntry>}
 * @private
 */
FireOnce._functions = new Map();

/**
 * Options passed to {@link FireOnce.fire} and {@link FireOnce.wrap}.
 * @typedef {Object} FireOnce.FireOptions
 * @property {number} [period=1000] Cooldown or debounce window in milliseconds (finite number >= 0).
 * @property {'both' | 'start' | 'end' | 'debounce'} [type='both'] Execution mode.
 * @property {number} [max_wait] Maximum wait in milliseconds for `'debounce'` mode (finite number >= 0).
 * @property {function} [on_error] Optional error handler invoked for synchronous throws (immediate or delayed) and rejected Promises returned by callbacks.
 */

/**
 * Options passed to {@link FireOnce.once}.
 * @typedef {Object} FireOnce.OnceOptions
 * @property {function} [on_error] Optional error handler invoked for synchronous throws or rejected Promises returned by the callback.
 */

/**
 * Rate-limited function returned by {@link FireOnce.wrap}.
 * @typedef {function} FireOnce.WrappedFunction
 * @property {string | symbol} identifier Identifier bound to this wrapper.
 * @property {function} cancel Cancels pending execution and clears cooldown state.
 * @property {function} flush Immediately executes any pending callback.
 * @property {function} isPending Returns whether a callback is currently queued.
 * @property {function} isActive Returns whether the wrapper is pending or in cooldown.
 * @property {function} getRemainingMs Returns remaining cooldown/wait milliseconds.
 */

/**
 * Internal state record for a registered identifier.
 * @typedef {Object} FireOnce.FireEntry
 * @property {string | symbol} identifier
 * @property {function | null} pending_func
 * @property {Object | number | null} timer
 * @property {Object | number | null} cleanup_timer
 * @property {number | null} last_call
 * @property {number | null} target_time
 * @property {number | null} first_call
 * @property {number} period
 * @property {number | null} max_wait
 * @property {'both' | 'start' | 'end' | 'debounce' | 'once'} type
 * @property {function | null} on_error
 * @private
 */

if (typeof globalThis !== 'undefined') {
    globalThis.FireOnce = FireOnce;
} else if (typeof window !== 'undefined') {
    window.FireOnce = FireOnce;
}
