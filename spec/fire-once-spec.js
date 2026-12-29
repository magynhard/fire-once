const FireOnce = require('../src/fire-once/fire-once.js');

describe('FireOnce', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-28T12:00:00.000Z'));
        FireOnce.cancelAll();
    });

    afterEach(() => {
        FireOnce.cancelAll();
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    describe('metadata', () => {
        it('returns version 0.1.0 from getVersion()', () => {
            expect(FireOnce.getVersion()).toBe('0.1.0');
        });

        it('exposes frozen TYPES list', () => {
            expect(FireOnce.TYPES).toEqual(['both', 'start', 'end', 'debounce']);
            expect(Object.isFrozen(FireOnce.TYPES)).toBe(true);
        });
    });

    describe('mode: both (default)', () => {
        it('fires immediately on first call and once more with latest callback at end of period', () => {
            const results = [];
            const returns = [];

            for (let i = 1; i <= 50; i += 1) {
                returns.push(FireOnce.fire('burst', () => results.push(i), { period: 400 }));
            }

            expect(returns[0]).toBe(true);
            expect(returns.slice(1).every((v) => v === false)).toBe(true);
            expect(results).toEqual([1]);
            expect(FireOnce.isPending('burst')).toBe(true);
            expect(FireOnce.isActive('burst')).toBe(true);

            vi.advanceTimersByTime(399);
            expect(results).toEqual([1]);

            vi.advanceTimersByTime(1);
            expect(results).toEqual([1, 50]);
            expect(FireOnce.isPending('burst')).toBe(false);
            expect(FireOnce.isActive('burst')).toBe(true);
        });

        it('does not fire twice when called only once in a period', () => {
            const fn = vi.fn();
            expect(FireOnce.fire('single', fn, { period: 500 })).toBe(true);
            expect(fn).toHaveBeenCalledTimes(1);
            expect(FireOnce.isPending('single')).toBe(false);

            vi.advanceTimersByTime(500);
            expect(fn).toHaveBeenCalledTimes(1);
            expect(FireOnce.isActive('single')).toBe(false);
        });

        it('enforces cooldown after the trailing call fires', () => {
            const results = [];
            expect(FireOnce.fire('cool', () => results.push('a'), { period: 200 })).toBe(true);
            expect(FireOnce.fire('cool', () => results.push('b'), { period: 200 })).toBe(false);

            vi.advanceTimersByTime(200);
            expect(results).toEqual(['a', 'b']);

            vi.advanceTimersByTime(50);
            expect(FireOnce.fire('cool', () => results.push('c'), { period: 200 })).toBe(false);
            expect(results).toEqual(['a', 'b']);

            vi.advanceTimersByTime(149);
            expect(results).toEqual(['a', 'b']);

            vi.advanceTimersByTime(1);
            expect(results).toEqual(['a', 'b', 'c']);
        });

        it('supports combining multiple event sources via one identifier', () => {
            const results = [];
            expect(FireOnce.fire('shared', () => results.push('click'), { period: 300 })).toBe(true);
            vi.advanceTimersByTime(100);
            expect(FireOnce.fire('shared', () => results.push('ws'), { period: 300 })).toBe(false);
            vi.advanceTimersByTime(200);
            expect(results).toEqual(['click', 'ws']);
        });

        it('shortens pending timer when a later call in cooldown specifies a shorter period', () => {
            const results = [];
            FireOnce.fire('shorten', () => results.push(1), { period: 1000 });
            vi.advanceTimersByTime(100);
            FireOnce.fire('shorten', () => results.push(2), { period: 300 });
            vi.advanceTimersByTime(200);
            expect(results).toEqual([1, 2]);
        });
    });

    describe('mode: start', () => {
        it('fires immediately and suppresses subsequent calls without trailing call', () => {
            const results = [];
            expect(FireOnce.fire('start_only', () => results.push(1), { period: 300, type: 'start' })).toBe(true);
            expect(FireOnce.fire('start_only', () => results.push(2), { period: 300, type: 'start' })).toBe(false);
            expect(FireOnce.fire('start_only', () => results.push(3), { period: 300, type: 'start' })).toBe(false);

            expect(FireOnce.isPending('start_only')).toBe(false);
            expect(FireOnce.isActive('start_only')).toBe(true);

            vi.advanceTimersByTime(300);
            expect(results).toEqual([1]);
            expect(FireOnce.isActive('start_only')).toBe(false);

            expect(FireOnce.fire('start_only', () => results.push(4), { period: 300, type: 'start' })).toBe(true);
            expect(results).toEqual([1, 4]);
        });
    });

    describe('mode: end', () => {
        it('does not fire immediately and fires latest callback at end of fixed window', () => {
            const results = [];
            expect(FireOnce.fire('end_only', () => results.push(1), { period: 300, type: 'end' })).toBe(false);
            vi.advanceTimersByTime(150);
            expect(FireOnce.fire('end_only', () => results.push(2), { period: 300, type: 'end' })).toBe(false);
            vi.advanceTimersByTime(149);
            expect(results).toEqual([]);
            vi.advanceTimersByTime(1);
            expect(results).toEqual([2]);
            expect(FireOnce.isActive('end_only')).toBe(false);
        });

        it('starts a fresh window on the next call after executing', () => {
            const results = [];
            FireOnce.fire('end_multi', () => results.push('first'), { period: 200, type: 'end' });
            vi.advanceTimersByTime(200);
            expect(results).toEqual(['first']);

            expect(FireOnce.fire('end_multi', () => results.push('second'), { period: 200, type: 'end' })).toBe(false);
            vi.advanceTimersByTime(200);
            expect(results).toEqual(['first', 'second']);
        });
    });

    describe('mode: debounce', () => {
        it('resets the timer on every call and fires period ms after the last call', () => {
            const results = [];
            expect(FireOnce.fire('search', () => results.push('r'), { period: 250, type: 'debounce' })).toBe(false);
            vi.advanceTimersByTime(200);
            expect(FireOnce.fire('search', () => results.push('ru'), { period: 250, type: 'debounce' })).toBe(false);
            vi.advanceTimersByTime(200);
            expect(FireOnce.fire('search', () => results.push('ruby'), { period: 250, type: 'debounce' })).toBe(false);

            vi.advanceTimersByTime(249);
            expect(results).toEqual([]);
            vi.advanceTimersByTime(1);
            expect(results).toEqual(['ruby']);
            expect(FireOnce.isActive('search')).toBe(false);
        });
    });

    describe('timer jitter resilience', () => {
        it('reschedules trailing call instead of dropping it when timer fires 1ms early', () => {
            const realNow = FireOnce._now.bind(FireOnce);
            let clockOffset = 0;
            vi.spyOn(FireOnce, '_now').mockImplementation(() => realNow() + clockOffset);

            const results = [];
            FireOnce.fire('jitter', () => results.push('start'), { period: 100 });
            FireOnce.fire('jitter', () => results.push('end'), { period: 100 });

            clockOffset = -1;
            vi.advanceTimersByTime(100);
            expect(results).toEqual(['start']);
            expect(FireOnce.isPending('jitter')).toBe(true);

            clockOffset = 0;
            vi.advanceTimersByTime(1);
            expect(results).toEqual(['start', 'end']);
        });

        it('is immune to backwards wall-clock (Date.now) jumps', () => {
            const results = [];
            FireOnce.fire('clock_deb', () => results.push('deb'), { period: 500, type: 'debounce' });
            FireOnce.fire('clock_start', () => results.push('start'), { period: 500, type: 'start' });

            vi.setSystemTime(new Date('2026-12-28T11:00:00.000Z')); // -1 hour jump
            vi.advanceTimersByTime(500);

            expect(results).toEqual(['start', 'deb']);
            expect(FireOnce.isActive('clock_deb')).toBe(false);
            expect(FireOnce.isActive('clock_start')).toBe(false);
        });

        it('chunks setTimeout delays exceeding 32-bit signed int max without overflow loop', () => {
            const delays = [];
            const realSetTimeout = globalThis.setTimeout;
            vi.spyOn(globalThis, 'setTimeout').mockImplementation((cb, ms) => {
                delays.push(ms);
                return realSetTimeout(cb, ms);
            });

            const results = [];
            const thirtyDays = 2_592_000_000;
            FireOnce.fire('long_end', () => results.push('done'), { period: thirtyDays, type: 'end' });

            expect(delays[0]).toBe(2147483647);
            vi.advanceTimersByTime(100);
            expect(delays).toHaveLength(1);
            expect(results).toEqual([]);
        });

        it('handles timer ID 0 properly without treating it as absent', () => {
            let nextCallback = null;
            vi.spyOn(globalThis, 'setTimeout').mockImplementation((cb) => {
                nextCallback = cb;
                return 0;
            });
            vi.spyOn(globalThis, 'clearTimeout').mockImplementation(() => {});

            FireOnce.fire('zero_id', () => {}, { period: 500, type: 'end' });
            expect(FireOnce._functions.get('zero_id').timer).toBe(0);
            FireOnce.fire('zero_id', () => {}, { period: 500, type: 'end' });
            expect(globalThis.setTimeout).toHaveBeenCalledTimes(1);
            expect(typeof nextCallback).toBe('function');
        });
    });

    describe('exception safety and re-entrancy', () => {
        it('keeps state consistent when callbacks throw across all modes', () => {
            expect(() => FireOnce.fire('err_both', () => { throw new Error('boom1'); }, { period: 200 })).toThrow('boom1');
            expect(FireOnce.fire('err_both', () => { throw new Error('boom2'); }, { period: 200 })).toBe(false);
            expect(() => vi.advanceTimersByTime(200)).toThrow('boom2');
            expect(FireOnce.isPending('err_both')).toBe(false);

            expect(() => FireOnce.fire('err_start', () => { throw new Error('boom3'); }, { period: 200, type: 'start' })).toThrow('boom3');
            expect(FireOnce.fire('err_start', () => {}, { period: 200, type: 'start' })).toBe(false);

            FireOnce.fire('err_end', () => { throw new Error('boom4'); }, { period: 200, type: 'end' });
            expect(() => vi.advanceTimersByTime(200)).toThrow('boom4');
            expect(FireOnce._functions.has('err_end')).toBe(false);

            FireOnce.fire('err_deb', () => { throw new Error('boom5'); }, { period: 200, type: 'debounce' });
            expect(() => vi.advanceTimersByTime(200)).toThrow('boom5');
            expect(FireOnce._functions.has('err_deb')).toBe(false);
        });

        it('handles re-entrant fire() and cancel() inside callbacks safely', () => {
            const results = [];
            FireOnce.fire('reenter', () => {
                results.push('outer');
                FireOnce.fire('reenter', () => results.push('inner'), { period: 200 });
            }, { period: 200 });

            expect(results).toEqual(['outer']);
            expect(FireOnce.isPending('reenter')).toBe(true);
            vi.advanceTimersByTime(200);
            expect(results).toEqual(['outer', 'inner']);

            FireOnce.fire('self_cancel', () => {
                FireOnce.cancel('self_cancel');
            }, { period: 200, type: 'start' });
            expect(FireOnce.isActive('self_cancel')).toBe(false);
        });
    });

    describe('identifiers, prototype safety, and memory cleanup', () => {
        it('supports Object.prototype property names and Symbol identifiers without collisions', () => {
            const sym = Symbol('event');
            const calls = [];

            ['toString', 'constructor', '__proto__', 'hasOwnProperty', sym].forEach((id) => {
                expect(FireOnce.fire(id, () => calls.push(id), { period: 100, type: 'start' })).toBe(true);
                expect(FireOnce.fire(id, () => calls.push('ignored'), { period: 100, type: 'start' })).toBe(false);
            });

            expect(calls).toEqual(['toString', 'constructor', '__proto__', 'hasOwnProperty', sym]);
            vi.advanceTimersByTime(100);
            expect(FireOnce._functions.size).toBe(0);
        });

        it('auto-cleans idle entries after period expires across all modes', () => {
            FireOnce.fire('c_both', () => {}, { period: 100, type: 'both' });
            FireOnce.fire('c_start', () => {}, { period: 100, type: 'start' });
            FireOnce.fire('c_end', () => {}, { period: 100, type: 'end' });
            FireOnce.fire('c_deb', () => {}, { period: 100, type: 'debounce' });
            expect(FireOnce._functions.size).toBe(4);

            vi.advanceTimersByTime(100);
            expect(FireOnce._functions.size).toBe(0);
        });

        it('calls unref() on idle cleanup timers but not on pending execution timers', () => {
            const unrefCooldown = vi.fn();
            const unrefPending = vi.fn();
            let callIndex = 0;

            vi.spyOn(globalThis, 'setTimeout').mockImplementation((_cb, _ms) => {
                callIndex += 1;
                return callIndex === 1 ? { unref: unrefCooldown } : { unref: unrefPending };
            });
            vi.spyOn(globalThis, 'clearTimeout').mockImplementation(() => {});

            FireOnce.fire('unref_test', () => {}, { period: 200, type: 'both' });
            expect(unrefCooldown).toHaveBeenCalledTimes(1);

            FireOnce.fire('unref_test', () => {}, { period: 200, type: 'both' });
            expect(unrefPending).not.toHaveBeenCalled();
        });
    });

    describe('control methods', () => {
        it('supports cancel, cancelAll, flush, isPending, and isActive', () => {
            expect(FireOnce.cancel('missing')).toBe(false);
            expect(FireOnce.flush('missing')).toBe(false);
            expect(FireOnce.isPending('missing')).toBe(false);
            expect(FireOnce.isActive('missing')).toBe(false);

            const results = [];
            FireOnce.fire('f1', () => results.push('f1'), { period: 300, type: 'end' });
            expect(FireOnce.isPending('f1')).toBe(true);
            expect(FireOnce.flush('f1')).toBe(true);
            expect(results).toEqual(['f1']);
            expect(FireOnce.flush('f1')).toBe(false);
            expect(FireOnce.isActive('f1')).toBe(false);

            FireOnce.fire('c1', () => results.push('c1'), { period: 300, type: 'debounce' });
            expect(FireOnce.cancel('c1')).toBe(true);
            vi.advanceTimersByTime(500);
            expect(results).toEqual(['f1']);

            FireOnce.fire('a1', () => {}, { period: 300, type: 'end' });
            FireOnce.fire('a2', () => {}, { period: 300, type: 'start' });
            expect(FireOnce.cancelAll()).toBe(2);
            expect(FireOnce._functions.size).toBe(0);

            const bothResults = [];
            FireOnce.fire('b_flush', () => bothResults.push('lead'), { period: 1000, type: 'both' });
            FireOnce.fire('b_flush', () => bothResults.push('trail'), { period: 1000, type: 'both' });
            vi.advanceTimersByTime(200);
            expect(FireOnce.flush('b_flush')).toBe(true);
            expect(bothResults).toEqual(['lead', 'trail']);
            expect(FireOnce.isPending('b_flush')).toBe(false);
            expect(FireOnce.isActive('b_flush')).toBe(true);
            vi.advanceTimersByTime(1000);
            expect(FireOnce.isActive('b_flush')).toBe(false);
        });

        it('keeps existing period on both when lengthening with a pending trailing callback', () => {
            const results = [];
            FireOnce.fire('len_both', () => results.push(1), { period: 200, type: 'both' });
            vi.advanceTimersByTime(100);
            FireOnce.fire('len_both', () => results.push(2), { period: 200, type: 'both' });
            vi.advanceTimersByTime(50);
            FireOnce.fire('len_both', () => results.push(3), { period: 1000, type: 'both' });

            vi.advanceTimersByTime(50);
            expect(results).toEqual([1, 3]);
            vi.advanceTimersByTime(200);
            expect(FireOnce.isActive('len_both')).toBe(false);
        });

        it('reads getter properties on options only once and normalizes -0', () => {
            let periodReads = 0;
            let typeReads = 0;
            const opts = {};
            Object.defineProperty(opts, 'period', {
                get() {
                    periodReads += 1;
                    return periodReads === 1 ? -0 : 'bad';
                },
            });
            Object.defineProperty(opts, 'type', {
                get() {
                    typeReads += 1;
                    return typeReads === 1 ? 'start' : 'bad';
                },
            });

            expect(FireOnce.fire('once_getters', () => {}, opts)).toBe(true);
            expect(periodReads).toBe(1);
            expect(typeReads).toBe(1);
        });

        it('accepts Object.create(null) and null options', () => {
            const nullProtoOpts = Object.create(null);
            nullProtoOpts.period = 100;
            nullProtoOpts.type = 'start';

            expect(FireOnce.fire('np', () => {}, nullProtoOpts)).toBe(true);
            expect(FireOnce.fire('null_opts', () => {}, null)).toBe(true);
        });
    });

    describe('options immutability, period: 0, and validation', () => {
        it('does not mutate a frozen options object', () => {
            const opts = Object.freeze({ period: 100 });
            expect(() => FireOnce.fire('frozen', () => {}, opts)).not.toThrow();
        });

        it('handles period: 0 across all modes', () => {
            const results = [];
            expect(FireOnce.fire('z_both', () => results.push('b1'), { period: 0, type: 'both' })).toBe(true);
            expect(FireOnce.fire('z_both', () => results.push('b2'), { period: 0, type: 'both' })).toBe(true);
            expect(FireOnce.fire('z_start', () => results.push('s1'), { period: 0, type: 'start' })).toBe(true);
            expect(FireOnce.fire('z_start', () => results.push('s2'), { period: 0, type: 'start' })).toBe(true);
            expect(results).toEqual(['b1', 'b2', 's1', 's2']);

            expect(FireOnce.fire('z_end', () => results.push('e1'), { period: 0, type: 'end' })).toBe(false);
            expect(FireOnce.fire('z_deb', () => results.push('d1'), { period: 0, type: 'debounce' })).toBe(false);
            vi.advanceTimersByTime(0);
            expect(results).toEqual(['b1', 'b2', 's1', 's2', 'e1', 'd1']);
        });

        it('validates identifier, func, options, period, and type', () => {
            expect(() => FireOnce.fire('', () => {})).toThrow(TypeError);
            expect(() => FireOnce.fire(123, () => {})).toThrow(TypeError);
            expect(() => FireOnce.fire('id', 'not-a-fn')).toThrow(TypeError);
            expect(() => FireOnce.fire('id', () => {}, 'bad')).toThrow(TypeError);
            expect(() => FireOnce.fire('id', () => {}, [])).toThrow(TypeError);
            expect(() => FireOnce.fire('id', () => {}, { period: '100' })).toThrow(TypeError);
            expect(() => FireOnce.fire('id', () => {}, { period: -1 })).toThrow(RangeError);
            expect(() => FireOnce.fire('id', () => {}, { period: NaN })).toThrow(RangeError);
            expect(() => FireOnce.fire('id', () => {}, { period: Infinity })).toThrow(RangeError);
            expect(() => FireOnce.fire('id', () => {}, { type: 42 })).toThrow(TypeError);
            expect(() => FireOnce.fire('id', () => {}, { type: 'invalid' })).toThrow(RangeError);
            expect(() => FireOnce.cancel('')).toThrow(TypeError);
            expect(() => FireOnce.flush('')).toThrow(TypeError);
            expect(() => FireOnce.isPending('')).toThrow(TypeError);
            expect(() => FireOnce.isActive('')).toThrow(TypeError);
            expect(() => FireOnce.getRemainingMs('')).toThrow(TypeError);
            expect(() => FireOnce.fire('id', () => {}, { max_wait: '100' })).toThrow(TypeError);
            expect(() => FireOnce.fire('id', () => {}, { max_wait: -1 })).toThrow(RangeError);
            expect(() => FireOnce.fire('id', () => {}, { max_wait: NaN })).toThrow(RangeError);
            expect(() => FireOnce.fire('id', () => {}, { max_wait: Infinity })).toThrow(RangeError);
            expect(() => FireOnce.fire('id', () => {}, { on_error: 'not-a-fn' })).toThrow(TypeError);
            expect(() => FireOnce.fire('id', () => {}, { on_error: null })).toThrow(TypeError);
        });
    });

    describe('max_wait for debounce', () => {
        it('forces execution at most max_wait ms after first call during a continuous stream', () => {
            const results = [];
            FireOnce.fire('mw', () => results.push(1), { period: 200, type: 'debounce', max_wait: 500 });
            vi.advanceTimersByTime(150);
            FireOnce.fire('mw', () => results.push(2), { period: 200, type: 'debounce', max_wait: 500 });
            vi.advanceTimersByTime(150);
            FireOnce.fire('mw', () => results.push(3), { period: 200, type: 'debounce', max_wait: 500 });
            vi.advanceTimersByTime(150);
            expect(results).toEqual([]);
            FireOnce.fire('mw', () => results.push(4), { period: 200, type: 'debounce', max_wait: 500 });
            vi.advanceTimersByTime(49);
            expect(results).toEqual([]);
            vi.advanceTimersByTime(1);
            expect(results).toEqual([4]);
            expect(FireOnce.isActive('mw')).toBe(false);

            // Next call starts a fresh first_call window
            FireOnce.fire('mw', () => results.push(5), { period: 200, type: 'debounce', max_wait: 500 });
            vi.advanceTimersByTime(199);
            expect(results).toEqual([4]);
            vi.advanceTimersByTime(1);
            expect(results).toEqual([4, 5]);
        });

        it('clamps initial wait when max_wait < period and supports max_wait: 0 / -0', () => {
            const results = [];
            FireOnce.fire('mw_short', () => results.push('short'), { period: 500, type: 'debounce', max_wait: 100 });
            vi.advanceTimersByTime(99);
            expect(results).toEqual([]);
            vi.advanceTimersByTime(1);
            expect(results).toEqual(['short']);

            FireOnce.fire('mw_zero', () => results.push('zero'), { period: 500, type: 'debounce', max_wait: 0 });
            FireOnce.fire('mw_neg_zero', () => results.push('neg_zero'), { period: 500, type: 'debounce', max_wait: -0 });
            expect(results).toEqual(['short']);
            vi.advanceTimersByTime(0);
            expect(results).toEqual(['short', 'zero', 'neg_zero']);
        });

        it('reads max_wait and on_error getters only once', () => {
            let maxWaitReads = 0;
            let onErrorReads = 0;
            const opts = { type: 'debounce' };
            Object.defineProperty(opts, 'max_wait', {
                get() {
                    maxWaitReads += 1;
                    return maxWaitReads === 1 ? -0 : 'bad';
                },
            });
            Object.defineProperty(opts, 'on_error', {
                get() {
                    onErrorReads += 1;
                    return onErrorReads === 1 ? () => {} : 'bad';
                },
            });

            expect(FireOnce.fire('mw_getter', () => {}, opts)).toBe(false);
            expect(maxWaitReads).toBe(1);
            expect(onErrorReads).toBe(1);
        });

        it('preserves active max_wait cap when subsequent debounce calls omit max_wait', () => {
            const results = [];
            FireOnce.fire('mw_sticky', () => results.push(1), { period: 200, type: 'debounce', max_wait: 500 });
            vi.advanceTimersByTime(150);
            FireOnce.fire('mw_sticky', () => results.push(2), { period: 200, type: 'debounce' });
            vi.advanceTimersByTime(150);
            FireOnce.fire('mw_sticky', () => results.push(3), { period: 200, type: 'debounce' });
            vi.advanceTimersByTime(199);
            expect(results).toEqual([]);
            vi.advanceTimersByTime(1);
            expect(results).toEqual([3]);
        });
    });

    describe('on_error handling', () => {
        it('catches synchronous errors in both, start, and period: 0', () => {
            const errBoth = new Error('both-sync');
            const errStart = new Error('start-sync');
            const errZero = new Error('zero-sync');
            const handler = vi.fn();

            expect(() => FireOnce.fire('oe_both', () => { throw errBoth; }, { period: 200, on_error: handler })).not.toThrow();
            expect(() => FireOnce.fire('oe_start', () => { throw errStart; }, { period: 200, type: 'start', on_error: handler })).not.toThrow();
            expect(() => FireOnce.fire('oe_zero', () => { throw errZero; }, { period: 0, type: 'both', on_error: handler })).not.toThrow();

            expect(handler.mock.calls.map(([e]) => e)).toEqual([errBoth, errStart, errZero]);
            expect(FireOnce.isActive('oe_both')).toBe(true);
            expect(FireOnce.isActive('oe_start')).toBe(true);
            expect(FireOnce.isActive('oe_zero')).toBe(false);
        });

        it('catches asynchronous errors in timers and flush() using the latest callback on_error', () => {
            const errEnd = new Error('end-async');
            const errDeb = new Error('deb-async');
            const errFlush = new Error('flush-sync');
            const firstHandler = vi.fn();
            const latestHandler = vi.fn();

            FireOnce.fire('oe_end', () => {}, { period: 200, type: 'end', on_error: firstHandler });
            FireOnce.fire('oe_end', () => { throw errEnd; }, { period: 200, type: 'end', on_error: latestHandler });
            expect(() => vi.advanceTimersByTime(200)).not.toThrow();
            expect(firstHandler).not.toHaveBeenCalled();
            expect(latestHandler).toHaveBeenCalledWith(errEnd);

            const debHandler = vi.fn();
            FireOnce.fire('oe_deb', () => { throw errDeb; }, { period: 150, type: 'debounce', on_error: debHandler });
            expect(() => vi.advanceTimersByTime(150)).not.toThrow();
            expect(debHandler).toHaveBeenCalledWith(errDeb);

            const flushHandler = vi.fn();
            FireOnce.fire('oe_flush', () => { throw errFlush; }, { period: 500, type: 'end', on_error: flushHandler });
            expect(FireOnce.flush('oe_flush')).toBe(true);
            expect(flushHandler).toHaveBeenCalledWith(errFlush);
        });

        it('catches rejected Promises returned by callbacks when on_error is provided', async () => {
            const asyncErr = new Error('async-reject');
            const handler = vi.fn();

            FireOnce.fire('oe_async_sync', async () => { throw asyncErr; }, { period: 100, on_error: handler });
            await Promise.resolve();
            await Promise.resolve();
            expect(handler).toHaveBeenCalledWith(asyncErr);

            const delayedErr = new Error('async-delayed');
            const delayedHandler = vi.fn();
            FireOnce.fire('oe_async_end', async () => { throw delayedErr; }, { period: 100, type: 'end', on_error: delayedHandler });
            vi.advanceTimersByTime(100);
            await Promise.resolve();
            await Promise.resolve();
            expect(delayedHandler).toHaveBeenCalledWith(delayedErr);
        });

        it('replaces or clears on_error on both trailing call even when period is not shortened', () => {
            const firstHandler = vi.fn();
            const err = new Error('trailing-both');
            FireOnce.fire('oe_both_trail', () => {}, { period: 200, type: 'both', on_error: firstHandler });
            FireOnce.fire('oe_both_trail', () => {}, { period: 200, type: 'both', on_error: firstHandler });
            FireOnce.fire('oe_both_trail', () => { throw err; }, { period: 1000, type: 'both' });
            expect(() => vi.advanceTimersByTime(200)).toThrow('trailing-both');
            expect(firstHandler).not.toHaveBeenCalled();
        });
    });

    describe('once', () => {
        it('executes at most once until canceled and reports active/remaining state', () => {
            const fn = vi.fn();
            expect(FireOnce.once('init', fn)).toBe(true);
            expect(FireOnce.once('init', fn)).toBe(false);
            expect(fn).toHaveBeenCalledTimes(1);
            expect(FireOnce.isActive('init')).toBe(true);
            expect(FireOnce.isPending('init')).toBe(false);
            expect(FireOnce.getRemainingMs('init')).toBe(Infinity);
            expect(FireOnce.getActiveIdentifiers()).toEqual(['init']);

            vi.advanceTimersByTime(100_000);
            expect(FireOnce.once('init', fn)).toBe(false);
            expect(FireOnce.cancel('init')).toBe(true);
            expect(FireOnce.isActive('init')).toBe(false);
            expect(FireOnce.getRemainingMs('init')).toBe(0);

            expect(FireOnce.once('init', fn)).toBe(true);
            expect(fn).toHaveBeenCalledTimes(2);
        });

        it('handles thrown errors with and without on_error', () => {
            const err = new Error('once-boom');
            expect(() => FireOnce.once('once_throw', () => { throw err; })).toThrow('once-boom');
            expect(FireOnce.once('once_throw', () => {})).toBe(false);
            expect(FireOnce.cancel('once_throw')).toBe(true);

            const handler = vi.fn();
            expect(FireOnce.once('once_oe', () => { throw err; }, { on_error: handler })).toBe(true);
            expect(handler).toHaveBeenCalledWith(err);
            expect(FireOnce.once('once_oe', () => {})).toBe(false);
        });

        it('allows fire() to replace a once entry cleanly across modes', () => {
            const results = [];
            FireOnce.once('replace_both', () => results.push('once'));
            expect(FireOnce.fire('replace_both', () => results.push('both'), { period: 200, type: 'both' })).toBe(true);
            expect(FireOnce.isActive('replace_both')).toBe(true);
            expect(FireOnce.getRemainingMs('replace_both')).toBe(200);

            FireOnce.once('replace_start', () => results.push('once_s'));
            expect(FireOnce.fire('replace_start', () => results.push('start'), { period: 200, type: 'start' })).toBe(true);

            FireOnce.once('replace_end', () => results.push('once_e'));
            expect(FireOnce.fire('replace_end', () => results.push('end'), { period: 200, type: 'end' })).toBe(false);
            vi.advanceTimersByTime(200);
            expect(results).toEqual(['once', 'both', 'once_s', 'start', 'once_e', 'end']);
        });

        it('validates once arguments', () => {
            expect(() => FireOnce.once('', () => {})).toThrow(TypeError);
            expect(() => FireOnce.once('id', 'nope')).toThrow(TypeError);
            expect(() => FireOnce.once('id', () => {}, 'bad')).toThrow(TypeError);
            expect(() => FireOnce.once('id', () => {}, [])).toThrow(TypeError);
            expect(() => FireOnce.once('id', () => {}, { on_error: 123 })).toThrow(TypeError);
            expect(() => FireOnce.once('id', () => {}, { on_error: null })).toThrow(TypeError);
        });
    });

    describe('inspection helpers (getRemainingMs & getActiveIdentifiers)', () => {
        it('returns remaining ms for cooldown and pending entries and cleans up expired ones', () => {
            expect(FireOnce.getRemainingMs('missing')).toBe(0);
            expect(FireOnce.getActiveIdentifiers()).toEqual([]);

            FireOnce.fire('cd', () => {}, { period: 500, type: 'start' });
            FireOnce.fire('deb', () => {}, { period: 300, type: 'debounce' });
            const sym = Symbol('end');
            FireOnce.fire(sym, () => {}, { period: 400, type: 'end' });

            vi.advanceTimersByTime(120);
            expect(FireOnce.getRemainingMs('cd')).toBe(380);
            expect(FireOnce.getRemainingMs('deb')).toBe(180);
            expect(FireOnce.getRemainingMs(sym)).toBe(280);
            expect(FireOnce.getActiveIdentifiers()).toEqual(['cd', 'deb', sym]);

            vi.advanceTimersByTime(200);
            expect(FireOnce.getRemainingMs('deb')).toBe(0);
            expect(FireOnce.getActiveIdentifiers()).toEqual(['cd', sym]);

            vi.advanceTimersByTime(200);
            expect(FireOnce.getRemainingMs('cd')).toBe(0);
            expect(FireOnce.getActiveIdentifiers()).toEqual([]);
        });

        it('cleans up an expired cooldown entry when getRemainingMs() is called directly', () => {
            const realNow = FireOnce._now.bind(FireOnce);
            let offset = 0;
            vi.spyOn(FireOnce, '_now').mockImplementation(() => realNow() + offset);

            FireOnce.fire('expired_cd', () => {}, { period: 100, type: 'start' });
            offset = 150;
            expect(FireOnce.getRemainingMs('expired_cd')).toBe(0);
            expect(FireOnce._functions.has('expired_cd')).toBe(false);
        });
    });

    describe('wrap', () => {
        it('wraps with automatic Symbol identifier, forwarding this and arguments', () => {
            const calls = [];
            const obj = {
                prefix: 'hi',
                greet: FireOnce.wrap(function greet(name, count) {
                    calls.push(`${this.prefix} ${name} #${count}`);
                }, { period: 200, type: 'both' }),
            };

            expect(typeof obj.greet.identifier).toBe('symbol');
            expect(obj.greet('Ada', 1)).toBe(true);
            expect(obj.greet('Ada', 2)).toBe(false);
            expect(obj.greet.isPending()).toBe(true);
            expect(obj.greet.isActive()).toBe(true);
            expect(obj.greet.getRemainingMs()).toBe(200);

            vi.advanceTimersByTime(200);
            expect(calls).toEqual(['hi Ada #1', 'hi Ada #2']);
            expect(obj.greet.isPending()).toBe(false);
            expect(obj.greet.cancel()).toBe(true);
            expect(obj.greet.isActive()).toBe(false);
        });

        it('supports explicit shared identifier and flush helper', () => {
            const results = [];
            const w1 = FireOnce.wrap('shared_wrap', (v) => results.push(`w1:${v}`), { period: 300, type: 'end' });
            const w2 = FireOnce.wrap('shared_wrap', (v) => results.push(`w2:${v}`), { period: 300, type: 'end' });

            expect(w1.identifier).toBe('shared_wrap');
            expect(w2.identifier).toBe('shared_wrap');

            w1('a');
            w2('b');
            expect(w1.isPending()).toBe(true);
            expect(w2.flush()).toBe(true);
            expect(results).toEqual(['w2:b']);
            expect(w1.isActive()).toBe(false);
        });

        it('validates and snapshots options eagerly', () => {
            expect(() => FireOnce.wrap(() => {}, { period: -5 })).toThrow(RangeError);
            expect(() => FireOnce.wrap(() => {}, { type: 'bad' })).toThrow(RangeError);
            expect(() => FireOnce.wrap('', () => {})).toThrow(TypeError);
            expect(() => FireOnce.wrap('id', 'not-a-fn')).toThrow(TypeError);

            const opts = { period: 200, type: 'start' };
            const results = [];
            const wrapped = FireOnce.wrap((v) => results.push(v), opts);
            opts.period = 9999;
            opts.type = 'end';

            expect(wrapped(1)).toBe(true);
            expect(wrapped(2)).toBe(false);
            vi.advanceTimersByTime(200);
            expect(wrapped(3)).toBe(true);
            expect(results).toEqual([1, 3]);
        });

        it('keeps wrapped.identifier read-only and handles Symbol func.name', () => {
            const namedFn = () => {};
            Object.defineProperty(namedFn, 'name', { value: Symbol('sym_name') });
            const wrapped = FireOnce.wrap(namedFn, { period: 100, type: 'start' });
            const originalId = wrapped.identifier;
            expect(typeof originalId).toBe('symbol');

            const descriptor = Object.getOwnPropertyDescriptor(wrapped, 'identifier');
            expect(descriptor.writable).toBe(false);
            expect(descriptor.configurable).toBe(false);
            expect(() => {
                'use strict';
                wrapped.identifier = 'mutated';
            }).toThrow(TypeError);
            expect(wrapped.identifier).toBe(originalId);
        });
    });
});
